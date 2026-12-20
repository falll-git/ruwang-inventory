"use client";
import { useState } from "react";
import { Plus, Handshake, Edit3, Mail, ArrowLeft, ArrowRight } from "lucide-react";
import { useApp } from "./store";
import {
  type Organization,
  type Relation,
  type Offer,
  type Member,
  type Role,
  ROLE_LABEL,
  STORE_ROLES,
  orderVisible,
  orgName,
  dateLabel,
  dateTime,
  quantity,
  rupiah,
} from "./domain";
import {
  inviteRelation,
  relationStatus,
  saveExternalSupplier,
  saveOffer,
  toggleOffer,
  mapOffer,
  saveOrganization,
  organizationStatus,
  saveMember,
  memberStatus,
} from "./master";
import {
  Button,
  Badge,
  Panel,
  PageHeading,
  DataTable,
  ListTable,
  TextLink,
  Field,
  Modal,
  NumberInput,
  DetailPair,
  AlertBox,
} from "./ui";

export function SuppliersPage() {
  return <RelationsList mode="store" />;
}
export function RelationshipsPage() {
  const { session } = useApp();
  return <RelationsList mode={session.role === "adminRuwang" ? "platform" : "supplier"} />;
}
function RelationsList({ mode }: { mode: "store" | "supplier" | "platform" }) {
  const { db, session, target, navigate } = useApp();
  const [invite, setInvite] = useState(false),
    [external, setExternal] = useState(false);
  const page = mode === "store" ? "suppliers" : "relationships";
  const rows = db.relations.filter(
    (r) =>
      mode === "platform" ||
      (mode === "store" ? r.storeId === session.orgId : r.supplierId === session.orgId),
  );
  const selected = rows.find((r) => r.id === target || (r.supplierId === target && mode === "store"));
  const edit = mode !== "store" || ["owner", "admin"].includes(session.role);
  if (selected) return <RelationDetail key={selected.id} relation={selected} mode={mode} />;
  return (
    <>
      <PageHeading
        title={mode === "store" ? "Supplier" : mode === "supplier" ? "Hubungan toko" : "Hubungan usaha"}
        subtitle="Kelola kerja sama toko dan supplier beserta status verifikasi."
        actions={
          edit ? (
            <>
              {mode === "store" && (
                <Button icon={Plus} onClick={() => setExternal(true)}>
                  Supplier eksternal
                </Button>
              )}
              <Button variant="primary" icon={Handshake} onClick={() => setInvite(true)}>
                Undang hubungan
              </Button>
            </>
          ) : undefined
        }
      />
      <div className="mini-summary">
        <span>
          <b>{rows.filter((r) => r.status === "Aktif").length}</b> Hubungan aktif
        </span>
        <span>
          <b>{rows.filter((r) => r.status === "Diundang").length}</b> Menunggu tanggapan
        </span>
        <span>
          <b>{rows.length}</b> Total hubungan
        </span>
      </div>
      <Panel>
        <ListTable
          keyName={session.orgId + "-relations"}
          rows={rows}
          rowKey={(r) => r.id}
          searchText={(r) => orgName(db, r.storeId) + " " + orgName(db, r.supplierId)}
          statusOf={(r) => r.status}
          statuses={["Aktif", "Diundang", "Ditolak", "Dinonaktifkan"]}
          columns={[
            ...(mode !== "store"
              ? [
                  {
                    key: "store",
                    label: "Toko",
                    render: (r: Relation) => (
                      <TextLink onClick={() => navigate(page, r.id)}>{orgName(db, r.storeId)}</TextLink>
                    ),
                  },
                ]
              : []),
            ...(mode !== "supplier"
              ? [
                  {
                    key: "supplier",
                    label: "Supplier",
                    render: (r: Relation) => (
                      <TextLink onClick={() => navigate(page, r.id)}>{orgName(db, r.supplierId)}</TextLink>
                    ),
                  },
                ]
              : []),
            {
              key: "contact",
              label: "Kontak",
              render: (r) =>
                db.organizations.find((o) => o.id === (mode === "supplier" ? r.storeId : r.supplierId))
                  ?.contact ?? "—",
            },
            {
              key: "channel",
              label: "Jenis",
              render: (r) =>
                db.organizations.find((o) => o.id === r.supplierId)?.external
                  ? "Eksternal"
                  : "Portal supplier",
            },
            { key: "status", label: "Status", render: (r) => <Badge status={r.status} /> },
            { key: "date", label: "Terhubung", render: (r) => dateLabel(r.at) },
            {
              key: "action",
              label: "Aksi",
              actions: true,
              render: (r) => (
                <Button
                  variant="table"
                  aria-label={"Detail hubungan " + orgName(db, mode === "supplier" ? r.storeId : r.supplierId)}
                  onClick={() => navigate(page, r.id)}
                >
                  Detail <ArrowRight aria-hidden="true" />
                </Button>
              ),
            },
          ]}
        />
      </Panel>
      {invite && <RelationForm mode={mode} onClose={() => setInvite(false)} />}
      {external && <ExternalSupplierForm onClose={() => setExternal(false)} />}
    </>
  );
}
function RelationDetail({
  relation: r,
  mode,
}: {
  relation: Relation;
  mode: "store" | "supplier" | "platform";
}) {
  const { db, session, navigate, run, confirm } = useApp();
  const [mapping, setMapping] = useState<Offer | null>(null);
  const page = mode === "store" ? "suppliers" : "relationships";
  const other = db.organizations.find((o) => o.id === (mode === "supplier" ? r.storeId : r.supplierId))!;
  const editable = mode !== "store" || ["owner", "admin"].includes(session.role);
  const canRespond =
    editable && r.status === "Diundang" && session.orgId !== r.invitedBy && mode !== "platform";
  const offers = db.offers.filter((o) => o.supplierId === r.supplierId && o.active);
  const orders = db.orders.filter(
    (p) => p.orgId === r.storeId && p.supplierId === r.supplierId && orderVisible(db, session, p, false),
  );
  return (
    <>
      <button className="back-link" onClick={() => navigate(page)}>
        <ArrowLeft size={16} /> Kembali ke daftar
      </button>
      <PageHeading
        title={mode === "platform" ? orgName(db, r.storeId) + " × " + orgName(db, r.supplierId) : other.name}
        subtitle={
          <>
            <Badge status={r.status} />
            {other.external ? "Supplier eksternal" : other.city}
          </>
        }
        actions={
          <>
            {canRespond && (
              <>
                <Button
                  variant="danger"
                  onClick={() =>
                    confirm({
                      title: "Tolak undangan hubungan?",
                      description: "Pihak pengundang akan menerima tanggapan.",
                      tone: "danger",
                      reason: true,
                      label: "Tolak undangan",
                      run: (reason) => run((d, s) => relationStatus(d, s, r.id, "Ditolak", reason)).ok,
                    })
                  }
                >
                  Tolak
                </Button>
                <Button
                  variant="primary"
                  onClick={() => run((db, s) => relationStatus(db, s, r.id, "Aktif"), "Hubungan aktif")}
                >
                  Terima undangan
                </Button>
              </>
            )}
            {editable && r.status === "Aktif" && (
              <Button
                variant="danger"
                onClick={() =>
                  confirm({
                    title: "Nonaktifkan hubungan?",
                    description: "PO baru dihentikan. Pesanan yang sudah berjalan masih dapat diselesaikan.",
                    tone: "danger",
                    reason: true,
                    label: "Nonaktifkan",
                    run: (reason) => run((d, s) => relationStatus(d, s, r.id, "Dinonaktifkan", reason)).ok,
                  })
                }
              >
                Nonaktifkan
              </Button>
            )}
          </>
        }
      />
      <Panel title="Profil hubungan">
        <div className="detail-grid">
          <DetailPair label="Toko">{orgName(db, r.storeId)}</DetailPair>
          <DetailPair label="Supplier">{orgName(db, r.supplierId)}</DetailPair>
          <DetailPair label="Alamat">{other.address}</DetailPair>
          <DetailPair label="Kontak">{other.contact}</DetailPair>
          <DetailPair label="Email">{other.email}</DetailPair>
          <DetailPair label="Tercatat">{dateTime(r.at)}</DetailPair>
          <DetailPair label="Catatan">{r.note}</DetailPair>
        </div>
      </Panel>
      {mode === "store" && !other.external && (
        <Panel
          title="Penawaran barang supplier"
          subtitle="Verifikasi pemetaan SKU supplier ke barang katalog toko."
        >
          <DataTable
            mobile="cards"
            rows={offers}
            rowKey={(o) => o.id}
            columns={[
              {
                key: "name",
                label: "Barang supplier",
                render: (o) => (
                  <div>
                    <strong>{o.name}</strong>
                    <div className="muted small">{o.sku}</div>
                  </div>
                ),
              },
              { key: "pack", label: "Kemasan", render: (o) => o.pack + " · " + quantity(o.factor, o.unit) },
              { key: "price", label: "Harga", render: (o) => rupiah(o.price) },
              { key: "lead", label: "Lead time", render: (o) => o.leadDays + " hari" },
              {
                key: "link",
                label: "Pemetaan",
                render: (o) => {
                  const l = db.offerLinks.find(
                    (l) => l.storeId === session.orgId && l.offerId === o.id && l.verified,
                  );
                  return l ? (
                    <Badge
                      status={db.items.find((i) => i.id === l.itemId)?.sku ?? "Terverifikasi"}
                      tone="success"
                    />
                  ) : (
                    <Badge status="Belum dipetakan" tone="neutral" />
                  );
                },
              },
              {
                key: "action",
                label: "Aksi",
                actions: true,
                render: (o) =>
                  editable && r.status === "Aktif" ? (
                    <Button variant="table" onClick={() => setMapping(o)}>Petakan SKU</Button>
                  ) : null,
              },
            ]}
          />
        </Panel>
      )}
      {mode !== "platform" && (
        <Panel title="Histori pesanan">
          <DataTable
            rows={orders}
            rowKey={(p) => p.id}
            columns={[
              {
                key: "number",
                label: "Nomor PO",
                render: (p) => <TextLink onClick={() => navigate("orders", p.id)}>{p.number}</TextLink>,
              },
              { key: "date", label: "Estimasi", render: (p) => dateLabel(p.expectedDate) },
              { key: "status", label: "Status", render: (p) => <Badge status={p.status} /> },
            ]}
          />
        </Panel>
      )}
      {mapping && <MapOfferForm offer={mapping} onClose={() => setMapping(null)} />}
    </>
  );
}
function RelationForm({ mode, onClose }: { mode: "store" | "supplier" | "platform"; onClose: () => void }) {
  const { db, session, run } = useApp();
  const [store, setStore] = useState(
    mode === "store"
      ? session.orgId
      : (db.organizations.find((o) => o.kind === "store" && o.status === "Aktif")?.id ?? ""),
  );
  const [supplier, setSupplier] = useState(
    mode === "supplier"
      ? session.orgId
      : (db.organizations.find((o) => o.kind === "supplier" && o.status === "Aktif" && !o.external)?.id ??
          ""),
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal
      title="Undang hubungan usaha"
      subtitle="Hubungan aktif setelah pihak penerima menyetujui."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            icon={Mail}
            onClick={() => {
              const r = run((db, s) => inviteRelation(db, s, store, supplier, note), "Undangan dibuat");
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Kirim undangan
          </Button>
        </>
      }
    >
      {mode !== "store" && (
        <Field label="Toko">
          <select value={store} onChange={(e) => setStore(e.target.value)}>
            {db.organizations
              .filter((o) => o.kind === "store" && o.status === "Aktif")
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
          </select>
        </Field>
      )}
      {mode !== "supplier" && (
        <Field label="Supplier">
          <select value={supplier} onChange={(e) => setSupplier(e.target.value)}>
            {db.organizations
              .filter((o) => o.kind === "supplier" && o.status === "Aktif" && !o.external)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
          </select>
        </Field>
      )}
      <Field label="Catatan undangan">
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && (
        <AlertBox tone="danger" title="Periksa hubungan">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function ExternalSupplierForm({ onClose }: { onClose: () => void }) {
  const { run } = useApp();
  const [f, setF] = useState({ name: "", city: "", address: "", contact: "", email: "" });
  const [error, setError] = useState("");
  return (
    <Modal
      title="Tambah supplier eksternal"
      subtitle="Catat supplier yang bertransaksi melalui kanal luar aplikasi."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((db, s) => saveExternalSupplier(db, s, f));
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Simpan supplier
          </Button>
        </>
      }
    >
      {Object.entries({
        name: "Nama supplier",
        city: "Kota",
        address: "Alamat",
        contact: "Kontak",
        email: "Email",
      }).map(([key, label]) => (
        <Field key={key} label={label}>
          <input value={f[key as keyof typeof f]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
        </Field>
      ))}
      {error && (
        <AlertBox title="Periksa supplier" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function MapOfferForm({ offer, onClose }: { offer: Offer; onClose: () => void }) {
  const { db, session, run } = useApp();
  const items = db.items.filter((i) => i.orgId === session.orgId && i.active && i.unit === offer.unit);
  const [item, setItem] = useState(
    db.offerLinks.find((l) => l.offerId === offer.id && l.storeId === session.orgId)?.itemId ??
      items[0]?.id ??
      "",
  );
  const [error, setError] = useState("");
  return (
    <Modal
      title="Verifikasi pemetaan SKU"
      subtitle={offer.name + " · " + offer.sku}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((db, s) => mapOffer(db, s, offer.id, item), "Pemetaan SKU terverifikasi");
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Verifikasi
          </Button>
        </>
      }
    >
      <Field label="Barang katalog toko">
        <select value={item} onChange={(e) => setItem(e.target.value)}>
          <option value="">Pilih barang</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.sku} · {i.name}
            </option>
          ))}
        </select>
      </Field>
      {error && (
        <AlertBox title="Periksa pemetaan" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
export function OffersPage() {
  const { db, session, target, navigate, run, confirm } = useApp();
  const [edit, setEdit] = useState<Offer | null>(null);
  const rows = db.offers.filter((o) => o.supplierId === session.orgId);
  return (
    <>
      <PageHeading
        title="Penawaran barang"
        subtitle="Katalog harga dan kemasan yang ditawarkan kepada toko terhubung."
        actions={
          <Button icon={Plus} variant="primary" onClick={() => navigate("offers", "new")}>
            Tambah penawaran
          </Button>
        }
      />
      <Panel>
        <ListTable
          keyName={session.orgId + "-offers"}
          rows={rows}
          rowKey={(o) => o.id}
          searchText={(o) => o.name + " " + o.sku}
          statusOf={(o) => (o.active ? "Aktif" : "Arsip")}
          statuses={["Aktif", "Arsip"]}
          columns={[
            {
              key: "name",
              label: "SKU / barang",
              render: (o) => (
                <div>
                  <strong>{o.name}</strong>
                  <div className="muted small">{o.sku}</div>
                </div>
              ),
            },
            { key: "pack", label: "Kemasan", render: (o) => o.pack + " · " + quantity(o.factor, o.unit) },
            { key: "price", label: "Harga", render: (o) => rupiah(o.price) },
            { key: "lead", label: "Lead time", render: (o) => o.leadDays + " hari" },
            {
              key: "status",
              label: "Status",
              render: (o) => <Badge status={o.active ? "Aktif" : "Arsip"} />,
            },
            {
              key: "action",
              label: "Aksi",
              actions: true,
              render: (o) => (
                <div className="row-actions">
                  <Button variant="table" icon={Edit3} onClick={() => setEdit(o)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      confirm({
                        title: o.active ? "Arsipkan penawaran?" : "Aktifkan penawaran?",
                        description: "Harga pada PO yang sudah disetujui tetap tercatat sesuai dokumen.",
                        tone: o.active ? "danger" : "info",
                        label: o.active ? "Arsipkan" : "Aktifkan",
                        run: () => run((db, s) => toggleOffer(db, s, o.id)).ok,
                      })
                    }
                  >
                    {o.active ? "Arsipkan" : "Aktifkan"}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </Panel>
      {(target === "new" || edit) && (
        <OfferForm
          offer={edit ?? undefined}
          onClose={() => {
            setEdit(null);
            navigate("offers");
          }}
        />
      )}
    </>
  );
}
function OfferForm({ offer, onClose }: { offer?: Offer; onClose: () => void }) {
  const { run } = useApp();
  const [f, setF] = useState(
    offer
      ? { ...offer }
      : { name: "", sku: "", unit: "kg", pack: "karung", factor: 25, price: 0, leadDays: 2 },
  );
  const [error, setError] = useState("");
  return (
    <Modal
      title={offer ? "Edit penawaran" : "Tambah penawaran"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((db, s) => saveOffer(db, s, f, offer?.id));
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Simpan penawaran
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Nama barang">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="SKU supplier">
          <input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} />
        </Field>
        <Field label="Satuan dasar">
          <input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />
        </Field>
        <Field label="Kemasan">
          <input value={f.pack} onChange={(e) => setF({ ...f, pack: e.target.value })} />
        </Field>
        <Field label="Isi per kemasan">
          <NumberInput value={f.factor} onChange={(n) => setF({ ...f, factor: n ?? 0 })} />
        </Field>
        <Field label="Harga (Rp)">
          <NumberInput value={f.price} onChange={(n) => setF({ ...f, price: n ?? 0 })} />
        </Field>
        <Field label="Lead time (hari)">
          <NumberInput value={f.leadDays} step="1" onChange={(n) => setF({ ...f, leadDays: n ?? 0 })} />
        </Field>
      </div>
      {error && (
        <AlertBox title="Periksa penawaran" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
export function OrganizationsPage() {
  const { db, target, navigate, run, confirm } = useApp();
  const [edit, setEdit] = useState(false),
    [invite, setInvite] = useState(false);
  const organizations = db.organizations.filter((o) => !o.external);
  const org = organizations.find((o) => o.id === target);
  if (org)
    return (
      <>
        <button className="back-link" onClick={() => navigate("organizations")}>
          <ArrowLeft size={16} /> Kembali ke organisasi
        </button>
        <PageHeading
          title={org.name}
          subtitle={
            <>
              <Badge status={org.status} />
              {org.city}
            </>
          }
          actions={
            <>
              <Button icon={Edit3} onClick={() => setEdit(true)}>
                Edit profil
              </Button>
              <Button icon={Mail} variant="primary" onClick={() => setInvite(true)}>
                Undang pengguna
              </Button>
              <Button
                variant={org.status === "Aktif" ? "danger" : "secondary"}
                onClick={() =>
                  confirm({
                    title: org.status === "Aktif" ? "Nonaktifkan organisasi?" : "Aktifkan organisasi?",
                    description: "Status memengaruhi akses workspace simulasi.",
                    tone: org.status === "Aktif" ? "danger" : "info",
                    label: org.status === "Aktif" ? "Nonaktifkan" : "Aktifkan",
                    run: () =>
                      run((db, s) =>
                        organizationStatus(db, s, org.id, org.status === "Aktif" ? "Dinonaktifkan" : "Aktif"),
                      ).ok,
                  })
                }
              >
                {org.status === "Aktif" ? "Nonaktifkan" : "Aktifkan"}
              </Button>
            </>
          }
        />
        <Panel title="Profil organisasi">
          <div className="detail-grid">
            <DetailPair label="Jenis">{org.kind === "store" ? "Toko / restoran" : "Supplier"}</DetailPair>
            <DetailPair label="Alamat">{org.address}</DetailPair>
            <DetailPair label="Kontak">{org.contact}</DetailPair>
            <DetailPair label="Email">{org.email}</DetailPair>
            <DetailPair label="Zona waktu">{org.timezone}</DetailPair>
            <DetailPair label="Terdaftar">{dateLabel(org.createdAt)}</DetailPair>
          </div>
        </Panel>
        <Panel title="Pengguna organisasi">
          <MemberTable rows={db.members.filter((m) => m.orgId === org.id)} platform />
        </Panel>
        {edit && <OrganizationForm org={org} onClose={() => setEdit(false)} />}{" "}
        {invite && <MemberForm orgId={org.id} onClose={() => setInvite(false)} />}
      </>
    );
  return (
    <>
      <PageHeading
        title="Organisasi"
        subtitle="Pendaftaran bisnis dan supplier di platform Ruwang."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => navigate("organizations", "new")}>
            Daftarkan organisasi
          </Button>
        }
      />
      <Panel>
        <ListTable
          keyName="platform-orgs"
          rows={organizations}
          rowKey={(o) => o.id}
          statusOf={(o) => o.status}
          statuses={["Aktif", "Diundang", "Dinonaktifkan"]}
          searchText={(o) => o.name + " " + o.city + " " + o.kind}
          columns={[
            {
              key: "name",
              label: "Organisasi",
              render: (o) => <TextLink onClick={() => navigate("organizations", o.id)}>{o.name}</TextLink>,
            },
            { key: "type", label: "Jenis", render: (o) => (o.kind === "store" ? "Toko" : "Supplier") },
            { key: "city", label: "Kota", render: (o) => o.city },
            {
              key: "count",
              label: "Pengguna",
              render: (o) => db.members.filter((m) => m.orgId === o.id).length,
            },
            { key: "status", label: "Status", render: (o) => <Badge status={o.status} /> },
          ]}
        />
      </Panel>
      {target === "new" && <OrganizationForm onClose={() => navigate("organizations")} />}
    </>
  );
}
export function OrganizationForm({ org, onClose }: { org?: Organization; onClose: () => void }) {
  const { run, session, navigate } = useApp();
  const [f, setF] = useState<Omit<Organization, "id" | "createdAt" | "status">>(
    org
      ? { ...org }
      : { name: "", kind: "store", city: "", address: "", contact: "", email: "", timezone: "Asia/Jakarta" },
  );
  const [error, setError] = useState("");
  return (
    <Modal
      title={org ? "Edit profil organisasi" : "Daftarkan organisasi"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((db, s) => saveOrganization(db, s, f, org?.id));
              if (r.ok) {
                onClose();
                if (!org && session.role === "adminRuwang") navigate("organizations", r.value.id);
              } else setError(r.error);
            }}
          >
            Simpan profil
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Nama organisasi" required>
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Jenis">
          <select
            value={f.kind}
            disabled={!!org}
            onChange={(e) => setF({ ...f, kind: e.target.value as Organization["kind"] })}
          >
            <option value="store">Toko / restoran</option>
            <option value="supplier">Supplier</option>
          </select>
        </Field>
        {(["city", "address", "contact", "email"] as const).map((key, i) => (
          <Field key={key} label={["Kota", "Alamat", "Kontak", "Email"][i]}>
            <input value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
          </Field>
        ))}
        <Field label="Zona waktu">
          <select value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>
            {["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      {error && (
        <AlertBox title="Periksa organisasi" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
export function MemberForm({
  orgId,
  member,
  onClose,
}: {
  orgId: string;
  member?: Member;
  onClose: () => void;
}) {
  const { db, run } = useApp();
  const org = db.organizations.find((o) => o.id === orgId)!;
  const locs = db.locations.filter((l) => l.orgId === orgId && l.active);
  const roles: Role[] = org.kind === "supplier" ? ["supplier"] : STORE_ROLES;
  const [f, setF] = useState({
    name: member?.name ?? "",
    email: member?.email ?? "",
    role: member?.role ?? ((org.kind === "store" ? "owner" : "supplier") as Role),
    locations: member?.locations ?? locs.map((l) => l.id),
  });
  return (
    <Modal
      title={member ? "Edit akses pengguna" : "Undang pengguna"}
      subtitle={org.name}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              if (
                run(
                  (db, s) => saveMember(db, s, f, member?.id, orgId),
                  member ? "Akses pengguna diperbarui" : "Undangan pengguna dibuat",
                ).ok
              )
                onClose();
            }}
          >
            {member ? "Simpan akses" : "Buat undangan"}
          </Button>
        </>
      }
    >
      <Field label="Nama" required>
        <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </Field>
      <Field label="Email" required>
        <input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </Field>
      <Field label="Peran">
        <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
          {roles.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </Field>
      {org.kind === "store" && f.role !== "owner" && (
        <div className="check-list">
          <strong>Cakupan lokasi</strong>
          {locs.map((l) => (
            <label key={l.id}>
              <input
                type="checkbox"
                checked={f.locations.includes(l.id)}
                onChange={(e) =>
                  setF({
                    ...f,
                    locations: e.target.checked
                      ? [...f.locations, l.id]
                      : f.locations.filter((x) => x !== l.id),
                  })
                }
              />
              {l.name}
            </label>
          ))}
        </div>
      )}
    </Modal>
  );
}
export function MemberTable({ rows, platform = false }: { rows: Member[]; platform?: boolean }) {
  const { db, session, run, confirm } = useApp();
  const [edit, setEdit] = useState<Member | null>(null);
  return (
    <>
      <DataTable
        mobile="cards"
        rows={rows}
        rowKey={(m) => m.id}
        columns={[
          {
            key: "name",
            label: "Pengguna",
            render: (m) => (
              <div>
                <strong>{m.name}</strong>
                <div className="muted small">{m.email}</div>
              </div>
            ),
          },
          {
            key: "org",
            label: platform ? "Organisasi" : "Peran",
            render: (m) => (platform ? orgName(db, m.orgId) : ROLE_LABEL[m.role]),
          },
          {
            key: "scope",
            label: platform ? "Peran" : "Cakupan",
            render: (m) =>
              platform
                ? ROLE_LABEL[m.role]
                : m.role === "owner"
                  ? "Semua lokasi"
                  : m.locations
                      .map((l) => db.locations.find((x) => x.id === l)?.name)
                      .filter(Boolean)
                      .join(", ") || "Portal",
          },
          { key: "status", label: "Status", render: (m) => <Badge status={m.status} /> },
          {
            key: "action",
            label: "Aksi",
            actions: true,
            render: (m) =>
              m.id !== session.userId && (platform || ["owner", "supplier"].includes(session.role)) ? (
                <div className="row-actions">
                  <Button variant="table" onClick={() => setEdit(m)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      confirm({
                        title: m.status === "Aktif" ? "Nonaktifkan pengguna?" : "Aktifkan undangan?",
                        description: "Status keanggotaan menentukan akses workspace.",
                        tone: m.status === "Aktif" ? "danger" : "info",
                        label: m.status === "Aktif" ? "Nonaktifkan" : "Aktifkan",
                        run: () =>
                          run((d, s) =>
                            memberStatus(d, s, m.id, m.status === "Aktif" ? "Dinonaktifkan" : "Aktif"),
                          ).ok,
                      })
                    }
                  >
                    {m.status === "Aktif" ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />
      {edit && <MemberForm orgId={edit.orgId} member={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
export function InvitationsPage() {
  const { db } = useApp();
  const [org, setOrg] = useState("");
  return (
    <>
      <PageHeading
        title="Undangan pengguna"
        subtitle="Tinjau undangan Owner, petugas dan Admin Supplier."
        actions={
          <Button
            variant="primary"
            icon={Mail}
            onClick={() => setOrg(db.organizations.find((o) => !o.external)?.id ?? "")}
          >
            Undang pengguna
          </Button>
        }
      />
      <Panel>
        <MemberTable rows={db.members.filter((m) => m.orgId !== "ruwang")} platform />
      </Panel>
      {org && !org.startsWith("selected:") && (
        <Modal
          title="Pilih organisasi"
          onClose={() => setOrg("")}
          footer={
            <Button variant="primary" onClick={() => setOrg("selected:" + org)}>
              Lanjutkan
            </Button>
          }
        >
          <Field label="Organisasi">
            <select value={org.replace("selected:", "")} onChange={(e) => setOrg(e.target.value)}>
              {db.organizations
                .filter((o) => !o.external)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </select>
          </Field>
        </Modal>
      )}
      {org.startsWith("selected:") && <MemberForm orgId={org.slice(9)} onClose={() => setOrg("")} />}
    </>
  );
}
