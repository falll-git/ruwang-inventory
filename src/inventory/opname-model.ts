import {
  type DB,
  type Session,
  type Opname,
  type OpnameLine,
  type Condition,
  ACTIVE_OPNAME,
  WAREHOUSE_ROLES,
  APPROVERS,
  VALIDATORS,
  round,
  stockBuckets,
  lockedBy,
} from "./domain";
import {
  check,
  permit,
  location,
  getItem,
  validateBase,
  required,
  dateValid,
  document,
  trace,
  audit,
  notify,
  id,
  getLot,
  post,
} from "./core";
function own(db: DB, s: Session, opnameId: string) {
  const d = db.opname.find((o) => o.id === opnameId && o.orgId === s.orgId);
  check(d, "Sesi stock opname tidak ditemukan.");
  location(db, s, d.locationId);
  return d;
}
export function createOpname(db: DB, s: Session, locId: string, day: string, time: string, notes: string) {
  permit(db, s, ["owner", "admin", "head"]);
  location(db, s, locId);
  dateValid(day, "Tanggal opname");
  check(/^([01]\d|2[0-3]):[0-5]\d$/.test(time), "Jam tidak valid.");
  required(notes, "Alasan jadwal tambahan wajib diisi.");
  const d: Opname = {
    ...document(db, s, "SO", locId, notes),
    scheduledDate: day,
    scheduledTime: time,
    period: day.slice(0, 7),
    status: "Dijadwalkan",
    lines: [],
  };
  db.opname.unshift(d);
  return d;
}
export function startOpname(db: DB, s: Session, opnameId: string) {
  permit(db, s, VALIDATORS);
  const d = own(db, s, opnameId);
  check(d.status === "Dijadwalkan", "Sesi bukan jadwal yang dapat dimulai.");
  check(!lockedBy(db, d.locationId), "Sudah ada sesi stock opname aktif di lokasi ini.");
  d.lines = db.assignments
    .filter((a) => a.locationId === d.locationId)
    .flatMap((a) => {
      const item = db.items.find((i) => i.id === a.itemId && i.active);
      if (!item) return [];
      const buckets = stockBuckets(db, item.id, d.locationId);
      if (!buckets.length)
        return [
          {
            id: id(db, "sol"),
            itemId: item.id,
            lotId: "",
            condition: "Layak" as Condition,
            snapshot: 0,
            count: null,
            reason: "",
          },
        ];
      return buckets.map((b) => ({
        id: id(db, "sol"),
        itemId: item.id,
        lotId: b.lotId,
        condition: b.condition,
        snapshot: b.qty,
        count: null,
        reason: "",
        lotCode: b.code,
        expiry: b.expiry,
      }));
    });
  check(d.lines.length, "Belum ada barang yang ditugaskan ke lokasi.");
  d.cutoff = db.now;
  d.status = "Berlangsung";
  trace(db, s, d, "Snapshot dibuat · lokasi dikunci");
  audit(db, s, "Lokasi dikunci untuk stock opname", d.id);
}
export type CountInput = {
  id: string;
  count: number | null;
  reason: string;
  lotCode?: string;
  expiry?: string;
};
export function saveCounts(
  db: DB,
  s: Session,
  opnameId: string,
  counts: CountInput[],
  submit: boolean,
  extras: OpnameLine[] = [],
) {
  permit(db, s, WAREHOUSE_ROLES);
  const d = own(db, s, opnameId);
  check(["Berlangsung", "Revisi"].includes(d.status), "Sesi tidak menerima penghitungan.");
  for (const c of counts) {
    const line = d.lines.find((l) => l.id === c.id);
    check(line, "Baris hitung tidak ditemukan.");
    const item = getItem(db, d.orgId, line.itemId, d.locationId);
    if (c.count !== null) validateBase(item, c.count, true);
    if (!line.lotId && item.tracking !== "Kuantitas" && (c.count ?? 0) > 0) {
      required(c.lotCode ?? "", "Nomor lot barang temuan wajib diisi.");
      if (item.tracking === "Lot & kedaluwarsa") dateValid(c.expiry ?? "", "Tanggal kedaluwarsa");
      line.lotCode = c.lotCode;
      line.expiry = c.expiry;
    }
    line.count = c.count;
    line.reason = c.reason;
  }
  for (const extra of extras) {
    const item = getItem(db, d.orgId, extra.itemId, d.locationId);
    check(extra.count !== null && extra.count > 0, "Jumlah barang tambahan harus positif.");
    validateBase(item, extra.count);
    check(
      !d.lines.some(
        (l) =>
          l.itemId === extra.itemId &&
          l.condition === extra.condition &&
          (item.tracking === "Kuantitas" || l.lotCode === extra.lotCode),
      ),
      "Barang/lot sudah ada di daftar hitung.",
    );
    required(extra.reason, "Alasan barang temuan wajib diisi.");
    if (item.tracking !== "Kuantitas") {
      required(extra.lotCode ?? "", "Nomor lot wajib diisi.");
      if (item.tracking === "Lot & kedaluwarsa") dateValid(extra.expiry ?? "", "Tanggal kedaluwarsa");
    }
    d.lines.push({ ...extra, id: id(db, "sol"), snapshot: 0, lotId: "", extra: true });
  }
  d.countedBy = s.userId;
  if (submit) {
    check(
      d.lines.every((l) => l.count !== null),
      "Seluruh barang wajib dihitung, termasuk memasukkan angka 0.",
    );
    d.status = "Menunggu verifikasi";
    trace(db, s, d, "Penghitungan diserahkan");
    notify(
      db,
      d.orgId,
      "Stock opname perlu verifikasi",
      d.number,
      "info",
      "opname",
      d.id,
      d.locationId,
      VALIDATORS,
    );
  } else trace(db, s, d, "Hasil hitung disimpan");
}
export function verifyOpname(db: DB, s: Session, opnameId: string, reasons: Record<string, string>) {
  permit(db, s, VALIDATORS);
  const d = own(db, s, opnameId);
  check(d.status === "Menunggu verifikasi", "Sesi belum menunggu verifikasi.");
  for (const l of d.lines) {
    check(l.count !== null, "Penghitungan belum lengkap.");
    l.reason = reasons[l.id] ?? l.reason;
    if (round(l.count - l.snapshot) !== 0)
      required(l.reason, "Alasan atau hasil investigasi wajib diisi untuk seluruh selisih.");
  }
  d.status = "Menunggu persetujuan";
  d.verifiedBy = s.userId;
  trace(db, s, d, "Diverifikasi admin");
  notify(
    db,
    d.orgId,
    "Stock opname menunggu persetujuan",
    d.number,
    "warning",
    "opname",
    d.id,
    d.locationId,
    APPROVERS,
  );
}
export function opnameAction(
  db: DB,
  s: Session,
  opnameId: string,
  action: "recount" | "cancel" | "approve",
  reason = "",
) {
  const d = own(db, s, opnameId);
  if (action === "recount") {
    permit(db, s, ["owner", "admin", "head"]);
    check(
      ["Menunggu verifikasi", "Menunggu persetujuan"].includes(d.status),
      "Sesi tidak dapat dihitung ulang.",
    );
    required(reason, "Alasan hitung ulang wajib diisi.");
    d.status = "Revisi";
    trace(db, s, d, "Hitung ulang diminta", reason);
    return;
  }
  permit(db, s, APPROVERS);
  if (action === "cancel") {
    check(ACTIVE_OPNAME.includes(d.status) || d.status === "Dijadwalkan", "Sesi tidak dapat dibatalkan.");
    required(reason, "Alasan pembatalan wajib diisi.");
    d.status = "Dibatalkan";
    trace(db, s, d, "Sesi dibatalkan · lokasi dibuka", reason);
    audit(db, s, "Stock opname dibatalkan", d.id, reason);
    return;
  }
  check(d.status === "Menunggu persetujuan" && d.verifiedBy, "Stock opname belum diverifikasi.");
  for (const l of d.lines) {
    check(l.count !== null, "Hasil hitung belum lengkap.");
    const item = getItem(db, d.orgId, l.itemId, d.locationId);
    const delta = round(l.count - l.snapshot);
    if (!delta) continue;
    required(l.reason, "Selisih wajib memiliki alasan.");
    const lotId =
      l.lotId || (delta > 0 ? getLot(db, item, d.locationId, l.lotCode ?? "", l.expiry ?? "") : "");
    post(db, s, {
      item,
      locationId: d.locationId,
      lotId,
      condition: l.condition,
      qty: delta,
      kind: "Stock opname",
      doc: d,
      reason: l.reason,
    });
    l.lotId = lotId;
  }
  d.approvedBy = s.userId;
  d.status = "Selesai";
  trace(db, s, d, "Disetujui · selisih diposting · lokasi dibuka");
  notify(
    db,
    d.orgId,
    "Stock opname selesai",
    d.number + " · saldo disesuaikan",
    "success",
    "opname",
    d.id,
    d.locationId,
    ["owner", "head", "admin", "finance"],
  );
  audit(db, s, "Stock opname disetujui", d.id);
}
