"use client";
import { useEffect, useId, useState } from "react";
import {
  Plus,
  Edit3,
  Archive,
  ArrowLeft,
  ArrowRight,
  ShoppingCart,
  Settings2,
  AlertTriangle,
  CircleAlert,
  ClipboardCheck,
} from "lucide-react";
import { useApp } from "./store";
import {
  type DB,
  type Item,
  type Assignment,
  type Condition,
  type Bucket,
  CONDITIONS,
  stockRows,
  stockBalance,
  itemName,
  orgName,
  locName,
  memberName,
  dateTime,
  dateLabel,
  quantity,
  rupiah,
  scopedLocations,
  supplierLinks,
  hasLocation,
  confirmedIncoming,
  alertSuggestion,
  inScope,
} from "./domain";
import { saveItem, assignItem, archiveItem, changeCondition } from "./master";
import { alarmAction } from "./core";
import {
  Button,
  Badge,
  Panel,
  PageHeading,
  DataTable,
  ListTable,
  type Column,
  ItemCell,
  ItemThumb,
  TextLink,
  Modal,
  Field,
  NumberInput,
  DetailPair,
  Empty,
  AlertBox,
  Timeline,
  Tabs,
} from "./ui";
type StockRow = ReturnType<typeof stockRows>[number];
const statusList = ["Aman", "Minimum", "Habis", "Belum dikonfigurasi"];
const newItem = (db: DB, orgId: string): Omit<Item, "id" | "orgId" | "active"> => ({
  sku: "",
  name: "",
  category: db.categories[orgId]?.[0] ?? "",
  unit: db.units[orgId]?.[0] ?? "kg",
  pack: "karung",
  factor: 1,
  tracking: "Kuantitas",
  description: "",
});
export function StockPage() {
  const { db, session, target, navigate } = useApp();
  const [cat, setCategory] = useState("");
  const categoryKey = "ri-filter-category-" + session.orgId;
  useEffect(() => {
    try {
      setCategory(sessionStorage.getItem(categoryKey) ?? "");
    } catch {}
  }, [categoryKey]);
  const setCat = (value: string) => {
    setCategory(value);
    try {
      if (value) sessionStorage.setItem(categoryKey, value);
      else sessionStorage.removeItem(categoryKey);
    } catch {}
  };
  if (target) {
    const [itemId, locId] = target.split("~");
    const row = stockRows(db, { ...session, locationId: "" }).find(
      (r) => r.item.id === itemId && (!locId || r.locationId === locId),
    );
    if (row) return <StockDetail key={target} row={row} />;
  }
  const all = stockRows(db, session),
    rows = all.filter((r) => !cat || r.item.category === cat);
  const columns: Column<StockRow>[] = [
    {
      key: "name",
      label: "Barang / SKU",
      sort: (r) => r.item.name,
      render: (r) => (
        <ItemCell
          item={r.item}
          detail={r.item.sku + " · " + r.item.category}
          onClick={() => navigate("stock", r.item.id + "~" + r.locationId)}
        />
      ),
    },
    {
      key: "loc",
      label: "Lokasi",
      sort: (r) => locName(db, r.locationId),
      render: (r) => locName(db, r.locationId),
    },
    {
      key: "actual",
      label: "Stok aktual",
      sort: (r) => r.actual,
      render: (r) => <strong className="tabular">{quantity(r.actual, r.item.unit)}</strong>,
    },
    {
      key: "usable",
      label: "Stok layak",
      sort: (r) => r.usable,
      render: (r) => (
        <strong className={r.status === "Habis" ? "text-danger" : "tabular"}>
          {quantity(r.usable, r.item.unit)}
        </strong>
      ),
    },
    {
      key: "min",
      label: "Minimum",
      sort: (r) => r.minimum ?? -1,
      render: (r) => (r.minimum === null ? "—" : quantity(r.minimum, r.item.unit)),
    },
    {
      key: "incoming",
      label: "PO terkonfirmasi",
      render: (r) => (r.incoming ? quantity(r.incoming, r.item.unit) : "—"),
    },
    { key: "status", label: "Status", sort: (r) => r.status, render: (r) => <Badge status={r.status} /> },
  ];
  return (
    <>
      <PageHeading
        title="Persediaan"
        subtitle="Saldo per barang dan lokasi penyimpanan."
        actions={
          <>
            {["owner", "admin"].includes(session.role) && (
              <Button icon={Plus} variant="primary" onClick={() => navigate("catalog", "new")}>
                Tambah barang
              </Button>
            )}
            {["owner", "admin", "head", "finance"].includes(session.role) && (
              <Button onClick={() => navigate("reports")}>Lihat laporan</Button>
            )}
          </>
        }
      />
      <div className="mini-summary">
        <span>
          <b>{new Set(all.map((r) => r.item.id)).size}</b> SKU aktif
        </span>
        <span>
          <i className="risk-dot" />
          <b>{all.filter((r) => r.status === "Habis").length}</b> habis
        </span>
        <span>
          <i className="warn-dot" />
          <b>{all.filter((r) => r.status === "Minimum").length}</b> minimum
        </span>
        <span>
          <b>{all.filter((r) => r.actual !== r.usable).length}</b> kondisi khusus
        </span>
      </div>
      <Panel>
        <ListTable
          keyName={session.orgId + "-stock"}
          rows={rows}
          columns={columns}
          rowKey={(r) => r.item.id + "-" + r.locationId}
          searchText={(r) => r.item.name + " " + r.item.sku + " " + locName(db, r.locationId)}
          statusOf={(r) => r.status}
          statuses={statusList}
          placeholder="Cari barang atau SKU..."
          extraFiltersActive={Boolean(cat)}
          onResetExtraFilters={() => setCat("")}
          filterKey={cat}
          toolbar={
            <select aria-label="Kategori barang" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">Semua kategori</option>
              {db.categories[session.orgId]?.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          }
        />
      </Panel>
    </>
  );
}
function StockDetail({ row }: { row: StockRow }) {
  const { db, session, navigate } = useApp();
  const [assign, setAssign] = useState(false);
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const canEdit = ["owner", "admin"].includes(session.role);
  const related = db.offerLinks
    .filter((l) => l.storeId === session.orgId && l.itemId === row.item.id && l.verified)
    .flatMap((l) => {
      const offer = db.offers.find((o) => o.id === l.offerId && o.active);
      return offer ? [offer] : [];
    });
  const movements = db.movements
    .filter((m) => m.orgId === session.orgId && m.itemId === row.item.id && m.locationId === row.locationId)
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <button className="back-link" onClick={() => navigate("stock")}>
        <ArrowLeft size={16} /> Kembali ke persediaan
      </button>
      <PageHeading
        title={row.item.name}
        subtitle={
          <>
            <span>
              {row.item.sku} · {locName(db, row.locationId)}
            </span>
            <Badge status={row.status} />
          </>
        }
        actions={
          canEdit ? (
            <>
              <Button icon={Settings2} onClick={() => setAssign(true)}>
                Atur minimum
              </Button>
              <Button
                icon={Plus}
                variant="primary"
                onClick={() => navigate("settings", "adjust:" + row.item.id + "~" + row.locationId)}
              >
                Stok awal / koreksi
              </Button>
            </>
          ) : undefined
        }
      />
      <div className="stock-detail-summary">
        <ItemThumb item={row.item} size={84} />
        <div className="stock-detail-metrics">
          <div>
            <span>Stok aktual</span>
            <strong>{quantity(row.actual, row.item.unit)}</strong>
          </div>
          <div>
            <span>Stok layak</span>
            <strong>{quantity(row.usable, row.item.unit)}</strong>
          </div>
          <div>
            <span>Batas minimum</span>
            <strong>{row.minimum === null ? "—" : quantity(row.minimum, row.item.unit)}</strong>
          </div>
          <div>
            <span>PO terkonfirmasi</span>
            <strong>{quantity(row.incoming, row.item.unit)}</strong>
          </div>
          <div>
            <span>Transfer masuk (transit)</span>
            <strong>{quantity(row.transit, row.item.unit)}</strong>
          </div>
        </div>
      </div>
      {row.status !== "Aman" && row.status !== "Belum dikonfigurasi" && (
        <AlertBox
          title={row.status === "Habis" ? "Stok layak habis" : "Stok menyentuh batas minimum"}
          tone={row.status === "Habis" ? "danger" : "warning"}
          action={
            canEdit ? (
              <Button
                variant="primary"
                icon={ShoppingCart}
                onClick={() => {
                  const a = db.alarms.find(
                    (a) =>
                      a.itemId === row.item.id && a.locationId === row.locationId && a.status !== "Selesai",
                  );
                  navigate(
                    "orders",
                    a ? "new-alarm:" + a.id : "new-item:" + row.item.id + "~" + row.locationId,
                  );
                }}
              >
                Buat PO
              </Button>
            ) : undefined
          }
        >
          Segera tinjau kebutuhan pengadaan. Barang dalam perjalanan ditampilkan terpisah dari stok fisik.
        </AlertBox>
      )}
      <Panel
        title="Lot & kondisi barang"
        subtitle="Saldo fisik termasuk barang dalam kondisi khusus. Lot layak diprioritaskan berdasarkan kedaluwarsa (FEFO)."
      >
        <DataTable
          mobile="cards"
          rows={row.buckets}
          rowKey={(b) => b.lotId + "-" + b.condition}
          pagination={false}
          columns={[
            { key: "lot", label: "Lot / batch", render: (b) => b.code || "Tanpa lot" },
            { key: "expiry", label: "Kedaluwarsa", render: (b) => (b.expiry ? dateLabel(b.expiry) : "—") },
            { key: "qty", label: "Kuantitas", render: (b) => <b>{quantity(b.qty, row.item.unit)}</b> },
            { key: "condition", label: "Kondisi", render: (b) => <Badge status={b.effective} /> },
            {
              key: "action",
              label: "Aksi",
              actions: true,
              render: (b) =>
                canEdit ? (
                  <Button variant="table" onClick={() => setBucket(b)}>
                    Ubah kondisi
                  </Button>
                ) : null,
            },
          ]}
        />
      </Panel>
      <div className="two-grid">
        <Panel title="Pengaturan barang">
          <div className="detail-grid">
            <DetailPair label="Kategori">{row.item.category}</DetailPair>
            <DetailPair label="Satuan dasar">{row.item.unit}</DetailPair>
            <DetailPair label="Kemasan">
              1 {row.item.pack} = {row.item.factor} {row.item.unit}
            </DetailPair>
            <DetailPair label="Pelacakan">{row.item.tracking}</DetailPair>
            <DetailPair label="Target stok">
              {row.target === null ? "—" : quantity(row.target, row.item.unit)}
            </DetailPair>
            <DetailPair label="Penanggung jawab">{memberName(db, row.responsible)}</DetailPair>
            <DetailPair label="Supplier pilihan">{orgName(db, row.supplierId)}</DetailPair>
          </div>
        </Panel>
        <Panel title="Supplier barang">
          {related.length ? (
            <div className="compact-list">
              {related.map((o) => (
                <div className="compact-row" key={o.id}>
                  <div>
                    <strong>{orgName(db, o.supplierId)}</strong>
                    <span>
                      {o.pack} · {o.factor} {o.unit} · {o.leadDays} hari
                    </span>
                  </div>
                  {session.role !== "warehouse" && <strong>{rupiah(o.price)}</strong>}
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Belum ada penawaran terverifikasi" />
          )}
        </Panel>
      </div>
      <Panel title="Kartu stok" subtitle="Jurnal mutasi dari seluruh finalisasi di lokasi ini.">
        <DataTable
          rows={movements}
          rowKey={(m) => m.id}
          columns={[
            { key: "time", label: "Waktu", render: (m) => dateTime(m.at) },
            { key: "ref", label: "Referensi", render: (m) => m.reference },
            { key: "kind", label: "Tipe", render: (m) => m.kind },
            {
              key: "qty",
              label: "Mutasi",
              render: (m) => (
                <strong className={m.qty > 0 ? "text-success" : "text-danger"}>
                  {m.qty > 0 ? "+" : ""}
                  {quantity(m.qty, m.unit)}
                </strong>
              ),
            },
            { key: "condition", label: "Kondisi", render: (m) => m.condition },
            { key: "actor", label: "Petugas", render: (m) => memberName(db, m.actor) },
            { key: "reason", label: "Alasan", render: (m) => m.reason },
          ]}
        />
      </Panel>
      {assign && <AssignmentForm item={row.item} existing={row} onClose={() => setAssign(false)} />}
      {bucket && <ConditionForm row={row} bucket={bucket} onClose={() => setBucket(null)} />}
    </>
  );
}
function AssignmentForm({
  item,
  existing,
  onClose,
}: {
  item: Item;
  existing?: Assignment;
  onClose: () => void;
}) {
  const { db, session, run } = useApp();
  const [form, setForm] = useState<Assignment>(
    existing
      ? {
          itemId: item.id,
          locationId: existing.locationId,
          minimum: existing.minimum,
          target: existing.target,
          supplierId: existing.supplierId,
          responsible: existing.responsible,
        }
      : {
          itemId: item.id,
          locationId: session.locationId || scopedLocations(db, session)[0]?.id || "",
          minimum: null,
          target: null,
          supplierId: "",
          responsible: session.userId,
        },
  );
  const [error, setError] = useState("");
  const submit = () => {
    const r = run((d, s) => assignItem(d, s, form), "Pengaturan persediaan disimpan");
    if (r.ok) onClose();
    else setError(r.error);
  };
  return (
    <Modal
      title="Pengaturan barang per lokasi"
      subtitle={item.name}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={submit}>
            Simpan pengaturan
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Lokasi" required>
          <select
            value={form.locationId}
            disabled={Boolean(existing)}
            onChange={(e) => setForm({ ...form, locationId: e.target.value, responsible: session.userId })}
          >
            {scopedLocations(db, session).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={"Batas minimum (" + item.unit + ")"} hint="Kosongkan jika belum dikonfigurasi.">
          <NumberInput value={form.minimum} onChange={(minimum) => setForm({ ...form, minimum })} />
        </Field>
        <Field label={"Target stok (" + item.unit + ")"}>
          <NumberInput value={form.target} onChange={(target) => setForm({ ...form, target })} />
        </Field>
        <Field label="Supplier pilihan">
          <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
            <option value="">Pilih supplier</option>
            {supplierLinks(db, session.orgId).map((o) => (
              <option value={o.id} key={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Penanggung jawab">
          <select
            value={form.responsible}
            onChange={(e) => setForm({ ...form, responsible: e.target.value })}
          >
            {db.members
              .filter(
                (m) =>
                  m.orgId === session.orgId &&
                  ["admin", "owner", "head"].includes(m.role) &&
                  m.status === "Aktif" &&
                  (m.role === "owner" || m.locations.includes(form.locationId)),
              )
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </Field>
      </div>
      {error && <p className="form-error">{error}</p>}
    </Modal>
  );
}
function ConditionForm({ row, bucket, onClose }: { row: StockRow; bucket: Bucket; onClose: () => void }) {
  const { run, confirm } = useApp();
  const [to, setTo] = useState<Condition>(
    bucket.effective === "Kedaluwarsa" ? "Kedaluwarsa" : bucket.effective === "Layak" ? "Karantina" : "Layak",
  );
  const [qty, setQty] = useState<number | null>(bucket.qty);
  const [reason, setReason] = useState("");
  const [proof, setProof] = useState("");
  return (
    <Modal
      title="Ubah kondisi barang"
      subtitle={row.item.name + " · " + (bucket.code || "Tanpa lot")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() =>
              confirm({
                title: "Konfirmasi perubahan kondisi",
                description: "Saldo fisik tetap. Stok layak dihitung ulang dan alarm dapat berubah.",
                label: "Ubah kondisi",
                tone: "warning",
                run: () => {
                  const r = run((d, s) =>
                    changeCondition(d, s, {
                      locationId: row.locationId,
                      itemId: row.item.id,
                      lotId: bucket.lotId,
                      from: bucket.condition,
                      to,
                      qty: qty ?? 0,
                      reason,
                      proof,
                    }),
                  );
                  if (r.ok) onClose();
                  return r.ok;
                },
              })
            }
          >
            Lanjutkan
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <DetailPair label="Kondisi sekarang">
          <Badge status={bucket.effective} />
        </DetailPair>
        <Field label="Kondisi baru">
          <select value={to} onChange={(e) => setTo(e.target.value as Condition)}>
            {CONDITIONS.filter((c) => c !== bucket.condition).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label={"Kuantitas (" + row.item.unit + ")"}>
          <NumberInput value={qty} onChange={setQty} max={bucket.qty} />
        </Field>
        <Field label="Bukti / referensi">
          <input value={proof} onChange={(e) => setProof(e.target.value)} placeholder="Nama bukti" />
        </Field>
        <Field label="Alasan" required className="span-full">
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
export function CatalogPage() {
  const { db, session, target, navigate, confirm, run } = useApp();
  const [edit, setEdit] = useState(false);
  const [assign, setAssign] = useState(false);
  const item = db.items.find((i) => i.id === target && i.orgId === session.orgId);
  const canEdit = ["owner", "admin"].includes(session.role);
  if (target === "new" && canEdit)
    return (
      <>
        <PageHeading title="Katalog barang" subtitle="Kelola master bahan dan kemasan." />
        <ItemForm onClose={() => navigate("catalog")} />
      </>
    );
  if (item)
    return (
      <>
        <button className="back-link" onClick={() => navigate("catalog")}>
          <ArrowLeft size={16} /> Kembali ke katalog
        </button>
        <PageHeading
          title={item.name}
          subtitle={item.sku + " · " + item.category}
          actions={
            canEdit ? (
              <>
                <Button icon={Edit3} onClick={() => setEdit(true)}>
                  Edit barang
                </Button>
                <Button
                  icon={Archive}
                  variant={item.active ? "danger" : "primary"}
                  onClick={() =>
                    confirm({
                      title: item.active ? "Arsipkan barang?" : "Aktifkan barang?",
                      description:
                        "Perubahan status katalog memengaruhi transaksi baru. Histori barang tetap dapat ditelusuri.",
                      tone: item.active ? "danger" : "info",
                      label: item.active ? "Arsipkan" : "Aktifkan",
                      run: () => run((d, s) => archiveItem(d, s, item.id)).ok,
                    })
                  }
                >
                  {item.active ? "Arsipkan" : "Aktifkan"}
                </Button>
              </>
            ) : undefined
          }
        />
        <Panel title="Detail katalog">
          <div className="catalog-hero">
            <ItemThumb item={item} size={104} />
            <div className="detail-grid">
              <DetailPair label="SKU">{item.sku}</DetailPair>
              <DetailPair label="Kategori">{item.category}</DetailPair>
              <DetailPair label="Satuan">{item.unit}</DetailPair>
              <DetailPair label="Konversi">{item.pack + " = " + item.factor + " " + item.unit}</DetailPair>
              <DetailPair label="Pelacakan">{item.tracking}</DetailPair>
              <DetailPair label="Status">
                <Badge status={item.active ? "Aktif" : "Arsip"} />
              </DetailPair>
            </div>
          </div>
        </Panel>
        <Panel
          title="Penugasan lokasi"
          action={
            canEdit && item.active ? (
              <Button variant="primary" icon={Plus} onClick={() => setAssign(true)}>
                Tambah lokasi
              </Button>
            ) : undefined
          }
        >
          <DataTable
            rows={db.assignments.filter(
              (a) => a.itemId === item.id && hasLocation(db, session, a.locationId),
            )}
            rowKey={(a) => a.locationId}
            columns={[
              {
                key: "loc",
                label: "Lokasi",
                render: (a) => (
                  <TextLink onClick={() => navigate("stock", item.id + "~" + a.locationId)}>
                    {locName(db, a.locationId)}
                  </TextLink>
                ),
              },
              {
                key: "min",
                label: "Minimum",
                render: (a) => (a.minimum === null ? "—" : quantity(a.minimum, item.unit)),
              },
              {
                key: "target",
                label: "Target",
                render: (a) => (a.target === null ? "—" : quantity(a.target, item.unit)),
              },
              { key: "supplier", label: "Supplier", render: (a) => orgName(db, a.supplierId) },
            ]}
          />
        </Panel>
        {edit && <ItemForm item={item} onClose={() => setEdit(false)} />}
        {assign && <AssignmentForm item={item} onClose={() => setAssign(false)} />}
      </>
    );
  const items = db.items.filter((i) => i.orgId === session.orgId);
  return (
    <>
      <PageHeading
        title="Katalog barang"
        subtitle={items.filter((i) => i.active).length + " barang aktif dalam organisasi"}
        actions={
          canEdit ? (
            <Button variant="primary" icon={Plus} onClick={() => navigate("catalog", "new")}>
              Tambah barang
            </Button>
          ) : undefined
        }
      />
      <Panel>
        <ListTable
          keyName={session.orgId + "-catalog"}
          rows={items}
          rowKey={(i) => i.id}
          searchText={(i) => i.name + " " + i.sku + " " + i.category}
          statusOf={(i) => (i.active ? "Aktif" : "Arsip")}
          statuses={["Aktif", "Arsip"]}
          columns={[
            {
              key: "name",
              label: "Barang",
              sort: (i) => i.name,
              render: (i) => <ItemCell item={i} onClick={() => navigate("catalog", i.id)} />,
            },
            { key: "cat", label: "Kategori", sort: (i) => i.category, render: (i) => i.category },
            {
              key: "pack",
              label: "Satuan & kemasan",
              render: (i) => i.unit + " · " + i.pack + " (" + i.factor + " " + i.unit + ")",
            },
            { key: "track", label: "Pelacakan", render: (i) => i.tracking },
            {
              key: "loc",
              label: "Lokasi",
              render: (i) => db.assignments.filter((a) => a.itemId === i.id).length,
            },
            {
              key: "status",
              label: "Status",
              render: (i) => <Badge status={i.active ? "Aktif" : "Arsip"} />,
            },
          ]}
        />
      </Panel>
    </>
  );
}
function ItemForm({ item, onClose }: { item?: Item; onClose: () => void }) {
  const { db, session, run, navigate } = useApp();
  const [form, setForm] = useState(item ? { ...item } : newItem(db, session.orgId));
  const [loc, setLoc] = useState(session.locationId || scopedLocations(db, session)[0]?.id || "");
  const [min, setMin] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [supplier, setSupplier] = useState("");
  const [error, setError] = useState("");
  const photoId = useId();
  const choosePhoto = (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 150 * 1024) {
      setError("Gunakan foto JPG, PNG atau WebP hingga 150 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const photo = reader.result;
        setForm((f) => ({ ...f, photo }));
        setError("");
      }
    };
    reader.onerror = () => setError("Foto tidak dapat dibaca.");
    reader.readAsDataURL(file);
  };
  const submit = () => {
    const r = run((d, s) => {
      const saved = saveItem(d, s, form, item?.id);
      if (!item && loc)
        assignItem(d, s, {
          itemId: saved.id,
          locationId: loc,
          minimum: min,
          target,
          supplierId: supplier,
          responsible: s.userId,
        });
      return saved;
    }, "Katalog barang disimpan");
    if (r.ok) {
      onClose();
      navigate("catalog", r.value.id);
    } else setError(r.error);
  };
  return (
    <Modal
      title={item ? "Edit barang" : "Tambah barang"}
      subtitle="Atur identitas, satuan dan pelacakan barang."
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={submit}>
            Simpan barang
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Nama barang" required>
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Contoh: Beras sushi"
          />
        </Field>
        <Field label="Kode SKU" required>
          <input
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value })}
            placeholder="NR-027"
          />
        </Field>
        <Field label="Kategori">
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {db.categories[session.orgId]?.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Satuan dasar">
          <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
            {db.units[session.orgId]?.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Nama kemasan">
          <input
            value={form.pack}
            onChange={(e) => setForm({ ...form, pack: e.target.value })}
            placeholder="Karung, dus, botol"
          />
        </Field>
        <Field label={"Isi per kemasan (" + form.unit + ")"}>
          <NumberInput value={form.factor} onChange={(n) => setForm({ ...form, factor: n ?? 0 })} />
        </Field>
        <Field label="Pelacakan">
          <select
            value={form.tracking}
            onChange={(e) => setForm({ ...form, tracking: e.target.value as Item["tracking"] })}
          >
            {["Kuantitas", "Lot", "Lot & kedaluwarsa"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Deskripsi">
          <input
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </Field>
      </div>
      <div className="photo-form-row">
        <ItemThumb
          item={{ name: form.name || "Foto barang", image: form.image, photo: form.photo }}
          size={56}
        />
        <div>
          <label htmlFor={photoId} className="btn btn-secondary">
            Pilih foto barang
          </label>
          <input
            className="sr-only"
            id={photoId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              choosePhoto(e.target.files?.[0]);
              e.currentTarget.value = "";
            }}
          />
          <p className="field-hint">Opsional · JPG, PNG, atau WebP · maks. 150 KB</p>
        </div>
        {form.photo && (
          <Button variant="ghost" onClick={() => setForm({ ...form, photo: "" })}>
            Lepas foto
          </Button>
        )}
      </div>
      {!item && (
        <>
          <div className="form-divider">Penugasan lokasi pertama</div>
          <div className="form-grid">
            <Field label="Lokasi">
              <select value={loc} onChange={(e) => setLoc(e.target.value)}>
                <option value="">Belum ditugaskan</option>
                {scopedLocations(db, session).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={"Batas minimum (" + form.unit + ")"}>
              <NumberInput value={min} onChange={setMin} />
            </Field>
            <Field label={"Target stok (" + form.unit + ")"}>
              <NumberInput value={target} onChange={setTarget} />
            </Field>
            <Field label="Supplier">
              <select value={supplier} onChange={(e) => setSupplier(e.target.value)}>
                <option value="">Tidak ada</option>
                {supplierLinks(db, session.orgId).map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </Modal>
  );
}
export function AlarmPage() {
  const { db, session, target, navigate, confirm, run } = useApp();
  const [tab, setTab] = useState("active");
  const all = db.alarms.filter((a) => inScope(db, session, a));
  const alarm = all.find((a) => a.id === target);
  const can = ["owner", "admin", "head"].includes(session.role);
  if (alarm) {
    const item = db.items.find((i) => i.id === alarm.itemId)!;
    const a = db.assignments.find((a) => a.itemId === alarm.itemId && a.locationId === alarm.locationId);
    const balance = stockBalance(db, alarm.itemId, alarm.locationId);
    const suggestion = a ? alertSuggestion(db, a, balance.usable, item.factor) : null;
    return (
      <>
        <button className="back-link" onClick={() => navigate("alarms")}>
          <ArrowLeft size={16} /> Kembali ke alarm
        </button>
        <PageHeading
          title={item.name}
          subtitle={
            <>
              <Badge status={alarm.severity} />
              <Badge status={alarm.status} />
              {locName(db, alarm.locationId)}
            </>
          }
          actions={
            can && alarm.status !== "Selesai" ? (
              <>
                {alarm.status === "Aktif" && (
                  <Button
                    onClick={() =>
                      run((d, s) => alarmAction(d, s, alarm.id, "Ditinjau", ""), "Alarm ditinjau")
                    }
                  >
                    Tandai ditinjau
                  </Button>
                )}
                <Button
                  onClick={() =>
                    confirm({
                      title: "Catat tindak lanjut",
                      description: "Catatan disimpan pada riwayat peringatan.",
                      label: "Simpan tindak lanjut",
                      reason: true,
                      run: (reason) =>
                        run((d, s) => alarmAction(d, s, alarm.id, "Ditindaklanjuti", reason)).ok,
                    })
                  }
                >
                  Catat tindak lanjut
                </Button>
                {["owner", "admin"].includes(session.role) && (
                  <Button
                    variant="primary"
                    icon={ShoppingCart}
                    onClick={() => navigate("orders", "new-alarm:" + alarm.id)}
                  >
                    Buat PO
                  </Button>
                )}
              </>
            ) : undefined
          }
        />
        <AlertBox
          title={
            alarm.status === "Selesai"
              ? "Alarm telah pulih"
              : alarm.severity === "Habis"
                ? "Stok layak habis"
                : "Stok mencapai minimum"
          }
          tone={alarm.status === "Selesai" ? "success" : alarm.severity === "Habis" ? "danger" : "warning"}
        >
          Alarm aktif dipantau otomatis dari saldo yang layak digunakan.
        </AlertBox>
        <Panel title="Kondisi persediaan">
          <div className="detail-grid">
            <DetailPair label="Stok aktual">{quantity(balance.actual, item.unit)}</DetailPair>
            <DetailPair label="Stok layak">{quantity(balance.usable, item.unit)}</DetailPair>
            <DetailPair label="Minimum">
              {a?.minimum == null ? "—" : quantity(a.minimum, item.unit)}
            </DetailPair>
            <DetailPair label="Target">{a?.target == null ? "—" : quantity(a.target, item.unit)}</DetailPair>
            <DetailPair label="PO terkonfirmasi">
              {quantity(confirmedIncoming(db, item.id, alarm.locationId), item.unit)}
            </DetailPair>
            <DetailPair label="Saran pembelian">
              {suggestion === null ? "Tentukan jumlah sendiri" : suggestion + " " + item.pack}
            </DetailPair>
            <DetailPair label="Supplier pilihan">{orgName(db, a?.supplierId ?? "")}</DetailPair>
            <DetailPair label="Penanggung jawab">{memberName(db, alarm.owner)}</DetailPair>
            <DetailPair label="Dibuka">{dateTime(alarm.openedAt)}</DetailPair>
          </div>
        </Panel>
        <div className="two-grid">
          <Panel title="PO terkait">
            {alarm.poIds.length ? (
              <div className="compact-list">
                {db.orders
                  .filter((p) => alarm.poIds.includes(p.id))
                  .map((p) => (
                    <button className="compact-row" key={p.id} onClick={() => navigate("orders", p.id)}>
                      <div>
                        <strong>{p.number}</strong>
                        <span>{orgName(db, p.supplierId)}</span>
                      </div>
                      <Badge status={p.status} />
                    </button>
                  ))}
              </div>
            ) : (
              <Empty title="Belum ada PO terkait" text="Buat pesanan setelah meninjau kebutuhan stok." />
            )}
          </Panel>
          <Panel title="Riwayat alarm">
            <Timeline history={alarm.history} db={db} />
          </Panel>
        </div>
      </>
    );
  }
  const active = all.filter((a) => a.status !== "Selesai");
  const rows = (tab === "active" ? active : all.filter((a) => a.status === "Selesai")).sort(
    (a, b) => Number(a.severity !== "Habis") - Number(b.severity !== "Habis"),
  );
  return (
    <>
      <PageHeading title="Alarm stok" subtitle="Prioritaskan kekurangan stok yang memerlukan tindakan." />
      <div className="alarm-summary">
        <div className="alarm-summary-card critical">
          <CircleAlert size={24} />
          <div>
            <b>{active.filter((a) => a.severity === "Habis").length}</b>
            <span>Stok habis</span>
          </div>
        </div>
        <div className="alarm-summary-card attention">
          <AlertTriangle size={24} />
          <div>
            <b>{active.filter((a) => a.severity === "Minimum").length}</b>
            <span>Stok minimum</span>
          </div>
        </div>
        <div className="alarm-summary-card">
          <ClipboardCheck size={24} />
          <div>
            <b>{active.filter((a) => a.status === "Ditindaklanjuti").length}</b>
            <span>Ditindaklanjuti</span>
          </div>
        </div>
      </div>
      <Panel>
        <Tabs
          tabs={[
            { key: "active", label: "Alarm aktif", count: active.length },
            { key: "closed", label: "Riwayat selesai", count: all.length - active.length },
          ]}
          value={tab}
          onChange={setTab}
        />
        <ListTable
          keyName={session.orgId + "-alarms-" + tab}
          rows={rows}
          rowKey={(a) => a.id}
          searchText={(a) => itemName(db, a.itemId) + " " + locName(db, a.locationId)}
          statusOf={(a) => a.severity}
          statuses={["Habis", "Minimum"]}
          columns={[
            {
              key: "item",
              label: "Barang",
              render: (a) => (
                <ItemCell
                  item={db.items.find((i) => i.id === a.itemId)!}
                  onClick={() => navigate("alarms", a.id)}
                />
              ),
            },
            { key: "loc", label: "Lokasi", render: (a) => locName(db, a.locationId) },
            {
              key: "qty",
              label: "Stok layak / minimum",
              render: (a) => {
                const i = db.items.find((i) => i.id === a.itemId)!;
                const as = db.assignments.find((x) => x.itemId === a.itemId && x.locationId === a.locationId);
                return (
                  <strong>
                    {quantity(stockBalance(db, a.itemId, a.locationId).usable, i.unit)} / {as?.minimum ?? "—"}
                  </strong>
                );
              },
            },
            { key: "severity", label: "Urgensi", render: (a) => <Badge status={a.severity} /> },
            {
              key: "status",
              label: "Tindak lanjut",
              render: (a) => <Badge status={a.status} tone={a.status === "Selesai" ? "success" : "info"} />,
            },
            { key: "at", label: "Sejak", render: (a) => dateTime(a.openedAt) },
            {
              key: "action",
              label: "Aksi",
              actions: true,
              render: (a) => (
                <Button
                  variant="table"
                  aria-label={"Tinjau alarm " + itemName(db, a.itemId)}
                  onClick={() => navigate("alarms", a.id)}
                >
                  Tinjau <ArrowRight aria-hidden="true" />
                </Button>
              ),
            },
          ]}
        />
      </Panel>
    </>
  );
}
