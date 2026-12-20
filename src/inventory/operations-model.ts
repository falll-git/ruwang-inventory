import {
  type DB,
  type Session,
  type Receipt,
  type Issue,
  WAREHOUSE_ROLES,
  VALIDATORS,
  FINAL_RECEIPT,
  APPROVERS,
  baseQty,
  round,
  receiptRejected,
  shipmentRemaining,
  orderLineStats,
  stockBuckets,
  quantity,
  isoDay,
  tzOf,
  hasLocation,
  issueVisible,
} from "./domain";
import {
  check,
  permit,
  location,
  unlocked,
  getItem,
  validateBase,
  validateUnit,
  positive,
  nonnegative,
  required,
  dateValid,
  document,
  trace,
  audit,
  notify,
  id,
  getLot,
  post,
  consume,
} from "./core";
import { refreshOrder } from "./procurement-model";

export type ReceiptInput = Pick<
  Receipt,
  | "locationId"
  | "supplierId"
  | "poId"
  | "shipmentId"
  | "deliveryRef"
  | "externalRef"
  | "notes"
  | "attachments"
  | "lines"
>;
function ownReceipt(db: DB, s: Session, receiptId: string) {
  const d = db.receipts.find((d) => d.id === receiptId && d.orgId === s.orgId);
  check(d, "Penerimaan tidak ditemukan.");
  location(db, s, d.locationId);
  return d;
}
function validateReceipt(db: DB, s: Session, input: ReceiptInput) {
  location(db, s, input.locationId);
  check(input.lines.length > 0, "Tambahkan minimal satu barang.");
  required(input.deliveryRef, "Nomor surat jalan wajib diisi.");
  const supplier = db.organizations.find((o) => o.id === input.supplierId && o.kind === "supplier");
  check(supplier, "Pilih supplier yang valid.");
  const po = input.poId
    ? db.orders.find(
        (p) =>
          p.id === input.poId &&
          p.orgId === s.orgId &&
          p.locationId === input.locationId &&
          p.supplierId === input.supplierId,
      )
    : undefined;
  const shipment = input.shipmentId
    ? db.shipments.find((sh) => sh.id === input.shipmentId && sh.poId === po?.id)
    : undefined;
  if (input.poId || input.shipmentId)
    check(
      po && shipment && shipment.deliveryRef.toLowerCase() === input.deliveryRef.trim().toLowerCase(),
      "Penerimaan PO wajib merujuk surat jalan yang sesuai.",
    );
  else {
    check(
      db.relations.some(
        (r) => r.storeId === s.orgId && r.supplierId === input.supplierId && r.status === "Aktif",
      ),
      "Supplier manual belum terhubung.",
    );
    required(input.externalRef, "Referensi pesanan eksternal wajib dicatat.");
    required(input.notes, "Alasan penerimaan manual wajib diisi.");
  }
  const seen = new Set<string>();
  const shipmentInspection = new Map<string, number>();
  const acceptedByOrderLine = new Map<string, number>();
  for (const l of input.lines) {
    const item = getItem(db, s.orgId, l.itemId, input.locationId);
    const lot = l.lotCode.trim().toLowerCase();
    const key =
      (l.extra ? "extra:" : "") +
      (l.shipmentLineId || l.itemId) +
      "|" +
      (item.tracking === "Kuantitas" ? "" : lot);
    check(!seen.has(key), "Gabungkan pemeriksaan barang dengan lot yang sama.");
    seen.add(key);
    if (l.extra) {
      check(
        po && shipment && !l.shipmentLineId && !l.poLineId && l.expected === 0 && l.accepted === 0,
        "Barang di luar surat jalan harus diisolasi untuk retur. Stok hanya dapat diterima melalui PO yang sesuai.",
      );
      validateUnit(item, l.unit, l.factor);
      positive(l.delivered);
      validateBase(item, round(l.delivered * l.factor));
      required(l.reason, "Catat alasan dan penanganan barang tambahan.");
      continue;
    }
    positive(l.expected);
    nonnegative(l.delivered);
    nonnegative(l.accepted);
    check(
      l.accepted <= l.delivered && l.accepted <= l.expected,
      "Jumlah layak tidak boleh melebihi jumlah dikirim atau pesanan.",
    );
    validateBase(item, round(l.expected * l.factor));
    validateBase(item, round(l.delivered * l.factor), true);
    validateBase(item, round(l.accepted * l.factor), true);
    if (po && shipment) {
      const sl = shipment.lines.find(
        (sl) => sl.id === l.shipmentLineId && sl.poLineId === l.poLineId && sl.itemId === l.itemId,
      );
      const pl = po.lines.find((pl) => pl.id === l.poLineId);
      check(sl && pl, "Barang tidak termasuk pengiriman ini.");
      check(
        (l.unit === sl.unit && l.factor === sl.factor) || (l.unit === item.unit && l.factor === 1),
        "Satuan penerimaan tidak sesuai pengiriman.",
      );
      const inspected = round((shipmentInspection.get(sl.id) ?? 0) + round(l.expected * l.factor));
      const accepted = round((acceptedByOrderLine.get(pl.id) ?? 0) + round(l.accepted * l.factor));
      check(
        inspected <= shipmentRemaining(db, shipment, sl),
        "Jumlah pemeriksaan seluruh lot melebihi sisa surat jalan.",
      );
      check(
        accepted <= orderLineStats(db, po, pl).remaining,
        "Jumlah layak seluruh lot melebihi sisa kewajiban PO.",
      );
      shipmentInspection.set(sl.id, inspected);
      acceptedByOrderLine.set(pl.id, accepted);
    } else validateUnit(item, l.unit, l.factor);
    if (l.delivered !== l.expected || l.accepted !== l.delivered)
      required(l.reason, "Alasan selisih/penolakan wajib diisi untuk " + item.name + ".");
    if (l.accepted > 0 && item.tracking !== "Kuantitas") {
      required(l.lotCode, "Nomor lot wajib untuk " + item.name + ".");
      if (item.tracking === "Lot & kedaluwarsa") {
        dateValid(l.expiry, "Tanggal kedaluwarsa");
        check(
          l.expiry > isoDay(db.now, tzOf(db, input.locationId)),
          "Lot sudah kedaluwarsa dan tidak dapat diterima sebagai layak.",
        );
      }
    }
  }
}
export function saveReceipt(db: DB, s: Session, input: ReceiptInput, submit: boolean, receiptId?: string) {
  permit(db, s, input.poId ? WAREHOUSE_ROLES : VALIDATORS);
  if (submit) validateReceipt(db, s, input);
  else location(db, s, input.locationId);
  const status = submit ? ("Menunggu validasi" as const) : ("Draft" as const);
  const lines = input.lines.map((l) => ({ ...l, id: l.id || id(db, "inl"), qty: l.expected }));
  let d: Receipt;
  if (receiptId) {
    d = ownReceipt(db, s, receiptId);
    permit(db, s, d.poId ? WAREHOUSE_ROLES : VALIDATORS);
    check(["Draft", "Revisi"].includes(d.status), "Penerimaan sudah diproses.");
    Object.assign(d, input, { lines, status });
    trace(db, s, d, submit ? "Diserahkan untuk validasi" : "Draft diperbarui");
  } else {
    d = {
      ...document(db, s, "IN", input.locationId, input.notes, input.attachments),
      ...input,
      lines,
      status,
    };
    db.receipts.unshift(d);
    if (submit) trace(db, s, d, "Diserahkan untuk validasi");
  }
  if (submit)
    notify(
      db,
      s.orgId,
      "Penerimaan menunggu validasi",
      d.number + " · " + input.deliveryRef,
      "info",
      "receipts",
      d.id,
      d.locationId,
      VALIDATORS,
    );
  audit(db, s, "Penerimaan " + status, d.id);
  return d;
}
export function receiptAction(
  db: DB,
  s: Session,
  receiptId: string,
  action: "submit" | "finalize" | "revise" | "cancel",
  reason = "",
) {
  const d = ownReceipt(db, s, receiptId);
  if (action === "submit") {
    permit(db, s, d.poId ? WAREHOUSE_ROLES : VALIDATORS);
    check(["Draft", "Revisi"].includes(d.status), "Bukan draft penerimaan.");
    validateReceipt(db, s, d);
    d.status = "Menunggu validasi";
    trace(db, s, d, "Diajukan");
    notify(
      db,
      s.orgId,
      "Penerimaan menunggu validasi",
      d.number,
      "info",
      "receipts",
      d.id,
      d.locationId,
      VALIDATORS,
    );
    return;
  }
  if (action === "cancel") {
    permit(db, s, d.poId ? WAREHOUSE_ROLES : VALIDATORS);
    check(["Draft", "Revisi"].includes(d.status), "Hanya draft/revisi yang dapat dibatalkan.");
    required(reason, "Alasan pembatalan wajib diisi.");
    d.status = "Dibatalkan";
    trace(db, s, d, "Dibatalkan", reason);
    return;
  }
  permit(db, s, VALIDATORS);
  check(d.status === "Menunggu validasi", "Dokumen tidak menunggu validasi.");
  if (action === "revise") {
    required(reason, "Catatan revisi wajib diisi.");
    d.status = "Revisi";
    trace(db, s, d, "Diminta revisi", reason);
    return;
  }
  unlocked(db, d.locationId);
  validateReceipt(db, s, d);
  if (!d.poId)
    check(
      !db.receipts.some(
        (r) =>
          r.id !== d.id &&
          r.orgId === d.orgId &&
          r.supplierId === d.supplierId &&
          r.deliveryRef.toLowerCase() === d.deliveryRef.toLowerCase() &&
          FINAL_RECEIPT.includes(r.status),
      ),
      "Surat jalan manual ini sudah diposting.",
    );
  for (const l of d.lines) {
    if (l.accepted <= 0) continue;
    const item = getItem(db, d.orgId, l.itemId, d.locationId);
    const lotId = getLot(db, item, d.locationId, l.lotCode, l.expiry);
    post(db, s, {
      item,
      locationId: d.locationId,
      lotId,
      condition: "Layak",
      qty: round(l.accepted * l.factor),
      kind: "Penerimaan",
      doc: d,
      reason: l.reason || d.deliveryRef,
      unit: l.unit,
      factor: l.factor,
    });
  }
  d.status = d.lines.every((l) => l.accepted === 0)
    ? "Ditolak seluruhnya"
    : d.lines.some((l) => l.accepted !== l.expected || l.delivered !== l.expected)
      ? "Selesai dengan selisih"
      : "Selesai";
  d.validatedBy = s.userId;
  trace(db, s, d, "Validasi final", d.status);
  if (d.poId) {
    const po = db.orders.find((p) => p.id === d.poId)!;
    refreshOrder(db, po);
    trace(db, s, po, "Penerimaan toko", d.number + " · " + d.status);
    notify(
      db,
      po.supplierId,
      "Hasil QC " + d.status.toLowerCase(),
      po.number + " · " + d.number,
      d.status === "Selesai" ? "success" : "warning",
      "orders",
      po.id,
    );
  }
  notify(
    db,
    s.orgId,
    "Penerimaan " + d.status.toLowerCase(),
    d.number +
      (d.status === "Ditolak seluruhnya" ? " · 0 barang layak diterima" : " · saldo layak diperbarui"),
    d.status === "Selesai" ? "success" : "warning",
    "receipts",
    d.id,
    d.locationId,
  );
  audit(db, s, "Penerimaan diposting", d.id, d.status);
}
export function resolveReturn(db: DB, s: Session, receiptId: string, lineId: string, reason: string) {
  permit(db, s, VALIDATORS);
  const d = ownReceipt(db, s, receiptId);
  check(FINAL_RECEIPT.includes(d.status), "Penerimaan belum divalidasi.");
  const line = d.lines.find((l) => l.id === lineId);
  check(line && receiptRejected(line) > 0 && !line.returnResolved, "Tidak ada retur tertunda.");
  required(reason, "Catat bukti atau keterangan retur fisik.");
  line.returnResolved = true;
  trace(db, s, d, "Retur fisik diselesaikan", reason);
  if (d.poId) {
    const po = db.orders.find((p) => p.id === d.poId)!;
    refreshOrder(db, po);
    trace(db, s, po, "Retur fisik selesai", d.number);
  }
}
export type IssueInput = Pick<
  Issue,
  | "locationId"
  | "destinationId"
  | "recipient"
  | "type"
  | "receiptId"
  | "reason"
  | "notes"
  | "attachments"
  | "lines"
>;
function ownIssue(db: DB, s: Session, issueId: string) {
  const d = db.issues.find((d) => d.id === issueId && issueVisible(db, s, d, false));
  check(d, "Pengeluaran tidak ditemukan.");
  location(db, s, d.locationId);
  return d;
}
function validateIssue(db: DB, s: Session, input: IssueInput) {
  location(db, s, input.locationId);
  required(input.recipient, "Nama penerima/tujuan wajib diisi.");
  required(input.reason, "Alasan pengeluaran wajib diisi.");
  if (input.type === "Pemakaian") {
    const dest = db.locations.find((l) => l.id === input.destinationId && l.orgId === s.orgId && l.active);
    check(
      dest && !dest.stock,
      "Pilih tujuan pemakaian non-stok. Gunakan transfer untuk lokasi yang menyimpan stok.",
    );
  }
  if (s.role === "operations")
    check(
      input.type === "Pemakaian" && hasLocation(db, s, input.destinationId),
      "Staff Operasional hanya dapat mengajukan pemakaian untuk bagian yang ditugaskan.",
    );
  if (input.type === "Retur supplier" && input.receiptId)
    check(
      db.receipts.some(
        (r) =>
          r.id === input.receiptId &&
          r.orgId === s.orgId &&
          r.locationId === input.locationId &&
          FINAL_RECEIPT.includes(r.status),
      ),
      "Referensi penerimaan tidak valid.",
    );
  check(input.lines.length > 0, "Tambahkan minimal satu barang.");
  const seen = new Set<string>();
  for (const l of input.lines) {
    const item = getItem(db, s.orgId, l.itemId, input.locationId);
    check(!seen.has(item.id), "Barang yang sama hanya boleh satu baris per permintaan.");
    seen.add(item.id);
    validateUnit(item, l.unit, l.factor);
    positive(l.qty);
    validateBase(item, baseQty(l));
    if (input.type === "Pemakaian") check(l.condition === "Layak", "Pemakaian hanya menggunakan stok layak.");
    if (input.type === "Kedaluwarsa") check(l.condition === "Kedaluwarsa", "Pilih kondisi kedaluwarsa.");
    if (input.type === "Kerusakan")
      check(["Rusak", "Karantina"].includes(l.condition), "Pilih saldo rusak atau karantina.");
  }
}
export function saveIssue(db: DB, s: Session, input: IssueInput, submit: boolean, issueId?: string) {
  permit(db, s, [...WAREHOUSE_ROLES, "operations"]);
  if (submit) validateIssue(db, s, input);
  else location(db, s, input.locationId);
  const status = submit ? ("Diajukan" as const) : ("Draft" as const);
  const lines = input.lines.map((l) => ({ ...l, id: l.id || id(db, "outl"), planned: l.qty, posted: 0 }));
  let d: Issue;
  if (issueId) {
    d = ownIssue(db, s, issueId);
    check(d.status === "Draft", "Hanya draft dapat diedit.");
    Object.assign(d, input, { lines, status });
    trace(db, s, d, submit ? "Diajukan" : "Draft diperbarui");
  } else {
    d = {
      ...document(db, s, "OUT", input.locationId, input.notes, input.attachments),
      ...input,
      lines,
      status,
    };
    db.issues.unshift(d);
    if (submit) trace(db, s, d, "Diajukan");
  }
  if (submit)
    notify(
      db,
      s.orgId,
      "Permintaan barang baru",
      d.number + " · " + input.recipient,
      "info",
      "issues",
      d.id,
      d.locationId,
      ["admin", "warehouse", "owner"],
    );
  return d;
}
export function prepareIssue(
  db: DB,
  s: Session,
  issueId: string,
  quantities: Record<string, { qty: number; lotId: string }>,
  reason = "",
) {
  permit(db, s, WAREHOUSE_ROLES);
  const d = ownIssue(db, s, issueId);
  check(["Diajukan", "Menunggu stok", "Sebagian"].includes(d.status), "Permintaan belum dapat disiapkan.");
  let any = false;
  for (const l of d.lines) {
    const p = quantities[l.id] ?? { qty: 0, lotId: "" };
    const item = getItem(db, d.orgId, l.itemId, d.locationId);
    nonnegative(p.qty);
    validateBase(item, round(p.qty * l.factor), true);
    const left = round(baseQty(l) - l.posted);
    check(round(p.qty * l.factor) <= left, "Jumlah serah terima melebihi sisa permintaan " + item.name + ".");
    const available = round(
      stockBuckets(db, item.id, d.locationId)
        .filter((b) => b.effective === l.condition && (!p.lotId || b.lotId === p.lotId))
        .reduce((n, b) => n + b.qty, 0),
    );
    check(
      round(p.qty * l.factor) <= available,
      "Stok " +
        item.name +
        " hanya " +
        quantity(available, item.unit) +
        ". Pilih jumlah sebagian atau tunggu stok.",
    );
    if (round(p.qty * l.factor) < left) required(reason, "Catat alasan pemenuhan sebagian.");
    l.planned = p.qty;
    l.lotId = p.lotId;
    if (p.qty > 0) any = true;
  }
  check(any, "Isi minimal satu jumlah penyiapan atau pilih Menunggu stok.");
  d.status = "Disiapkan";
  trace(db, s, d, "Barang disiapkan", reason);
}
export function issueAction(
  db: DB,
  s: Session,
  issueId: string,
  action: "submit" | "wait" | "handover" | "finalize" | "reject" | "cancel" | "close",
  reason = "",
) {
  const d = ownIssue(db, s, issueId);
  if (action === "submit") {
    permit(db, s, [...WAREHOUSE_ROLES, "operations"]);
    check(d.status === "Draft", "Bukan draft.");
    validateIssue(db, s, d);
    d.status = "Diajukan";
    trace(db, s, d, "Diajukan");
    return;
  }
  if (action === "wait") {
    permit(db, s, WAREHOUSE_ROLES);
    check(["Diajukan", "Sebagian", "Disiapkan"].includes(d.status), "Tidak dapat menunggu stok.");
    required(reason, "Alasan wajib dicatat.");
    d.status = "Menunggu stok";
    trace(db, s, d, "Menunggu stok", reason);
    return;
  }
  if (action === "handover") {
    permit(db, s, [...WAREHOUSE_ROLES, "operations"]);
    check(d.status === "Disiapkan", "Barang belum disiapkan.");
    d.handoverBy = s.userId;
    d.status = "Menunggu validasi";
    trace(db, s, d, "Serah terima disepakati", reason || d.recipient);
    notify(db, s.orgId, "Pengeluaran menunggu validasi", d.number, "info", "issues", d.id, d.locationId, [
      ...VALIDATORS,
      "head",
    ]);
    return;
  }
  if (action === "reject" || action === "cancel" || action === "close") {
    permit(db, s, action === "cancel" ? [...WAREHOUSE_ROLES, "operations"] : VALIDATORS);
    required(reason, "Alasan wajib diisi.");
    if (action === "close") {
      check(
        d.lines.some((l) => l.posted > 0) && !["Selesai", "Dibatalkan", "Ditolak"].includes(d.status),
        "Tidak ada sisa yang dapat ditutup.",
      );
      d.status = "Selesai";
      d.closedReason = reason;
    } else {
      check(
        !d.lines.some((l) => l.posted > 0) && !["Selesai", "Ditolak", "Dibatalkan"].includes(d.status),
        "Pengeluaran berhistori harus ditutup melalui sisa permintaan.",
      );
      d.status = action === "reject" ? "Ditolak" : "Dibatalkan";
    }
    trace(db, s, d, d.status, reason);
    return;
  }
  permit(db, s, d.type === "Kehilangan" ? APPROVERS : VALIDATORS);
  check(d.status === "Menunggu validasi", "Serah terima belum disetujui atau sudah diposting.");
  unlocked(db, d.locationId);
  for (const l of d.lines) {
    const qty = round(l.planned * l.factor);
    if (!qty) continue;
    const item = getItem(db, d.orgId, l.itemId, d.locationId);
    check(qty <= round(baseQty(l) - l.posted), "Jumlah melebihi sisa permintaan.");
    consume(db, s, {
      item,
      locationId: d.locationId,
      lotId: l.lotId,
      condition: l.condition,
      qty,
      kind: "Pengeluaran",
      doc: d,
      reason: d.reason,
      unit: l.unit,
      factor: l.factor,
    });
    l.posted = round(l.posted + qty);
    l.planned = 0;
  }
  d.status = d.lines.every((l) => l.posted >= baseQty(l)) ? "Selesai" : "Sebagian";
  d.validatedBy = s.userId;
  trace(db, s, d, "Pengeluaran diposting", d.status);
  notify(
    db,
    s.orgId,
    "Pengeluaran " + d.status.toLowerCase(),
    d.number + " · " + d.recipient,
    d.status === "Selesai" ? "success" : "warning",
    "issues",
    d.id,
    d.locationId,
  );
  audit(db, s, "Pengeluaran diposting", d.id, d.status);
}
