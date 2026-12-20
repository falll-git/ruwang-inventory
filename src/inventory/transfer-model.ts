import {
  type DB,
  type Session,
  type Transfer,
  WAREHOUSE_ROLES,
  VALIDATORS,
  APPROVERS,
  round,
  baseQty,
  transitRemaining,
  inboundTransferRemaining,
  returnInTransit,
  returnShipmentRemaining,
  transferVisible,
  isoDay,
  tzOf,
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
  document,
  trace,
  audit,
  notify,
  id,
  nextNumber,
  getLot,
  post,
  consume,
} from "./core";
export type TransferInput = Pick<
  Transfer,
  "locationId" | "destinationId" | "reason" | "notes" | "attachments" | "lines"
>;
function ownTransfer(db: DB, s: Session, transferId: string) {
  const d = db.transfers.find((d) => d.id === transferId && transferVisible(db, s, d, false));
  check(d, "Transfer tidak ditemukan dalam cakupan akses.");
  return d;
}
function updateStatus(db: DB, d: Transfer) {
  const parts = db.transit.filter((t) => t.transferId === d.id);
  const unsent = d.lines.some((l) => round(baseQty(l) - l.sent - l.cancelled) > 0);
  const pending = parts.some((t) => transitRemaining(t) > 0);
  if (!unsent && !pending) {
    d.status = "Selesai";
    return;
  }
  if (
    parts.some((t) => (t.issue && transitRemaining(t) > 0) || returnInTransit(d, t.id) > 0) ||
    d.pendingLoss
  )
    d.status = "Selisih";
  else if (parts.some((t) => t.received > 0 || t.returned > 0 || t.lost > 0)) d.status = "Diterima sebagian";
  else if (parts.length > 0) d.status = "Dalam perjalanan";
  else d.status = "Siap dikirim";
}
function validateTransfer(db: DB, s: Session, input: TransferInput) {
  location(db, s, input.locationId);
  const dest = db.locations.find(
    (l) => l.id === input.destinationId && l.orgId === s.orgId && l.active && l.stock,
  );
  check(
    dest && dest.id !== input.locationId,
    "Pilih lokasi penyimpanan tujuan yang berbeda dalam organisasi.",
  );
  required(input.reason, "Alasan transfer wajib diisi.");
  check(input.lines.length, "Tambahkan barang transfer.");
  const seen = new Set<string>();
  for (const l of input.lines) {
    const item = getItem(db, s.orgId, l.itemId, input.locationId);
    getItem(db, s.orgId, l.itemId, dest.id);
    validateUnit(item, l.unit, l.factor);
    positive(l.qty);
    validateBase(item, baseQty(l));
    check(!seen.has(item.id), "Barang yang sama hanya boleh satu baris.");
    seen.add(item.id);
  }
}
export function saveTransfer(db: DB, s: Session, input: TransferInput, submit: boolean, transferId?: string) {
  permit(db, s, WAREHOUSE_ROLES);
  if (submit) validateTransfer(db, s, input);
  else location(db, s, input.locationId);
  const lines = input.lines.map((l) => ({ ...l, id: l.id || id(db, "trfl"), sent: 0, cancelled: 0 }));
  const status = submit ? ("Siap dikirim" as const) : ("Draft" as const);
  let d: Transfer;
  if (transferId) {
    d = ownTransfer(db, s, transferId);
    location(db, s, d.locationId);
    check(d.status === "Draft", "Transfer bukan draft.");
    Object.assign(d, input, { lines, status });
    trace(db, s, d, status);
  } else {
    d = {
      ...document(db, s, "TRF", input.locationId, input.notes, input.attachments),
      ...input,
      lines,
      status,
    };
    db.transfers.unshift(d);
    if (submit) trace(db, s, d, status);
  }
  audit(db, s, "Transfer " + status, d.id);
  return d;
}
export function transferDraftAction(
  db: DB,
  s: Session,
  transferId: string,
  action: "submit" | "cancel",
  reason = "",
) {
  permit(db, s, WAREHOUSE_ROLES);
  const d = ownTransfer(db, s, transferId);
  location(db, s, d.locationId);
  check(
    d.status === "Draft" ||
      (action === "cancel" && d.status === "Siap dikirim" && !db.transit.some((t) => t.transferId === d.id)),
    "Transfer sudah berjalan.",
  );
  if (action === "cancel") required(reason, "Alasan pembatalan wajib diisi.");
  else validateTransfer(db, s, d);
  d.status = action === "submit" ? "Siap dikirim" : "Dibatalkan";
  trace(db, s, d, d.status, reason);
}
export function dispatchTransfer(db: DB, s: Session, transferId: string, quantities: Record<string, number>) {
  permit(db, s, VALIDATORS);
  const d = ownTransfer(db, s, transferId);
  location(db, s, d.locationId);
  unlocked(db, d.locationId);
  check(
    ["Siap dikirim", "Dalam perjalanan", "Diterima sebagian", "Selisih"].includes(d.status),
    "Transfer belum siap atau sudah selesai.",
  );
  let any = false;
  for (const l of d.lines) {
    const amount = quantities[l.id] ?? 0;
    nonnegative(amount);
    if (!amount) continue;
    const item = getItem(db, d.orgId, l.itemId, d.locationId);
    const qty = round(amount * l.factor);
    validateBase(item, qty);
    check(
      qty <= round(baseQty(l) - l.sent - l.cancelled),
      "Jumlah melebihi sisa transfer " + item.name + ".",
    );
    const parts = consume(db, s, {
      item,
      locationId: d.locationId,
      lotId: l.lotId,
      condition: "Layak",
      qty,
      kind: "Transfer keluar",
      doc: d,
      reason: d.reason,
      unit: l.unit,
      factor: l.factor,
    });
    for (const p of parts)
      db.transit.push({
        id: id(db, "transit"),
        transferId: d.id,
        lineId: l.id,
        itemId: item.id,
        originLotId: p.bucket.lotId,
        code: p.bucket.code,
        expiry: p.bucket.expiry,
        sent: p.qty,
        received: 0,
        returned: 0,
        lost: 0,
        issue: "",
        at: db.now,
      });
    l.sent = round(l.sent + qty);
    any = true;
  }
  check(any, "Isi minimal satu jumlah pengiriman.");
  updateStatus(db, d);
  trace(db, s, d, "Barang diberangkatkan", "Saldo asal berkurang, transit tercatat");
  notify(db, d.orgId, "Transfer dalam perjalanan", d.number, "info", "transfers", d.id, d.destinationId, [
    "owner",
    "admin",
    "warehouse",
  ]);
  audit(db, s, "Dispatch transfer", d.id);
}
export function receiveTransfer(
  db: DB,
  s: Session,
  transferId: string,
  quantities: Record<string, number>,
  discrepancy: string,
) {
  permit(db, s, VALIDATORS);
  const d = ownTransfer(db, s, transferId);
  location(db, s, d.destinationId);
  unlocked(db, d.destinationId);
  check(
    ["Dalam perjalanan", "Diterima sebagian", "Selisih"].includes(d.status),
    "Tidak ada pengiriman yang dapat diterima.",
  );
  check(!d.pendingLoss, "Usulan penyelesaian selisih sedang menunggu persetujuan.");
  let any = false;
  const parts = db.transit.filter((t) => t.transferId === d.id && inboundTransferRemaining(d, t) > 0);
  for (const p of parts) {
    const qty = quantities[p.id] ?? 0;
    nonnegative(qty);
    check(qty <= inboundTransferRemaining(d, p), "Jumlah terima melebihi sisa transit ke tujuan.");
    const item = getItem(db, d.orgId, p.itemId, d.destinationId);
    validateBase(item, qty, true);
    if (qty > 0) {
      check(
        !p.expiry || p.expiry > isoDay(db.now, tzOf(db, d.destinationId)),
        item.name + " kedaluwarsa dalam perjalanan; catat selisih.",
      );
      const lotId = getLot(db, item, d.destinationId, p.code, p.expiry);
      post(db, s, {
        item,
        locationId: d.destinationId,
        lotId,
        condition: "Layak",
        qty,
        kind: "Transfer masuk",
        doc: d,
        reason: discrepancy || d.reason,
      });
      p.received = round(p.received + qty);
      any = true;
    }
    if (discrepancy.trim() && inboundTransferRemaining(d, p) > 0) p.issue = discrepancy.trim();
  }
  check(any || (discrepancy.trim() && parts.length), "Isi jumlah diterima atau alasan selisih.");
  updateStatus(db, d);
  trace(db, s, d, "Penerimaan transfer", discrepancy || d.status);
  notify(
    db,
    d.orgId,
    "Transfer " + d.status.toLowerCase(),
    d.number,
    d.status === "Selesai" ? "success" : "warning",
    "transfers",
    d.id,
    d.locationId,
  );
  audit(db, s, "Penerimaan transfer", d.id, discrepancy);
}
export function resolveTransit(
  db: DB,
  s: Session,
  transferId: string,
  action: "sendReturn" | "receiveReturn" | "requestLoss" | "closeUnsent",
  quantities: Record<string, number>,
  reason: string,
) {
  permit(db, s, VALIDATORS);
  const d = ownTransfer(db, s, transferId);
  check(
    ["Dalam perjalanan", "Diterima sebagian", "Selisih"].includes(d.status),
    "Transfer tidak memiliki sisa berjalan.",
  );
  required(reason, "Catat alasan dan bukti penyelesaian.");
  if (action === "closeUnsent") {
    location(db, s, d.locationId);
    check(
      d.lines.some((l) => baseQty(l) > l.sent + l.cancelled),
      "Tidak ada sisa yang belum dikirim.",
    );
    for (const l of d.lines) l.cancelled = round(baseQty(l) - l.sent);
    trace(db, s, d, "Sisa belum dikirim dibatalkan", reason);
    updateStatus(db, d);
    return;
  }
  check(!d.pendingLoss, "Penyelesaian kehilangan sedang menunggu persetujuan.");
  const parts = db.transit.filter((t) => t.transferId === d.id);
  if (action === "receiveReturn") {
    location(db, s, d.locationId);
    unlocked(db, d.locationId);
    let posted = false;
    for (const shipment of d.returnShipments ?? []) {
      const qty = quantities[shipment.id] ?? 0;
      nonnegative(qty);
      if (!qty) continue;
      check(qty <= returnShipmentRemaining(shipment), "Jumlah terima melebihi sisa kiriman balik.");
      const part = parts.find((p) => p.id === shipment.transitId);
      check(part, "Lot transit asal tidak ditemukan.");
      const item = getItem(db, d.orgId, part.itemId, d.locationId);
      validateBase(item, qty);
      const lotId = getLot(db, item, d.locationId, part.code, part.expiry);
      post(db, s, {
        item,
        locationId: d.locationId,
        lotId,
        condition: "Karantina",
        qty,
        kind: "Transfer kembali",
        doc: d,
        reason: shipment.number + " · " + reason.trim(),
      });
      shipment.received = round(shipment.received + qty);
      part.returned = round(part.returned + qty);
      posted = true;
    }
    check(posted, "Isi minimal satu jumlah yang benar-benar tiba kembali.");
    updateStatus(db, d);
    trace(db, s, d, "Barang kembali diterima asal (karantina)", reason);
    audit(db, s, "Penerimaan pengiriman balik transfer", d.id, reason);
    return;
  }
  const amounts: NonNullable<Transfer["pendingLoss"]>["amounts"] = parts.flatMap((t) => {
    const qty = quantities[t.id] ?? 0;
    nonnegative(qty);
    if (!qty) return [];
    check(
      qty <= inboundTransferRemaining(d, t),
      "Kuantitas melebihi sisa yang tersedia. Pengiriman balik sudah dipisahkan.",
    );
    validateBase(getItem(db, d.orgId, t.itemId), qty);
    return [{ transitId: t.id, qty }];
  });
  if (action === "requestLoss") {
    for (const shipment of d.returnShipments ?? []) {
      const qty = quantities[shipment.id] ?? 0;
      nonnegative(qty);
      if (!qty) continue;
      check(qty <= returnShipmentRemaining(shipment), "Jumlah selisih melebihi sisa kiriman balik.");
      const part = parts.find((p) => p.id === shipment.transitId);
      check(part, "Barang kiriman balik tidak ditemukan.");
      validateBase(getItem(db, d.orgId, part.itemId), qty);
      amounts.push({ transitId: part.id, returnId: shipment.id, qty });
    }
    check(amounts.length, "Pilih minimal satu jumlah penyelesaian.");
    check(d.status !== "Selesai", "Transfer sudah selesai.");
    d.pendingLoss = { amounts, reason, requestedBy: s.userId };
    d.status = "Selisih";
    trace(db, s, d, "Usulan penyelesaian selisih", reason);
    notify(
      db,
      d.orgId,
      "Persetujuan selisih transfer",
      d.number,
      "warning",
      "transfers",
      d.id,
      d.locationId,
      APPROVERS,
    );
    return;
  }
  check(amounts.length, "Isi minimal satu jumlah barang yang akan dikirim balik.");
  location(db, s, d.destinationId);
  const shipmentNumber = nextNumber(db, "TRB", d.orgId, d.destinationId);
  d.returnShipments ??= [];
  for (const a of amounts) {
    const part = parts.find((t) => t.id === a.transitId)!;
    d.returnShipments.push({
      id: id(db, "return"),
      number: shipmentNumber,
      transitId: part.id,
      qty: a.qty,
      received: 0,
      at: db.now,
      dispatchedBy: s.userId,
      proof: reason.trim(),
    });
    if (!part.issue) part.issue = reason.trim();
  }
  updateStatus(db, d);
  trace(db, s, d, "Kiriman balik diberangkatkan", shipmentNumber + " · " + reason.trim());
  notify(
    db,
    d.orgId,
    "Pengiriman balik transfer",
    shipmentNumber + " · " + d.number,
    "info",
    "transfers",
    d.id,
    d.locationId,
    VALIDATORS,
  );
  audit(db, s, "Pengiriman balik transfer", d.id, shipmentNumber);
}
export function approveTransitLoss(db: DB, s: Session, transferId: string, approve: boolean, reason = "") {
  permit(db, s, APPROVERS);
  const d = ownTransfer(db, s, transferId);
  location(db, s, d.locationId);
  location(db, s, d.destinationId);
  check(d.pendingLoss, "Tidak ada usulan kehilangan aktif.");
  if (!approve) {
    required(reason, "Alasan wajib diisi.");
    d.pendingLoss = undefined;
    trace(db, s, d, "Penyelesaian ditolak", reason);
    updateStatus(db, d);
    return;
  }
  for (const a of d.pendingLoss.amounts) {
    const p = db.transit.find((t) => t.id === a.transitId && t.transferId === d.id);
    check(p, "Barang transit tidak ditemukan.");
    if (a.returnId) {
      const shipment = d.returnShipments?.find((sh) => sh.id === a.returnId && sh.transitId === p.id);
      check(shipment && a.qty <= returnShipmentRemaining(shipment), "Sisa kiriman balik sudah berubah.");
      shipment.lost = round((shipment.lost ?? 0) + a.qty);
    } else {
      check(a.qty <= inboundTransferRemaining(d, p), "Sisa transit sudah berubah.");
    }
    p.lost = round(p.lost + a.qty);
  }
  const note = d.pendingLoss.reason;
  d.pendingLoss = undefined;
  trace(db, s, d, "Selisih disetujui", note);
  updateStatus(db, d);
  audit(db, s, "Penyelesaian transit", d.id, note);
}
