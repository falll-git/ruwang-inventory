import {
  type DB,
  type Session,
  type Order,
  type OrderLine,
  type OrderProposal,
  type Shipment,
  type ShipmentLine,
  type ItemLine,
  type ReceiptLine,
  APPROVERS,
  baseQty,
  round,
  orderLineStats,
  orderHasOpenExtra,
  shipmentRemaining,
  orderVisible,
  orgName,
} from "./domain";
import {
  check,
  permit,
  location,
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
  nextNumber,
} from "./core";

export type OrderInput = {
  locationId: string;
  supplierId: string;
  expectedDate: string;
  shippingCost: number;
  notes: string;
  alarmIds: string[];
  lines: (ItemLine & { price: number })[];
};
const fulfillmentStates = [
  "Terkonfirmasi",
  "Diproses",
  "Dikirim",
  "Dikirim sebagian",
  "Diterima sebagian",
  "Selisih",
];
function ownOrder(db: DB, s: Session, poId: string) {
  const po = db.orders.find((p) => p.id === poId && orderVisible(db, s, p, false));
  check(po, "Pesanan tidak ditemukan dalam cakupan akun.");
  if (s.role !== "supplier") location(db, s, po.locationId);
  return po;
}
function checkSupplier(db: DB, orgId: string, supplierId: string) {
  const supplier = db.organizations.find(
    (o) => o.id === supplierId && o.kind === "supplier" && o.status === "Aktif",
  );
  check(
    supplier &&
      db.relations.some((r) => r.storeId === orgId && r.supplierId === supplierId && r.status === "Aktif"),
    "Supplier belum terhubung aktif.",
  );
  return supplier;
}
function normalizedLines(db: DB, s: Session, input: OrderInput): OrderLine[] {
  check(input.lines.length > 0, "Tambahkan minimal satu barang.");
  const seen = new Set<string>();
  return input.lines.map((l) => {
    const item = getItem(db, s.orgId, l.itemId, input.locationId);
    check(!seen.has(item.id), "Barang yang sama hanya boleh satu baris per PO.");
    seen.add(item.id);
    const mapped = db.offerLinks
      .filter((x) => x.storeId === s.orgId && x.itemId === item.id && x.verified)
      .map((x) => db.offers.find((o) => o.id === x.offerId && o.supplierId === input.supplierId && o.active))
      .find((o) => o?.pack === l.unit && o.factor === l.factor);
    if (!mapped) validateUnit(item, l.unit, l.factor);
    positive(l.qty);
    validateBase(item, baseQty(l));
    positive(l.price, "Harga satuan wajib lebih besar dari 0.");
    return {
      ...l,
      id: l.id || id(db, "pol"),
      sku: item.sku,
      name: item.name,
      baseUnit: item.unit,
      cancelled: 0,
    };
  });
}
export function saveOrder(db: DB, s: Session, input: OrderInput, submit: boolean, poId?: string) {
  permit(db, s, ["owner", "admin"]);
  location(db, s, input.locationId);
  if (submit) {
    checkSupplier(db, s.orgId, input.supplierId);
    dateValid(input.expectedDate, "Estimasi pengiriman");
    nonnegative(input.shippingCost, "Biaya kirim tidak valid.");
  }
  const lines = submit
    ? normalizedLines(db, s, input)
    : input.lines.map((l) => {
        const item = db.items.find((i) => i.id === l.itemId && i.orgId === s.orgId);
        return {
          ...l,
          id: l.id || id(db, "pol"),
          sku: item?.sku ?? "",
          name: item?.name ?? "Barang belum dipilih",
          baseUnit: item?.unit ?? l.unit,
          cancelled: 0,
        };
      });
  const alarmIds = input.alarmIds.filter((a) =>
    db.alarms.some(
      (x) =>
        x.id === a &&
        x.orgId === s.orgId &&
        x.locationId === input.locationId &&
        lines.some((l) => l.itemId === x.itemId),
    ),
  );
  const status = submit ? ("Menunggu persetujuan" as const) : ("Draft" as const);
  let po: Order;
  if (poId) {
    po = ownOrder(db, s, poId);
    check(
      po.status === "Draft" || (po.status === "Revisi" && !po.proposal),
      "Hanya draft/revisi toko yang dapat diedit.",
    );
    Object.assign(po, input, { lines, alarmIds, status });
    trace(db, s, po, submit ? "Diajukan" : "Draft diperbarui");
  } else {
    po = {
      ...document(db, s, "PO", input.locationId, input.notes),
      ...input,
      lines,
      alarmIds,
      status,
      version: 1,
      externalRef: "",
    };
    db.orders.unshift(po);
    if (submit) trace(db, s, po, "Diajukan untuk persetujuan");
  }
  for (const alarmId of alarmIds) {
    const alarm = db.alarms.find((a) => a.id === alarmId)!;
    if (!alarm.poIds.includes(po.id)) alarm.poIds.push(po.id);
    if (alarm.status !== "Selesai") {
      alarm.status = "Ditindaklanjuti";
      alarm.updatedAt = db.now;
    }
  }
  if (submit)
    notify(
      db,
      s.orgId,
      "PO menunggu persetujuan",
      po.number + " · " + orgName(db, po.supplierId),
      "info",
      "orders",
      po.id,
      po.locationId,
      APPROVERS,
    );
  audit(db, s, submit ? "PO diajukan" : "Draft PO disimpan", po.id);
  return po;
}
export function decideOrder(
  db: DB,
  s: Session,
  poId: string,
  action: "approve" | "revise" | "reject",
  reason = "",
) {
  permit(db, s, APPROVERS);
  const po = ownOrder(db, s, poId);
  check(
    po.status === "Menunggu persetujuan" || (po.status === "Revisi" && po.proposal),
    "PO tidak menunggu persetujuan.",
  );
  if (action !== "approve") required(reason, "Alasan wajib diisi.");
  if (action === "reject") {
    po.status = "Ditolak";
    po.proposal = undefined;
    trace(db, s, po, "Ditolak toko", reason);
  } else if (action === "revise") {
    po.status = "Revisi";
    po.proposal = undefined;
    trace(db, s, po, "Minta revisi toko", reason);
  } else {
    po.versions ??= [];
    if (po.proposal && !po.versions.some((v) => v.version === po.version))
      po.versions.push({
        version: po.version,
        lines: structuredClone(po.lines),
        expectedDate: po.expectedDate,
        shippingCost: po.shippingCost,
        approvedAt: po.updatedAt,
        reason: "Versi sebelumnya",
      });
    const changeReason = po.proposal?.reason ?? reason;
    if (po.proposal) {
      po.lines = po.proposal.lines;
      po.expectedDate = po.proposal.expectedDate;
      po.shippingCost = po.proposal.shippingCost;
      po.proposal = undefined;
      po.version++;
    }
    if (!po.versions.some((v) => v.version === po.version))
      po.versions.push({
        version: po.version,
        lines: structuredClone(po.lines),
        expectedDate: po.expectedDate,
        shippingCost: po.shippingCost,
        approvedAt: db.now,
        reason: changeReason,
      });
    po.status = "Menunggu supplier";
    po.approvedBy = s.userId;
    trace(db, s, po, "Disetujui dan dikirim", "Versi " + po.version);
    notify(
      db,
      po.supplierId,
      "Pesanan pembelian baru",
      po.number + " · " + orgName(db, po.orgId),
      "info",
      "orders",
      po.id,
      "",
      ["supplier"],
    );
  }
  audit(db, s, "Persetujuan PO: " + po.status, po.id, reason);
}
export function supplierResponse(
  db: DB,
  s: Session,
  poId: string,
  action: "confirm" | "reject" | "propose",
  reason = "",
  proposal?: OrderProposal,
  externalRef = "",
) {
  const po = ownOrder(db, s, poId);
  const external = db.organizations.find((o) => o.id === po.supplierId)?.external;
  if (external) {
    permit(db, s, ["owner", "admin"]);
    required(externalRef, "Referensi konfirmasi supplier eksternal wajib diisi.");
    po.externalRef = externalRef;
  } else permit(db, s, ["supplier"]);
  check(po.status === "Menunggu supplier", "PO tidak menunggu tanggapan supplier.");
  if (action === "confirm") {
    po.status = "Terkonfirmasi";
    trace(db, s, po, "Supplier mengonfirmasi", externalRef);
  }
  if (action === "reject") {
    required(reason, "Alasan penolakan supplier wajib diisi.");
    po.status = "Ditolak";
    trace(db, s, po, "Supplier menolak", reason);
  }
  if (action === "propose") {
    check(proposal, "Usulan perubahan belum lengkap.");
    required(proposal.reason, "Alasan perubahan wajib diisi.");
    dateValid(proposal.expectedDate, "Estimasi baru");
    nonnegative(proposal.shippingCost);
    check(proposal.lines.length === po.lines.length, "Usulan harus mencakup seluruh baris PO.");
    const lines = po.lines.map((old) => {
      const revised = proposal.lines.find((l) => l.id === old.id);
      check(revised, "Baris usulan tidak lengkap.");
      positive(revised.qty);
      positive(revised.price, "Harga harus positif.");
      const item = getItem(db, po.orgId, old.itemId, po.locationId);
      validateBase(item, round(revised.qty * old.factor));
      return { ...old, qty: revised.qty, price: revised.price };
    });
    po.proposal = { ...proposal, lines, proposedAt: db.now };
    po.status = "Revisi";
    trace(db, s, po, "Supplier mengusulkan perubahan", proposal.reason);
  }
  notify(
    db,
    po.orgId,
    "PO " + po.status.toLowerCase(),
    po.number + (reason ? " · " + reason : ""),
    po.status === "Ditolak" ? "danger" : po.status === "Revisi" ? "warning" : "success",
    "orders",
    po.id,
    po.locationId,
    ["owner", "head", "admin"],
  );
  audit(db, s, "Tanggapan supplier: " + po.status, po.id, reason);
}
export function markProcessing(db: DB, s: Session, poId: string) {
  const po = ownOrder(db, s, poId);
  permit(
    db,
    s,
    db.organizations.find((o) => o.id === po.supplierId)?.external ? ["admin", "owner"] : ["supplier"],
  );
  check(po.status === "Terkonfirmasi", "Pesanan belum terkonfirmasi.");
  po.status = "Diproses";
  trace(db, s, po, "Pesanan diproses");
}
export function refreshOrder(db: DB, po: Order) {
  if (!fulfillmentStates.includes(po.status)) return;
  const stats = po.lines.map((l) => orderLineStats(db, po, l));
  if (orderHasOpenExtra(db, po.id)) {
    po.status = "Selisih";
    return;
  }
  const complete = stats.every((x) => x.remaining === 0 && !x.unresolvedReturn && x.incoming === 0);
  if (complete) {
    po.status = po.lines.some((l) => l.cancelled > 0) ? "Ditutup sebagian" : "Selesai";
    return;
  }
  if (stats.some((x) => x.unresolvedReturn || (x.remaining > 0 && (x.rejected > 0 || x.missing > 0)))) {
    po.status = "Selisih";
    return;
  }
  if (stats.some((x) => x.accepted > 0)) {
    po.status = "Diterima sebagian";
    return;
  }
  if (stats.some((x) => x.shipped > 0))
    po.status = stats.every((x) => x.toShip === 0) ? "Dikirim" : "Dikirim sebagian";
}
export type ShipInput = {
  poId: string;
  deliveryRef: string;
  eta: string;
  notes: string;
  quantities: Record<string, number>;
};
export function shipOrder(db: DB, s: Session, input: ShipInput) {
  const po = ownOrder(db, s, input.poId);
  permit(
    db,
    s,
    db.organizations.find((o) => o.id === po.supplierId)?.external ? ["admin", "owner"] : ["supplier"],
  );
  check(fulfillmentStates.includes(po.status), "Pesanan belum dapat dikirim.");
  check(!po.closure, "Ada usulan penutupan sisa yang belum selesai.");
  required(input.deliveryRef, "Nomor surat jalan wajib diisi.");
  dateValid(input.eta, "Estimasi tiba");
  check(
    !db.shipments.some(
      (sh) =>
        sh.supplierId === po.supplierId &&
        sh.deliveryRef.trim().toLowerCase() === input.deliveryRef.trim().toLowerCase(),
    ),
    "Nomor surat jalan sudah tercatat.",
  );
  const lines: ShipmentLine[] = po.lines.flatMap((line) => {
    const qty = input.quantities[line.id] ?? 0;
    nonnegative(qty);
    if (!qty) return [];
    check(
      round(qty * line.factor) <= orderLineStats(db, po, line).toShip,
      "Jumlah kirim " + line.name + " melebihi sisa yang dapat dikirim.",
    );
    validateBase(getItem(db, po.orgId, line.itemId, po.locationId), round(qty * line.factor));
    return [
      {
        id: id(db, "shl"),
        poLineId: line.id,
        itemId: line.itemId,
        qty,
        unit: line.unit,
        factor: line.factor,
      },
    ];
  });
  check(lines.length, "Isi minimal satu jumlah pengiriman.");
  const shipment: Shipment = {
    id: id(db, "sh"),
    number: nextNumber(db, "SJ", po.supplierId),
    poId: po.id,
    supplierId: po.supplierId,
    locationId: po.locationId,
    deliveryRef: input.deliveryRef.trim(),
    shippedAt: db.now,
    eta: input.eta,
    notes: input.notes,
    lines,
    actor: s.userId,
  };
  db.shipments.unshift(shipment);
  refreshOrder(db, po);
  trace(db, s, po, "Pengiriman dibuat", shipment.number + " · " + shipment.deliveryRef);
  notify(
    db,
    po.orgId,
    "Barang sedang dikirim",
    po.number + " · " + shipment.deliveryRef,
    "info",
    "receipts",
    shipment.id,
    po.locationId,
    ["admin", "owner", "warehouse"],
  );
  audit(db, s, "Pengiriman supplier", shipment.id, po.number);
  return shipment;
}
export function cancelOrder(db: DB, s: Session, poId: string, reason: string) {
  permit(db, s, ["owner", "admin", "head"]);
  const po = ownOrder(db, s, poId);
  check(
    ["Draft", "Menunggu persetujuan", "Menunggu supplier", "Revisi"].includes(po.status) &&
      !db.shipments.some((sh) => sh.poId === po.id),
    "PO berjalan harus diselesaikan melalui penutupan sisa.",
  );
  required(reason, "Alasan pembatalan wajib diisi.");
  po.status = "Dibatalkan";
  po.proposal = undefined;
  trace(db, s, po, "PO dibatalkan", reason);
  if (po.approvedBy)
    notify(db, po.supplierId, "PO dibatalkan", po.number + " · " + reason, "warning", "orders", po.id);
  audit(db, s, "PO dibatalkan", po.id, reason);
}
export function requestClosure(db: DB, s: Session, poId: string, reason: string, externalRef = "") {
  permit(db, s, ["owner", "admin"]);
  const po = ownOrder(db, s, poId);
  check(fulfillmentStates.includes(po.status) && !po.closure, "Penutupan sisa belum tersedia.");
  required(reason, "Alasan penutupan sisa wajib diisi.");
  const stats = po.lines.map((l) => orderLineStats(db, po, l));
  check(
    stats.some((x) => x.remaining > 0) &&
      !orderHasOpenExtra(db, po.id) &&
      stats.every((x) => x.incoming === 0 && !x.unresolvedReturn),
    "Selesaikan barang sedang dikirim dan retur fisik terlebih dahulu.",
  );
  const external = Boolean(db.organizations.find((o) => o.id === po.supplierId)?.external);
  if (external) required(externalRef, "Masukkan referensi persetujuan supplier eksternal.");
  po.closure = {
    reason: reason + (externalRef ? " · " + externalRef : ""),
    requestedBy: s.userId,
    supplierAgreed: external,
  };
  trace(db, s, po, "Penutupan sisa diajukan", reason);
  notify(
    db,
    external ? po.orgId : po.supplierId,
    "Usulan penutupan sisa PO",
    po.number + " · " + reason,
    "warning",
    "orders",
    po.id,
    external ? po.locationId : "",
  );
}
export function respondClosure(db: DB, s: Session, poId: string, agree: boolean, reason = "") {
  permit(db, s, ["supplier"]);
  const po = ownOrder(db, s, poId);
  check(po.closure && !po.closure.supplierAgreed, "Tidak ada usulan penutupan yang menunggu.");
  if (!agree) {
    required(reason, "Alasan harus diisi.");
    po.closure = undefined;
    trace(db, s, po, "Penutupan sisa ditolak supplier", reason);
  } else {
    po.closure.supplierAgreed = true;
    trace(db, s, po, "Supplier setuju menutup sisa");
  }
  notify(
    db,
    po.orgId,
    agree ? "Penutupan disetujui supplier" : "Penutupan ditolak supplier",
    po.number,
    agree ? "info" : "warning",
    "orders",
    po.id,
    po.locationId,
    APPROVERS,
  );
}
export function approveClosure(db: DB, s: Session, poId: string, approve: boolean, reason = "") {
  permit(db, s, APPROVERS);
  const po = ownOrder(db, s, poId);
  check(po.closure?.supplierAgreed, "Persetujuan supplier belum tersedia.");
  if (!approve) {
    required(reason, "Alasan wajib diisi.");
    po.closure = undefined;
    trace(db, s, po, "Penutupan sisa ditolak toko", reason);
    return;
  }
  const stats = po.lines.map((l) => orderLineStats(db, po, l));
  check(
    !orderHasOpenExtra(db, po.id) && stats.every((x) => x.incoming === 0 && !x.unresolvedReturn),
    "Masih terdapat barang dalam perjalanan atau retur tertunda.",
  );
  po.lines.forEach((l, i) => {
    l.cancelled = round(l.cancelled + stats[i].remaining);
  });
  const note = po.closure.reason;
  po.closure = undefined;
  refreshOrder(db, po);
  trace(db, s, po, "Sisa PO ditutup", note);
  audit(db, s, "Penutupan PO", po.id, note);
}
export function receiptFromShipment(db: DB, shipment: Shipment): ReceiptLine[] {
  return shipment.lines.flatMap((line) => {
    const remaining = shipmentRemaining(db, shipment, line);
    if (remaining <= 0) return [];
    const item = db.items.find((i) => i.id === line.itemId);
    const packQty = round(remaining / line.factor);
    const useBase = Boolean(item) && round(packQty * line.factor) !== remaining;
    const qty = useBase ? remaining : packQty;
    return [
      {
        id: "",
        itemId: line.itemId,
        poLineId: line.poLineId,
        shipmentLineId: line.id,
        unit: useBase && item ? item.unit : line.unit,
        factor: useBase ? 1 : line.factor,
        qty,
        expected: qty,
        delivered: qty,
        accepted: qty,
        lotCode: "",
        expiry: "",
        reason: "",
        returnResolved: true,
      },
    ];
  });
}
