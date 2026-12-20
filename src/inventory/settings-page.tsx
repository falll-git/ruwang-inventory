"use client";
import { useState, useEffect } from "react";
import { Plus, Edit3, Mail, RotateCcw, CheckCircle2 } from "lucide-react";
import { useApp } from "./store";
import {
  type Location,
  type Adjustment,
  type Condition,
  CONDITIONS,
  APPROVERS,
  inScope,
  stockBuckets,
  locName,
  itemName,
  itemUnit,
  dateTime,
  dateLabel,
  quantity,
  scopedLocations,
  isoDay,
  zoneLabel,
} from "./domain";
import { saveLocation, archiveLocation, createAdjustment, decideAdjustment } from "./master";
import { permit, audit, required, changeClock } from "./core";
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
  Empty,
  Tabs,
} from "./ui";
import { OrganizationForm, MemberForm, MemberTable } from "./partner-pages";
import { LocationField, itemsAt, ItemPicker } from "./form-parts";
const tabs = [
  { key: "profile", label: "Organisasi" },
  { key: "locations", label: "Lokasi" },
  { key: "members", label: "Pengguna & peran" },
  { key: "master", label: "Kategori & satuan" },
  { key: "adjust", label: "Stok awal / koreksi" },
  { key: "schedule", label: "Jadwal opname" },
  { key: "notifications", label: "Notifikasi" },
  { key: "audit", label: "Audit log" },
  { key: "demo", label: "Data demo" },
];
export function SettingsPage() {
  const { db, session, target, navigate, run, confirm, reset } = useApp();
  const org = db.organizations.find((o) => o.id === session.orgId);
  const owner = session.role === "owner",
    supplier = session.role === "supplier";
  const available = supplier
    ? tabs.filter((t) => ["profile", "members", "demo"].includes(t.key))
    : owner
      ? tabs
      : tabs.filter((t) =>
          ["profile", "locations", "adjust", "schedule", "notifications", "audit", "demo"].includes(t.key),
        );
  const [tab, setTab] = useState(
    target.startsWith("adjust:") || db.adjustments.some((a) => a.id === target) ? "adjust" : "profile",
  );
  const [profile, setProfile] = useState(false),
    [locationForm, setLocationForm] = useState<Location | null | undefined>(undefined),
    [invite, setInvite] = useState(false),
    [adjust, setAdjust] = useState(target.startsWith("adjust:"));
  const [details, setDetails] = useState(
    db.adjustments.find((a) => a.id === target && inScope(db, session, a, false)) ?? null,
  );
  useEffect(() => {
    if (target.startsWith("adjust:")) {
      setTab("adjust");
      setAdjust(true);
    } else if (db.adjustments.some((a) => a.id === target)) {
      setTab("adjust");
      setDetails(db.adjustments.find((a) => a.id === target && inScope(db, session, a, false)) ?? null);
    }
  }, [target]);
  const selectTab = (key: string) => {
    setTab(key);
    if (target) navigate("settings");
  };
  if (!org) return <Empty title="Organisasi tidak tersedia" />;
  const timezone = org.timezone;
  const resetAsk = () =>
    confirm({
      title: "Reset seluruh data demo?",
      description:
        "Data transaksi, pengaturan, pengguna dan notifikasi simulasi akan dikembalikan ke kondisi awal.",
      tone: "danger",
      label: "Reset seluruh data",
      run: () => {
        reset();
        return true;
      },
    });
  return (
    <>
      <PageHeading title="Pengaturan" subtitle={org.name} />
      <Panel className="settings-panel">
        <Tabs tabs={available} value={tab} onChange={selectTab} />
        {tab === "profile" && (
          <div className="settings-body">
            <div className="settings-title">
              <h2>Profil organisasi</h2>
              {(owner || supplier) && (
                <Button icon={Edit3} onClick={() => setProfile(true)}>
                  Edit profil
                </Button>
              )}
            </div>
            <div className="detail-grid">
              <DetailPair label="Nama organisasi">{org.name}</DetailPair>
              <DetailPair label="Jenis">{org.kind === "store" ? "Toko / restoran" : "Supplier"}</DetailPair>
              <DetailPair label="Kota">{org.city}</DetailPair>
              <DetailPair label="Alamat">{org.address}</DetailPair>
              <DetailPair label="Kontak">{org.contact}</DetailPair>
              <DetailPair label="Email">{org.email}</DetailPair>
              <DetailPair label="Zona waktu">{timezone}</DetailPair>
              <DetailPair label="Status">
                <Badge status={org.status} />
              </DetailPair>
            </div>
          </div>
        )}
        {tab === "locations" && (
          <div className="settings-body">
            <div className="settings-title">
              <h2>Cabang & lokasi penyimpanan</h2>
              {owner && (
                <Button variant="primary" icon={Plus} onClick={() => setLocationForm(null)}>
                  Tambah lokasi
                </Button>
              )}
            </div>
            <DataTable
              mobile="cards"
              rows={db.locations.filter(
                (l) =>
                  l.orgId === session.orgId &&
                  (owner || scopedLocations(db, session, false).some((x) => x.id === l.id)),
              )}
              rowKey={(l) => l.id}
              columns={[
                { key: "branch", label: "Cabang", render: (l) => l.branch },
                { key: "name", label: "Lokasi", render: (l) => <strong>{l.name}</strong> },
                { key: "type", label: "Jenis", render: (l) => l.kind },
                {
                  key: "stock",
                  label: "Penyimpanan stok",
                  render: (l) => (
                    <Badge status={l.stock ? "Ya" : "Tujuan pemakaian"} tone={l.stock ? "info" : "neutral"} />
                  ),
                },
                {
                  key: "status",
                  label: "Status",
                  render: (l) => <Badge status={l.active ? "Aktif" : "Arsip"} />,
                },
                {
                  key: "act",
                  label: "Aksi",
                  actions: true,
                  render: (l) =>
                    owner ? (
                      <div className="row-actions">
                        <Button icon={Edit3} variant="table" onClick={() => setLocationForm(l)}>
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() =>
                            confirm({
                              title: l.active ? "Arsipkan lokasi?" : "Aktifkan lokasi?",
                              description:
                                "Lokasi dengan saldo atau dokumen aktif harus diselesaikan sebelum dapat diarsipkan.",
                              tone: l.active ? "danger" : "info",
                              label: l.active ? "Arsipkan" : "Aktifkan",
                              run: () => run((db, s) => archiveLocation(db, s, l.id)).ok,
                            })
                          }
                        >
                          {l.active ? "Arsipkan" : "Aktifkan"}
                        </Button>
                      </div>
                    ) : null,
                },
              ]}
            />
          </div>
        )}
        {tab === "members" && (
          <div className="settings-body">
            <div className="settings-title">
              <h2>Keanggotaan pengguna</h2>
              <Button icon={Mail} variant="primary" onClick={() => setInvite(true)}>
                Undang pengguna
              </Button>
            </div>
            <MemberTable rows={db.members.filter((m) => m.orgId === session.orgId)} />
          </div>
        )}
        {tab === "master" && owner && <MasterSettings />}
        {tab === "adjust" && !supplier && (
          <div className="settings-body">
            <div className="settings-title">
              <h2>Stok awal & koreksi</h2>
              {["owner", "admin"].includes(session.role) && (
                <Button variant="primary" icon={Plus} onClick={() => setAdjust(true)}>
                  Ajukan penyesuaian
                </Button>
              )}
            </div>
            <AlertBox title="Persetujuan wajib" tone="info">
              Stok awal dan koreksi baru diposting setelah Kepala Gudang atau Owner menyetujui.
            </AlertBox>
            <ListTable
              keyName={session.orgId + "-adj"}
              rows={db.adjustments.filter((a) => inScope(db, session, a, false))}
              rowKey={(a) => a.id}
              searchText={(a) => a.number + " " + itemName(db, a.itemId)}
              statusOf={(a) => a.status}
              statuses={["Menunggu persetujuan", "Selesai", "Ditolak", "Dibatalkan"]}
              columns={[
                {
                  key: "num",
                  label: "Nomor",
                  render: (a) => <TextLink onClick={() => setDetails(a)}>{a.number}</TextLink>,
                },
                { key: "item", label: "Barang", render: (a) => itemName(db, a.itemId) },
                { key: "loc", label: "Lokasi", render: (a) => locName(db, a.locationId) },
                { key: "type", label: "Jenis", render: (a) => a.type },
                {
                  key: "qty",
                  label: "Jumlah",
                  render: (a) => <b>{quantity(a.qty, itemUnit(db, a.itemId))}</b>,
                },
                { key: "status", label: "Status", render: (a) => <Badge status={a.status} /> },
              ]}
            />
          </div>
        )}
        {tab === "schedule" && (
          <div className="settings-body">
            <div className="settings-title">
              <h2>Jadwal stock opname</h2>
              <Button variant="primary" onClick={() => navigate("opname")}>
                Buka stock opname
              </Button>
            </div>
            <AlertBox title="Jadwal rutin akhir bulan" tone="info">
              Setiap lokasi penyimpanan memiliki sesi pada hari terakhir bulan. Jam dapat disesuaikan oleh
              Owner melalui pengaturan lokasi.
            </AlertBox>
            <DataTable
              mobile="cards"
              rows={scopedLocations(db, session)}
              rowKey={(l) => l.id}
              columns={[
                { key: "name", label: "Lokasi", render: (l) => l.name },
                { key: "time", label: "Jam", render: (l) => l.opnameTime + " " + zoneLabel(l.timezone) },
                { key: "timezone", label: "Zona waktu", render: (l) => l.timezone },
                {
                  key: "SO",
                  label: "Jadwal berikut",
                  render: (l) => {
                    const o = db.opname.find((o) => o.locationId === l.id && o.status === "Dijadwalkan");
                    return o ? (
                      <TextLink onClick={() => navigate("opname", o.id)}>
                        {dateLabel(o.scheduledDate)}
                      </TextLink>
                    ) : (
                      "—"
                    );
                  },
                },
                {
                  key: "action",
                  label: "Aksi",
                  actions: true,
                  render: (l) =>
                    owner ? (
                      <Button variant="table" onClick={() => setLocationForm(l)}>
                        Ubah jam
                      </Button>
                    ) : null,
                },
              ]}
            />
          </div>
        )}
        {tab === "notifications" && (
          <div className="settings-body">
            <h2>Preferensi notifikasi</h2>
            <div className="settings-option">
              <div>
                <strong>Alarm minimum & stok habis</strong>
                <p>Notifikasi transaksi penting otomatis dikirim ke peran yang bertanggung jawab.</p>
              </div>
              <Badge status="Aktif" />
            </div>
            <div className="settings-option">
              <div>
                <strong>Pengingat stock opname</strong>
                <p>Pengingat in-app H-3 dan hari pelaksanaan pada lokasi yang ditugaskan.</p>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  aria-label="Aktifkan pengingat stock opname"
                  checked={db.noticeSettings[session.orgId] !== false}
                  disabled={!owner}
                  onChange={(e) =>
                    run((d, s) => {
                      permit(d, s, ["owner"]);
                      d.noticeSettings[s.orgId] = e.target.checked;
                      audit(d, s, "Preferensi pengingat diubah", "notification");
                    })
                  }
                />
                <span />
              </label>
            </div>
            <div className="settings-option">
              <div>
                <strong>Status PO dan pengiriman</strong>
                <p>Notifikasi perubahan pesanan lintas toko dan supplier.</p>
              </div>
              <Badge status="Aktif" />
            </div>
          </div>
        )}
        {tab === "audit" && (
          <div className="settings-body">
            <h2>Audit log</h2>
            <ListTable
              rows={db.audit.filter((a) => a.orgId === session.orgId)}
              rowKey={(a) => a.id}
              keyName={session.orgId + "-audit"}
              searchText={(a) => a.action + " " + a.entity + " " + a.detail}
              columns={[
                { key: "date", label: "Waktu", render: (a) => dateTime(a.at) },
                {
                  key: "actor",
                  label: "Pelaku",
                  render: (a) => db.members.find((m) => m.id === a.actor)?.name ?? a.actor,
                },
                { key: "action", label: "Aksi", render: (a) => a.action },
                { key: "entity", label: "Referensi", render: (a) => a.entity },
                { key: "detail", label: "Detail", render: (a) => a.detail },
              ]}
            />
          </div>
        )}
        {tab === "demo" && (
          <div className="settings-body">
            <h2>Data simulasi</h2>
            <AlertBox title="Mode demo lokal" tone="info">
              Workspace toko, gudang dan supplier menggunakan data yang sama pada browser ini.
            </AlertBox>
            {!supplier && ["owner", "admin"].includes(session.role) && <ClockSettings />}
            <div className="settings-option">
              <div>
                <strong>Reset data demo</strong>
                <p>Kembalikan seluruh transaksi, organisasi, pengguna serta konfigurasi ke fixture awal.</p>
              </div>
              <Button icon={RotateCcw} variant="danger" onClick={resetAsk}>
                Reset demo
              </Button>
            </div>
          </div>
        )}
      </Panel>
      {profile && <OrganizationForm org={org} onClose={() => setProfile(false)} />}
      {locationForm !== undefined && (
        <LocationForm location={locationForm ?? undefined} onClose={() => setLocationForm(undefined)} />
      )}
      {invite && <MemberForm orgId={session.orgId} onClose={() => setInvite(false)} />}
      {adjust && (
        <AdjustmentForm
          target={target}
          onClose={() => {
            setAdjust(false);
            if (target) navigate("settings");
          }}
        />
      )}
      {details &&
        (() => {
          const a = db.adjustments.find((a) => a.id === details.id && inScope(db, session, a, false));
          return a ? (
            <Modal
              title={a.number}
              subtitle={a.type + " · " + itemName(db, a.itemId)}
              onClose={() => setDetails(null)}
              footer={
                <>
                  <Button onClick={() => setDetails(null)}>Tutup</Button>
                  {a.status === "Menunggu persetujuan" && APPROVERS.includes(session.role) && (
                    <>
                      <Button
                        variant="danger"
                        onClick={() =>
                          confirm({
                            title: "Tolak penyesuaian?",
                            description: "Usulan tidak mengubah saldo.",
                            tone: "danger",
                            reason: true,
                            label: "Tolak",
                            run: (r) => run((d, s) => decideAdjustment(d, s, a.id, false, r)).ok,
                          })
                        }
                      >
                        Tolak
                      </Button>
                      <Button
                        variant="primary"
                        icon={CheckCircle2}
                        onClick={() =>
                          confirm({
                            title: "Setujui penyesuaian saldo?",
                            description: "Jumlah koreksi akan diposting ke jurnal stok setelah validasi.",
                            tone: "warning",
                            label: "Setujui & posting",
                            run: () =>
                              run(
                                (db, s) => decideAdjustment(db, s, a.id, true),
                                "Penyesuaian saldo diposting",
                              ).ok,
                          })
                        }
                      >
                        Setujui
                      </Button>
                    </>
                  )}
                </>
              }
            >
              <div className="detail-grid">
                <DetailPair label="Status">
                  <Badge status={a.status} />
                </DetailPair>
                <DetailPair label="Lokasi">{locName(db, a.locationId)}</DetailPair>
                <DetailPair label="Jumlah">{quantity(a.qty, itemUnit(db, a.itemId))}</DetailPair>
                <DetailPair label="Kondisi">{a.condition}</DetailPair>
                <DetailPair label="Alasan">{a.reason}</DetailPair>
                <DetailPair label="Referensi">{a.reference}</DetailPair>
              </div>
            </Modal>
          ) : null;
        })()}
    </>
  );
}
function LocationForm({ location, onClose }: { location?: Location; onClose: () => void }) {
  const { db, session, run } = useApp();
  const [f, setF] = useState<Omit<Location, "id" | "orgId" | "active">>(
    location
      ? { ...location }
      : {
          branch: "",
          name: "",
          kind: "Gudang",
          stock: true,
          address: "",
          timezone: db.organizations.find((o) => o.id === session.orgId)?.timezone ?? "Asia/Jakarta",
          opnameTime: "21:00",
        },
  );
  const [error, setError] = useState("");
  return (
    <Modal
      title={location ? "Edit lokasi" : "Tambah lokasi"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((db, s) => saveLocation(db, s, f, location?.id));
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Simpan lokasi
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Cabang / outlet">
          <input value={f.branch} onChange={(e) => setF({ ...f, branch: e.target.value })} />
        </Field>
        <Field label="Nama lokasi">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Jenis lokasi">
          <select
            value={f.kind}
            onChange={(e) => {
              const kind = e.target.value as Location["kind"];
              setF({ ...f, kind, stock: kind !== "Tujuan pemakaian" });
            }}
          >
            {["Gudang", "Cold storage", "Dapur", "Tujuan pemakaian"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Menyimpan stok">
          <select
            value={f.stock ? "yes" : "no"}
            onChange={(e) => setF({ ...f, stock: e.target.value === "yes" })}
          >
            <option value="yes">Ya</option>
            <option value="no">Tidak</option>
          </select>
        </Field>
        <Field label="Alamat" className="span-full">
          <input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        </Field>
        <Field label="Zona waktu">
          <select value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>
            {["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Jam opname">
          <input
            type="time"
            value={f.opnameTime}
            onChange={(e) => setF({ ...f, opnameTime: e.target.value })}
          />
        </Field>
      </div>
      {error && (
        <AlertBox title="Periksa lokasi" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function MasterSettings() {
  const { db, session, run, confirm } = useApp();
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("");
  const add = (kind: "categories" | "units", value: string) => {
    const r = run((d, s) => {
      permit(d, s, ["owner"]);
      const v = required(value, "Nama wajib diisi.");
      if (d[kind][s.orgId].some((x) => x.toLowerCase() === v.toLowerCase())) throw Error("Sudah terdaftar.");
      d[kind][s.orgId].push(v);
      audit(d, s, "Master " + kind + " ditambah", v);
    });
    if (r.ok) {
      if (kind === "categories") setCategory("");
      else setUnit("");
    }
  };
  return (
    <div className="settings-body two-grid">
      {(["categories", "units"] as const).map((kind) => (
        <Panel key={kind} title={kind === "categories" ? "Kategori barang" : "Satuan dasar"}>
          <div className="inline-form">
            <input
              aria-label={kind === "categories" ? "Kategori baru" : "Satuan baru"}
              value={kind === "categories" ? category : unit}
              onChange={(e) =>
                kind === "categories" ? setCategory(e.target.value) : setUnit(e.target.value)
              }
            />
            <Button icon={Plus} onClick={() => add(kind, kind === "categories" ? category : unit)}>
              Tambah
            </Button>
          </div>
          <div className="compact-list">
            {db[kind][session.orgId]?.map((v) => (
              <div className="compact-row" key={v}>
                <strong>{v}</strong>
                <Button
                  variant="ghost"
                  onClick={() =>
                    confirm({
                      title: "Arsipkan " + v + "?",
                      description: "Master yang masih dirujuk katalog tidak dapat dihapus.",
                      tone: "danger",
                      label: "Arsipkan",
                      run: () =>
                        run((d, s) => {
                          permit(d, s, ["owner"]);
                          if (
                            d.items.some(
                              (i) =>
                                i.orgId === s.orgId && (kind === "categories" ? i.category : i.unit) === v,
                            )
                          )
                            throw Error("Master masih digunakan katalog.");
                          d[kind][s.orgId] = d[kind][s.orgId].filter((x) => x !== v);
                          audit(d, s, "Master diarsipkan", v);
                        }).ok,
                    })
                  }
                >
                  Arsipkan
                </Button>
              </div>
            ))}
          </div>
        </Panel>
      ))}
    </div>
  );
}
function AdjustmentForm({ target, onClose }: { target: string; onClose: () => void }) {
  const { db, session, run } = useApp();
  const [itemId, locId] = target.startsWith("adjust:") ? target.slice(7).split("~") : ["", ""];
  const loc = locId || session.locationId || scopedLocations(db, session)[0]?.id || "";
  const [f, setF] = useState({
    locationId: loc,
    itemId: itemId || itemsAt(db, session.orgId, loc)[0]?.id || "",
    type: "Koreksi" as Adjustment["type"],
    qty: 1,
    condition: "Layak" as Condition,
    lotId: "",
    lotCode: "",
    expiry: "",
    reason: "",
    reference: "",
  });
  const item = db.items.find((i) => i.id === f.itemId);
  const [error, setError] = useState("");
  return (
    <Modal
      title="Ajukan stok awal / koreksi"
      subtitle="Usulan memerlukan persetujuan sebelum saldo diposting."
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((db, s) => createAdjustment(db, s, f), "Usulan penyesuaian diajukan");
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Ajukan persetujuan
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <LocationField
          db={db}
          session={session}
          value={f.locationId}
          onChange={(locationId) =>
            setF({ ...f, locationId, itemId: itemsAt(db, session.orgId, locationId)[0]?.id ?? "", lotId: "" })
          }
        />
        <ItemPicker
          items={itemsAt(db, session.orgId, f.locationId)}
          value={f.itemId}
          onChange={(i) => setF({ ...f, itemId: i.id, lotId: "" })}
        />
        <Field label="Jenis">
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Adjustment["type"] })}>
            <option>Stok awal</option>
            <option>Koreksi</option>
          </select>
        </Field>
        <Field label={"Jumlah (" + (item?.unit ?? "") + ")"} hint="Koreksi negatif untuk pengurangan.">
          <NumberInput min={undefined} value={f.qty} onChange={(n) => setF({ ...f, qty: n ?? 0 })} />
        </Field>
        <Field label="Kondisi">
          <select
            value={f.condition}
            onChange={(e) => setF({ ...f, condition: e.target.value as Condition })}
          >
            {CONDITIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        {f.qty < 0 ? (
          <Field label="Lot yang dikurangi">
            <select value={f.lotId} onChange={(e) => setF({ ...f, lotId: e.target.value })}>
              <option value="">Otomatis</option>
              {stockBuckets(db, f.itemId, f.locationId)
                .filter((b) => b.lotId && b.effective === f.condition)
                .map((b) => (
                  <option key={b.lotId} value={b.lotId}>
                    {b.code}
                  </option>
                ))}
            </select>
          </Field>
        ) : (
          item?.tracking !== "Kuantitas" && (
            <>
              <Field label="Nomor lot">
                <input value={f.lotCode} onChange={(e) => setF({ ...f, lotCode: e.target.value })} />
              </Field>
              <Field label="Kedaluwarsa">
                <input
                  type="date"
                  value={f.expiry}
                  onChange={(e) => setF({ ...f, expiry: e.target.value })}
                />
              </Field>
            </>
          )
        )}
        <Field label="Referensi dokumen">
          <input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
        </Field>
        <Field label="Alasan" required className="span-full">
          <textarea rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        </Field>
      </div>
      {error && (
        <AlertBox title="Periksa usulan" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function ClockSettings() {
  const { db, run, confirm } = useApp();
  const [day, setDay] = useState(isoDay(db.now));
  return (
    <div className="settings-option">
      <div>
        <strong>Tanggal simulasi</strong>
        <p>Majukan tanggal untuk melihat jadwal bulanan dan evaluasi kedaluwarsa.</p>
      </div>
      <div className="inline-form">
        <input
          aria-label="Tanggal simulasi"
          type="date"
          min={isoDay(db.now)}
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
        <Button
          onClick={() =>
            confirm({
              title: "Majukan tanggal simulasi?",
              description: "Jadwal dan stok kedaluwarsa akan dievaluasi ulang.",
              tone: "warning",
              label: "Ubah tanggal",
              run: () => run((d, s) => changeClock(d, s, day)).ok,
            })
          }
        >
          Terapkan
        </Button>
      </div>
    </div>
  );
}
