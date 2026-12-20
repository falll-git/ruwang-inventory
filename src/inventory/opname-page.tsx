"use client";
import { useState } from "react";
import { Plus, CalendarDays, LockKeyhole, CheckCircle2, ArrowRight, RotateCcw } from "lucide-react";
import { useApp } from "./store";
import {
  type Opname,
  type OpnameLine,
  type Condition,
  CONDITIONS,
  WAREHOUSE_ROLES,
  VALIDATORS,
  APPROVERS,
  inScope,
  locName,
  itemName,
  itemUnit,
  dateLabel,
  dateTime,
  quantity,
  round,
  scopedLocations,
  isoDay,
  ACTIVE_OPNAME,
  memberName,
  tzOf,
  zoneLabel,
} from "./domain";
import {
  createOpname,
  startOpname,
  saveCounts,
  verifyOpname,
  opnameAction,
  type CountInput,
} from "./opname-model";
import {
  Button,
  Badge,
  Panel,
  PageHeading,
  ListTable,
  TextLink,
  Field,
  Modal,
  NumberInput,
  DetailPair,
  AlertBox,
  Empty,
} from "./ui";
import { LocationField, DocumentHeading, DocumentHistory, PrintButton, itemsAt, uiId } from "./form-parts";
export function OpnamePage() {
  const { db, session, target, navigate } = useApp();
  const can = ["owner", "head", "admin"].includes(session.role);
  const rows = db.opname
    .filter((o) => inScope(db, session, o))
    .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
  const selected = rows.find((o) => o.id === target);
  if (selected) return <OpnameDetail key={selected.id} opname={selected} />;
  return (
    <>
      <PageHeading
        title="Stock opname"
        subtitle="Hitung fisik akhir bulan, verifikasi selisih, dan persetujuan jurnal."
        actions={
          can ? (
            <Button icon={Plus} variant="primary" onClick={() => navigate("opname", "new")}>
              Jadwal tambahan
            </Button>
          ) : undefined
        }
      />
      <Panel title="Kalender sesi">
        <div className="schedule-grid">
          {rows
            .filter((o) => !["Selesai", "Dibatalkan"].includes(o.status))
            .map((o) => (
              <button className="schedule-card" key={o.id} onClick={() => navigate("opname", o.id)}>
                <div className="date-tile">
                  <CalendarDays size={19} />
                  <b>{o.scheduledDate.slice(8)}</b>
                  <span>{dateLabel(o.scheduledDate).split(" ")[1]}</span>
                </div>
                <div>
                  <strong>{locName(db, o.locationId)}</strong>
                  <span>
                    {dateLabel(o.scheduledDate)} · {o.scheduledTime} {zoneLabel(tzOf(db, o.locationId))}
                  </span>
                  <Badge status={o.status} />
                </div>
                <ArrowRight size={17} />
              </button>
            ))}
        </div>
      </Panel>
      <Panel title="Seluruh sesi">
        <ListTable
          keyName={session.orgId + "-opname"}
          rows={rows}
          rowKey={(o) => o.id}
          searchText={(o) => o.number + " " + locName(db, o.locationId) + " " + o.period}
          statusOf={(o) => o.status}
          statuses={[
            "Dijadwalkan",
            "Berlangsung",
            "Menunggu verifikasi",
            "Menunggu persetujuan",
            "Revisi",
            "Selesai",
            "Dibatalkan",
          ]}
          columns={[
            {
              key: "number",
              label: "Nomor sesi",
              render: (o) => <TextLink onClick={() => navigate("opname", o.id)}>{o.number}</TextLink>,
            },
            { key: "loc", label: "Lokasi", render: (o) => locName(db, o.locationId) },
            {
              key: "date",
              label: "Jadwal",
              sort: (o) => o.scheduledDate,
              render: (o) => dateLabel(o.scheduledDate) + " · " + o.scheduledTime,
            },
            {
              key: "count",
              label: "Progres",
              render: (o) =>
                o.lines.length
                  ? o.lines.filter((l) => l.count !== null).length + " / " + o.lines.length
                  : "—",
            },
            { key: "status", label: "Status", render: (o) => <Badge status={o.status} /> },
          ]}
        />
      </Panel>
      {target === "new" && can && <ScheduleForm onClose={() => navigate("opname")} />}
    </>
  );
}
function ScheduleForm({ onClose }: { onClose: () => void }) {
  const { db, session, run, navigate } = useApp();
  const [loc, setLoc] = useState(session.locationId || scopedLocations(db, session)[0]?.id || "");
  const [day, setDay] = useState(isoDay(db.now));
  const [time, setTime] = useState("21:00");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal
      title="Jadwal stock opname tambahan"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((d, s) => createOpname(d, s, loc, day, time, notes));
              if (r.ok) {
                onClose();
                navigate("opname", r.value.id);
              } else setError(r.error);
            }}
          >
            Buat jadwal
          </Button>
        </>
      }
    >
      <LocationField db={db} session={session} value={loc} onChange={setLoc} />
      <div className="form-grid">
        <Field label="Tanggal">
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Field label="Jam">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <Field label="Alasan / catatan" required>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error && (
        <AlertBox title="Periksa jadwal" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function OpnameDetail({ opname: d }: { opname: Opname }) {
  const { db, session, navigate, run, confirm } = useApp();
  const counting = ["Berlangsung", "Revisi"].includes(d.status);
  const canCount = WAREHOUSE_ROLES.includes(session.role);
  const blind = counting || session.role === "warehouse";
  const [counts, setCounts] = useState<Record<string, CountInput>>(() =>
    Object.fromEntries(
      d.lines.map((l) => [
        l.id,
        { id: l.id, count: l.count, reason: l.reason, lotCode: l.lotCode, expiry: l.expiry },
      ]),
    ),
  );
  const [reasons, setReasons] = useState<Record<string, string>>(() =>
    Object.fromEntries(d.lines.map((l) => [l.id, l.reason])),
  );
  const [extras, setExtras] = useState<OpnameLine[]>([]);
  const [error, setError] = useState("");
  const effectiveCounts = d.lines.map(
    (l) =>
      counts[l.id] ?? { id: l.id, count: l.count, reason: l.reason, lotCode: l.lotCode, expiry: l.expiry },
  );
  const progress = effectiveCounts.filter((l) => l.count !== null).length;
  const pct = d.lines.length ? Math.round((progress / d.lines.length) * 100) : 0;
  const change = (l: OpnameLine, patch: Partial<CountInput>) =>
    setCounts((v) => ({
      ...v,
      [l.id]: {
        ...(v[l.id] ?? { id: l.id, count: l.count, reason: l.reason, lotCode: l.lotCode, expiry: l.expiry }),
        ...patch,
      },
    }));
  const save = (submit: boolean) => {
    const r = run(
      (db, s) => saveCounts(db, s, d.id, effectiveCounts, submit, extras),
      submit ? "Penghitungan diserahkan" : "Hasil hitung disimpan",
    );
    if (r.ok) {
      setExtras([]);
      setError("");
    } else setError(r.error);
    return r.ok;
  };
  const verify = () => {
    const r = run((db, s) => verifyOpname(db, s, d.id, reasons), "Hasil diverifikasi dan diajukan");
    if (!r.ok) setError(r.error);
  };
  const act = (action: Parameters<typeof opnameAction>[3], reason = "") =>
    run(
      (db, s) => opnameAction(db, s, d.id, action, reason),
      action === "approve" ? "Stock opname selesai dan saldo disesuaikan" : "Status sesi diperbarui",
    ).ok;
  return (
    <>
      <DocumentHeading
        title="Stock opname"
        number={d.number}
        status={d.status}
        subtitle={locName(db, d.locationId)}
        back={() => navigate("opname")}
        actions={
          <>
            {d.status === "Selesai" && (
              <PrintButton
                filename={d.number}
                headers={[
                  "Dokumen",
                  "Lokasi",
                  "Periode",
                  "Barang",
                  "Lot",
                  "Saldo sistem",
                  "Fisik",
                  "Selisih",
                  "Satuan",
                  "Alasan",
                  "Penyetuju",
                ]}
                rows={d.lines.map((l) => [
                  d.number,
                  locName(db, d.locationId),
                  d.period,
                  itemName(db, l.itemId),
                  l.lotCode ?? "",
                  l.snapshot,
                  l.count ?? "",
                  l.count === null ? "" : round(l.count - l.snapshot),
                  itemUnit(db, l.itemId),
                  l.reason,
                  d.approvedBy ? memberName(db, d.approvedBy) : "",
                ])}
              />
            )}
            {d.status === "Dijadwalkan" && VALIDATORS.includes(session.role) && (
              <Button
                variant="primary"
                icon={LockKeyhole}
                onClick={() =>
                  confirm({
                    title: "Mulai stock opname?",
                    description:
                      "Snapshot saldo dibuat. Lokasi " +
                      locName(db, d.locationId) +
                      " dikunci untuk posting mutasi sampai sesi diselesaikan atau dibatalkan.",
                    tone: "warning",
                    label: "Mulai & kunci lokasi",
                    run: () => run((db, s) => startOpname(db, s, d.id), "Stock opname dimulai").ok,
                  })
                }
              >
                Mulai stock opname
              </Button>
            )}
            {counting && canCount && (
              <>
                <Button onClick={() => save(false)}>Simpan hasil hitung</Button>
                <Button variant="primary" onClick={() => save(true)}>
                  Serahkan verifikasi
                </Button>
              </>
            )}
            {d.status === "Menunggu verifikasi" && VALIDATORS.includes(session.role) && (
              <Button variant="primary" onClick={verify}>
                Verifikasi hasil
              </Button>
            )}
            {d.status === "Menunggu persetujuan" && APPROVERS.includes(session.role) && (
              <Button
                variant="primary"
                icon={CheckCircle2}
                onClick={() =>
                  confirm({
                    title: "Setujui stock opname?",
                    description:
                      "Selisih fisik terhadap snapshot akan diposting ke jurnal stok dan lokasi dibuka kembali.",
                    tone: "warning",
                    label: "Setujui & posting",
                    run: () => act("approve"),
                  })
                }
              >
                Setujui & posting
              </Button>
            )}
            {["Menunggu verifikasi", "Menunggu persetujuan"].includes(d.status) &&
              ["owner", "admin", "head"].includes(session.role) && (
                <Button
                  icon={RotateCcw}
                  onClick={() =>
                    confirm({
                      title: "Minta hitung ulang?",
                      description:
                        "Hasil dikembalikan untuk diperiksa. Snapshot dan kunci lokasi dipertahankan.",
                      tone: "warning",
                      reason: true,
                      label: "Minta hitung ulang",
                      run: (reason) => act("recount", reason),
                    })
                  }
                >
                  Hitung ulang
                </Button>
              )}
            {APPROVERS.includes(session.role) && ["Dijadwalkan", ...ACTIVE_OPNAME].includes(d.status) && (
              <Button
                variant="danger"
                onClick={() =>
                  confirm({
                    title: "Batalkan sesi stock opname?",
                    description:
                      "Aktivitas sesi disimpan pada riwayat. Jika lokasi terkunci, posting stok dibuka kembali.",
                    tone: "danger",
                    reason: true,
                    label: "Batalkan sesi",
                    run: (reason) => act("cancel", reason),
                  })
                }
              >
                Batalkan sesi
              </Button>
            )}
          </>
        }
      />
      {ACTIVE_OPNAME.includes(d.status) && (
        <AlertBox tone="warning" title="Lokasi terkunci untuk finalisasi">
          <span>
            Snapshot {d.cutoff ? dateTime(d.cutoff) : "—"}. Dokumen lain dapat disiapkan selama sesi.
          </span>
        </AlertBox>
      )}
      <div className="two-grid">
        <Panel title="Jadwal & progres">
          <div className="detail-grid">
            <DetailPair label="Jadwal">
              {dateLabel(d.scheduledDate) + " · " + d.scheduledTime + " " + zoneLabel(tzOf(db, d.locationId))}
            </DetailPair>
            <DetailPair label="Periode">{d.period}</DetailPair>
            <DetailPair label="Petugas hitung">{d.countedBy ? memberName(db, d.countedBy) : "—"}</DetailPair>
            <DetailPair label="Penyetuju">{d.approvedBy ? memberName(db, d.approvedBy) : "—"}</DetailPair>
          </div>
          {d.lines.length > 0 && (
            <div className="progress-block">
              <div>
                <strong>
                  {progress} / {d.lines.length} baris dihitung
                </strong>
                <span>{pct}%</span>
              </div>
              <div className="progress-track">
                <div style={{ width: pct + "%" }} />
              </div>
            </div>
          )}
        </Panel>
        <DocumentHistory db={db} doc={d} />
      </div>
      {d.status === "Dijadwalkan" ? (
        <Panel title="Daftar hitung">
          <Empty
            title="Snapshot belum dibuat"
            text="Mulai sesi untuk menghasilkan daftar barang per lokasi, termasuk barang dengan saldo nol."
          />
        </Panel>
      ) : (
        <Panel
          title={blind ? "Penghitungan fisik" : "Verifikasi saldo & selisih"}
          subtitle={
            blind
              ? "Masukkan hasil fisik untuk setiap baris. Saldo acuan disembunyikan selama penghitungan."
              : "Tinjau saldo snapshot, hasil fisik, dan alasan selisih."
          }
        >
          {error && (
            <AlertBox tone="danger" title="Periksa hasil hitung">
              {error}
            </AlertBox>
          )}
          <div className="table-scroll count-table">
            <table role="table">
              <thead role="rowgroup">
                <tr>
                  <th>Barang / lot</th>
                  <th>Kondisi</th>
                  {!blind && <th>Saldo sistem</th>}
                  <th>Fisik</th>
                  {!blind && <th>Selisih</th>}
                  <th>Catatan</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {d.lines.map((l) => {
                  const v = counts[l.id] ?? {
                    count: l.count,
                    reason: l.reason,
                    lotCode: l.lotCode,
                    expiry: l.expiry,
                  };
                  const item = db.items.find((i) => i.id === l.itemId)!;
                  const difference = l.count === null ? null : round(l.count - l.snapshot);
                  return (
                    <tr key={l.id} role="row">
                      <td role="cell" data-label="Barang">
                        <strong>{item.name}</strong>
                        <div className="muted small">
                          {l.lotCode || db.lots.find((x) => x.id === l.lotId)?.code || "Tanpa lot"}
                        </div>
                        {counting &&
                          canCount &&
                          !l.lotId &&
                          item.tracking !== "Kuantitas" &&
                          (v.count ?? 0) > 0 && (
                            <div className="inline-fields">
                              <input
                                aria-label={"Lot " + item.name}
                                placeholder="Lot"
                                value={v.lotCode ?? ""}
                                onChange={(e) => change(l, { lotCode: e.target.value })}
                              />
                              <input
                                aria-label={"Kedaluwarsa " + item.name}
                                type="date"
                                value={v.expiry ?? ""}
                                onChange={(e) => change(l, { expiry: e.target.value })}
                              />
                            </div>
                          )}
                      </td>
                      <td role="cell" data-label="Kondisi">
                        <Badge
                          status={
                            l.condition === "Layak" &&
                            l.expiry &&
                            l.expiry <= isoDay(d.cutoff ?? db.now, tzOf(db, d.locationId))
                              ? "Kedaluwarsa"
                              : l.condition
                          }
                        />
                      </td>
                      {!blind && (
                        <td role="cell" data-label="Saldo sistem">
                          {quantity(l.snapshot, item.unit)}
                        </td>
                      )}
                      <td role="cell" data-label="Fisik">
                        {counting && canCount ? (
                          <NumberInput
                            aria-label={"Fisik " + item.name + (l.lotCode ? " " + l.lotCode : "")}
                            className="count-input"
                            value={v.count}
                            onChange={(count) => change(l, { count })}
                            placeholder="Isi angka"
                          />
                        ) : l.count === null ? (
                          "—"
                        ) : (
                          quantity(l.count, item.unit)
                        )}
                      </td>
                      {!blind && (
                        <td role="cell" data-label="Selisih">
                          <strong
                            className={
                              difference === 0 ? "text-success" : difference !== null ? "text-danger" : ""
                            }
                          >
                            {difference === null
                              ? "—"
                              : (difference > 0 ? "+" : "") + quantity(difference, item.unit)}
                          </strong>
                        </td>
                      )}
                      <td role="cell" data-label="Catatan">
                        {counting && canCount ? (
                          <input
                            aria-label={"Catatan " + item.name}
                            value={v.reason}
                            onChange={(e) => change(l, { reason: e.target.value })}
                            placeholder="Opsional"
                          />
                        ) : d.status === "Menunggu verifikasi" && VALIDATORS.includes(session.role) ? (
                          <input
                            aria-label={"Alasan selisih " + item.name}
                            value={reasons[l.id] ?? l.reason}
                            onChange={(e) => setReasons({ ...reasons, [l.id]: e.target.value })}
                            placeholder={difference ? "Wajib diisi" : "—"}
                          />
                        ) : (
                          l.reason || "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {counting && canCount && (
            <div className="extra-counts">
              {extras.map((l, i) => (
                <div className="form-grid cols-3 line-card" key={l.id}>
                  <Field label="Barang tambahan">
                    <select
                      value={l.itemId}
                      onChange={(e) =>
                        setExtras(extras.map((x, j) => (j === i ? { ...x, itemId: e.target.value } : x)))
                      }
                    >
                      {itemsAt(db, session.orgId, d.locationId).map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Jumlah fisik">
                    <NumberInput
                      value={l.count}
                      onChange={(count) => setExtras(extras.map((x, j) => (j === i ? { ...x, count } : x)))}
                    />
                  </Field>
                  <Field label="Lot">
                    <input
                      value={l.lotCode ?? ""}
                      onChange={(e) =>
                        setExtras(extras.map((x, j) => (j === i ? { ...x, lotCode: e.target.value } : x)))
                      }
                    />
                  </Field>
                  <Field label="Kedaluwarsa">
                    <input
                      type="date"
                      value={l.expiry ?? ""}
                      onChange={(e) =>
                        setExtras(extras.map((x, j) => (j === i ? { ...x, expiry: e.target.value } : x)))
                      }
                    />
                  </Field>
                  <Field label="Kondisi">
                    <select
                      value={l.condition}
                      onChange={(e) =>
                        setExtras(
                          extras.map((x, j) =>
                            j === i ? { ...x, condition: e.target.value as Condition } : x,
                          ),
                        )
                      }
                    >
                      {CONDITIONS.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Alasan temuan">
                    <input
                      value={l.reason}
                      onChange={(e) =>
                        setExtras(extras.map((x, j) => (j === i ? { ...x, reason: e.target.value } : x)))
                      }
                    />
                  </Field>
                </div>
              ))}
              <Button
                icon={Plus}
                onClick={() =>
                  setExtras([
                    ...extras,
                    {
                      id: uiId(),
                      itemId: itemsAt(db, session.orgId, d.locationId)[0]?.id ?? "",
                      lotId: "",
                      condition: "Layak",
                      snapshot: 0,
                      count: null,
                      reason: "",
                      extra: true,
                    },
                  ])
                }
              >
                Tambah barang / lot temuan
              </Button>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}
