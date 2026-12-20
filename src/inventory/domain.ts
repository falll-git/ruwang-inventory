export type Role =
  | "adminRuwang"
  | "owner"
  | "head"
  | "admin"
  | "warehouse"
  | "operations"
  | "finance"
  | "supplier";
export const ROLE_LABEL: Record<Role, string> = {
  adminRuwang: "Admin Ruwang",
  owner: "Owner / Manajemen",
  head: "Kepala Gudang",
  admin: "Admin Gudang",
  warehouse: "Staff Gudang",
  operations: "Staff Operasional",
  finance: "Finance",
  supplier: "Admin Supplier",
};
export type PageKey =
  | "dashboard"
  | "stock"
  | "catalog"
  | "receipts"
  | "issues"
  | "transfers"
  | "opname"
  | "alarms"
  | "suppliers"
  | "orders"
  | "reports"
  | "settings"
  | "shipments"
  | "offers"
  | "relationships"
  | "organizations"
  | "invitations";
export type Tone = "neutral" | "info" | "success" | "warning" | "danger";
export type Condition = "Layak" | "Karantina" | "Rusak" | "Kedaluwarsa";
export const CONDITIONS: Condition[] = ["Layak", "Karantina", "Rusak", "Kedaluwarsa"];
export type OrgStatus = "Aktif" | "Diundang" | "Dinonaktifkan";
export type RelStatus = "Diundang" | "Aktif" | "Ditolak" | "Dinonaktifkan";
export type UserStatus = "Aktif" | "Diundang" | "Dinonaktifkan";
export type Tracking = "Kuantitas" | "Lot" | "Lot & kedaluwarsa";
export type Organization = {
  id: string;
  name: string;
  kind: "store" | "supplier";
  city: string;
  address: string;
  contact: string;
  email: string;
  timezone: string;
  status: OrgStatus;
  external?: boolean;
  createdAt: string;
};
export type Location = {
  id: string;
  orgId: string;
  branch: string;
  name: string;
  kind: "Gudang" | "Cold storage" | "Dapur" | "Tujuan pemakaian";
  stock: boolean;
  active: boolean;
  address: string;
  timezone: string;
  opnameTime: string;
};
export type Member = {
  id: string;
  orgId: string;
  name: string;
  email: string;
  role: Role;
  locations: string[];
  status: UserStatus;
  invitedAt: string;
};
export type Session = { orgId: string; userId: string; role: Role; locationId: string };
export type Relation = {
  id: string;
  storeId: string;
  supplierId: string;
  status: RelStatus;
  invitedBy: string;
  at: string;
  note: string;
};
export type Item = {
  id: string;
  orgId: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  pack: string;
  factor: number;
  tracking: Tracking;
  image?: number;
  photo?: string;
  active: boolean;
  description: string;
};
export type Assignment = {
  itemId: string;
  locationId: string;
  minimum: number | null;
  target: number | null;
  supplierId: string;
  responsible: string;
};
export type Offer = {
  id: string;
  supplierId: string;
  sku: string;
  name: string;
  unit: string;
  pack: string;
  factor: number;
  price: number;
  leadDays: number;
  active: boolean;
};
export type OfferLink = { id: string; storeId: string; offerId: string; itemId: string; verified: boolean };
export type Lot = { id: string; itemId: string; locationId: string; code: string; expiry: string };
export type MovementKind =
  | "Stok awal"
  | "Penerimaan"
  | "Pengeluaran"
  | "Transfer keluar"
  | "Transfer masuk"
  | "Transfer kembali"
  | "Stock opname"
  | "Koreksi"
  | "Kondisi";
export type Movement = {
  id: string;
  orgId: string;
  itemId: string;
  locationId: string;
  lotId: string;
  condition: Condition;
  qty: number;
  unit: string;
  transactionQty: number;
  transactionUnit: string;
  factor: number;
  kind: MovementKind;
  reference: string;
  referenceId: string;
  actor: string;
  at: string;
  reason: string;
};
export type History = { at: string; actor: string; label: string; note?: string };
export type Document = {
  id: string;
  number: string;
  orgId: string;
  locationId: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  history: History[];
  notes: string;
  attachments: string[];
};
export type ItemLine = { id: string; itemId: string; unit: string; factor: number; qty: number };
export type ReceiptLine = ItemLine & {
  poLineId?: string;
  shipmentLineId?: string;
  expected: number;
  delivered: number;
  accepted: number;
  lotCode: string;
  expiry: string;
  reason: string;
  returnResolved: boolean;
  extra?: boolean;
};
export type ReceiptStatus =
  | "Draft"
  | "Menunggu validasi"
  | "Revisi"
  | "Selesai"
  | "Selesai dengan selisih"
  | "Ditolak seluruhnya"
  | "Dibatalkan";
export type Receipt = Document & {
  supplierId: string;
  poId: string;
  shipmentId: string;
  deliveryRef: string;
  externalRef: string;
  status: ReceiptStatus;
  lines: ReceiptLine[];
  validatedBy?: string;
};
export type IssueType = "Pemakaian" | "Kerusakan" | "Kedaluwarsa" | "Retur supplier" | "Kehilangan";
export type IssueLine = ItemLine & { planned: number; posted: number; lotId: string; condition: Condition };
export type IssueStatus =
  | "Draft"
  | "Diajukan"
  | "Disiapkan"
  | "Menunggu stok"
  | "Menunggu validasi"
  | "Sebagian"
  | "Selesai"
  | "Ditolak"
  | "Dibatalkan";
export type Issue = Document & {
  destinationId: string;
  recipient: string;
  type: IssueType;
  receiptId: string;
  reason: string;
  status: IssueStatus;
  lines: IssueLine[];
  handoverBy?: string;
  validatedBy?: string;
  closedReason?: string;
};
export type TransferLine = ItemLine & { lotId: string; sent: number; cancelled: number };
export type TransferStatus =
  | "Draft"
  | "Siap dikirim"
  | "Dalam perjalanan"
  | "Diterima sebagian"
  | "Selisih"
  | "Selesai"
  | "Dibatalkan";
export type Transfer = Document & {
  destinationId: string;
  status: TransferStatus;
  lines: TransferLine[];
  reason: string;
  pendingLoss?: {
    amounts: { transitId: string; qty: number; returnId?: string }[];
    reason: string;
    requestedBy: string;
  };
  returnShipments?: TransferReturn[];
};
export type TransferReturn = {
  id: string;
  number: string;
  transitId: string;
  qty: number;
  received: number;
  lost?: number;
  at: string;
  dispatchedBy: string;
  proof: string;
};
export type Transit = {
  id: string;
  transferId: string;
  lineId: string;
  itemId: string;
  originLotId: string;
  code: string;
  expiry: string;
  sent: number;
  received: number;
  returned: number;
  lost: number;
  issue: string;
  at: string;
};
export type OpnameStatus =
  | "Dijadwalkan"
  | "Berlangsung"
  | "Menunggu verifikasi"
  | "Menunggu persetujuan"
  | "Revisi"
  | "Selesai"
  | "Dibatalkan";
export type OpnameLine = {
  id: string;
  itemId: string;
  lotId: string;
  condition: Condition;
  snapshot: number;
  count: number | null;
  reason: string;
  extra?: boolean;
  lotCode?: string;
  expiry?: string;
};
export type Opname = Document & {
  scheduledDate: string;
  scheduledTime: string;
  period: string;
  status: OpnameStatus;
  lines: OpnameLine[];
  cutoff?: string;
  verifiedBy?: string;
  approvedBy?: string;
  countedBy?: string;
};
export type AlarmStatus = "Aktif" | "Ditinjau" | "Ditindaklanjuti" | "Selesai";
export type Alarm = {
  id: string;
  orgId: string;
  locationId: string;
  itemId: string;
  severity: "Habis" | "Minimum";
  status: AlarmStatus;
  openedAt: string;
  updatedAt: string;
  closedAt?: string;
  owner: string;
  note: string;
  poIds: string[];
  history: History[];
};
export type OrderStatus =
  | "Draft"
  | "Menunggu persetujuan"
  | "Menunggu supplier"
  | "Revisi"
  | "Terkonfirmasi"
  | "Diproses"
  | "Dikirim"
  | "Dikirim sebagian"
  | "Diterima sebagian"
  | "Selisih"
  | "Selesai"
  | "Ditutup sebagian"
  | "Ditolak"
  | "Dibatalkan";
export type OrderLine = ItemLine & {
  sku: string;
  name: string;
  baseUnit: string;
  price: number;
  cancelled: number;
};
export type OrderProposal = {
  lines: OrderLine[];
  expectedDate: string;
  shippingCost: number;
  reason: string;
  proposedAt: string;
};
export type OrderVersion = {
  version: number;
  lines: OrderLine[];
  expectedDate: string;
  shippingCost: number;
  approvedAt: string;
  reason: string;
};
export type Order = Document & {
  supplierId: string;
  status: OrderStatus;
  lines: OrderLine[];
  expectedDate: string;
  shippingCost: number;
  alarmIds: string[];
  version: number;
  versions?: OrderVersion[];
  proposal?: OrderProposal;
  approvedBy?: string;
  externalRef: string;
  closure?: { reason: string; requestedBy: string; supplierAgreed: boolean };
};
export type ShipmentLine = {
  id: string;
  poLineId: string;
  itemId: string;
  unit: string;
  factor: number;
  qty: number;
};
export type Shipment = {
  id: string;
  number: string;
  poId: string;
  supplierId: string;
  locationId: string;
  shippedAt: string;
  eta: string;
  deliveryRef: string;
  notes: string;
  lines: ShipmentLine[];
  actor: string;
};
export type Adjustment = Document & {
  status: "Menunggu persetujuan" | "Selesai" | "Ditolak" | "Dibatalkan";
  type: "Stok awal" | "Koreksi";
  itemId: string;
  qty: number;
  lotCode: string;
  expiry: string;
  condition: Condition;
  lotId: string;
  reason: string;
  reference: string;
  approvedBy?: string;
};
export type Notice = {
  id: string;
  orgId: string;
  locationId: string;
  roles: Role[];
  tone: Tone;
  title: string;
  body: string;
  page: PageKey;
  entityId: string;
  at: string;
  readBy: string[];
};
export type Audit = {
  id: string;
  orgId: string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  detail: string;
};
export type DB = {
  schema: number;
  now: string;
  seq: number;
  counters: Record<string, number>;
  organizations: Organization[];
  locations: Location[];
  members: Member[];
  relations: Relation[];
  items: Item[];
  assignments: Assignment[];
  offers: Offer[];
  offerLinks: OfferLink[];
  lots: Lot[];
  movements: Movement[];
  receipts: Receipt[];
  issues: Issue[];
  transfers: Transfer[];
  transit: Transit[];
  opname: Opname[];
  alarms: Alarm[];
  orders: Order[];
  shipments: Shipment[];
  adjustments: Adjustment[];
  notices: Notice[];
  audit: Audit[];
  categories: Record<string, string[]>;
  units: Record<string, string[]>;
  noticeSettings: Record<string, boolean>;
};
export const STORE_ROLES: Role[] = ["owner", "head", "admin", "warehouse", "operations", "finance"];
export const APPROVERS: Role[] = ["owner", "head"];
export const VALIDATORS: Role[] = ["owner", "admin"];
export const WAREHOUSE_ROLES: Role[] = ["owner", "admin", "warehouse"];
export const READ_STOCK: Role[] = ["owner", "head", "admin", "warehouse", "finance"];
export const REPORT_ROLES: Role[] = ["owner", "head", "admin", "finance"];
export const FINAL_RECEIPT: ReceiptStatus[] = ["Selesai", "Selesai dengan selisih", "Ditolak seluruhnya"];
export const CLOSED_ORDER: OrderStatus[] = ["Selesai", "Ditutup sebagian", "Ditolak", "Dibatalkan"];
export const ACTIVE_OPNAME: OpnameStatus[] = [
  "Berlangsung",
  "Menunggu verifikasi",
  "Menunggu persetujuan",
  "Revisi",
];
export const round = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
export const baseQty = (line: Pick<ItemLine, "qty" | "factor">) => round(line.qty * line.factor);
export const fmt = (n: number) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(round(n));
export const rupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
export const quantity = (n: number, unit = "") => fmt(n) + (unit ? " " + unit : "");
export const isoDay = (at: string, tz = "Asia/Jakarta") =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(at));
export const dateLabel = (at: string, tz = "Asia/Jakarta", long = false) => {
  if (!at) return "—";
  const date = new Date(at.length === 10 ? at + "T12:00:00+07:00" : at);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: long ? "long" : "short",
        year: "numeric",
        timeZone: tz,
      }).format(date);
};
export const timeLabel = (at: string, tz = "Asia/Jakarta") =>
  new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(at));
export const dateTime = (at: string, tz = "Asia/Jakarta") => dateLabel(at, tz) + " · " + timeLabel(at, tz);
export const zoneLabel = (tz: string) =>
  tz === "Asia/Makassar" ? "WITA" : tz === "Asia/Jayapura" ? "WIT" : "WIB";
export const orgName = (db: DB, id: string) => db.organizations.find((o) => o.id === id)?.name ?? "—";
export const locName = (db: DB, id: string) => db.locations.find((l) => l.id === id)?.name ?? "—";
export const itemName = (db: DB, id: string) =>
  db.items.find((i) => i.id === id)?.name ?? "Barang diarsipkan";
export const itemUnit = (db: DB, id: string) => db.items.find((i) => i.id === id)?.unit ?? "";
export const memberName = (db: DB, id: string) => db.members.find((m) => m.id === id)?.name ?? id ?? "Sistem";
export const tzOf = (db: DB, locationId: string, orgId = "") =>
  db.locations.find((l) => l.id === locationId)?.timezone ??
  db.organizations.find((o) => o.id === orgId)?.timezone ??
  "Asia/Jakarta";
export const monthEnd = (day: string) => {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
export const isActiveOrg = (db: DB, id: string) =>
  db.organizations.some((o) => o.id === id && o.status === "Aktif");
export const hasRole = (session: Session, roles: Role[]) => roles.includes(session.role);
export const currentMember = (db: DB, session: Session) =>
  db.members.find((m) => m.id === session.userId && m.orgId === session.orgId && m.role === session.role);
export function scopedLocations(db: DB, session: Session, stockOnly = true) {
  if (!STORE_ROLES.includes(session.role)) return [];
  const member = currentMember(db, session);
  const ids = member?.locations ?? [];
  return db.locations.filter(
    (l) =>
      l.orgId === session.orgId &&
      l.active &&
      (!stockOnly || l.stock) &&
      (session.role === "owner" || ids.includes(l.id)),
  );
}
export const hasLocation = (db: DB, session: Session, id: string) =>
  scopedLocations(db, session, false).some((l) => l.id === id);
export function inScope(
  db: DB,
  session: Session,
  d: { orgId: string; locationId: string },
  useFilter = true,
) {
  return (
    d.orgId === session.orgId &&
    hasLocation(db, session, d.locationId) &&
    (!useFilter || !session.locationId || d.locationId === session.locationId)
  );
}
export function defaultSession(db: DB): Session {
  const m =
    db.members.find(
      (m) => m.orgId === "nori" && m.role === "admin" && m.status === "Aktif" && isActiveOrg(db, m.orgId),
    ) ?? db.members.find((m) => m.status === "Aktif" && m.orgId === "ruwang")!;
  return { orgId: m.orgId, userId: m.id, role: m.role, locationId: m.orgId === "nori" ? "central" : "" };
}
export function sessionsFor(db: DB, orgId: string) {
  return db.members
    .filter((m) => m.orgId === orgId && m.status === "Aktif")
    .map((m) => ({ orgId, userId: m.id, role: m.role, locationId: "" }) satisfies Session);
}
export function sanitizeSession(db: DB, session: Session): Session {
  const member = currentMember(db, session);
  if (!member || member.status !== "Aktif" || (session.orgId !== "ruwang" && !isActiveOrg(db, session.orgId)))
    return defaultSession(db);
  const locations = scopedLocations(db, session);
  return {
    ...session,
    locationId:
      !session.locationId || locations.some((l) => l.id === session.locationId)
        ? session.locationId
        : (locations[0]?.id ?? ""),
  };
}
export const statusTone = (status: string): Tone => {
  if (
    [
      "Habis",
      "Ditolak",
      "Ditolak seluruhnya",
      "Dibatalkan",
      "Rusak",
      "Kedaluwarsa",
      "Dinonaktifkan",
    ].includes(status)
  )
    return "danger";
  if (
    [
      "Minimum",
      "Selisih",
      "Selesai dengan selisih",
      "Revisi",
      "Karantina",
      "Menunggu stok",
      "Diterima sebagian",
      "Sebagian",
      "Ditutup sebagian",
      "Menunggu persetujuan",
    ].includes(status)
  )
    return "warning";
  if (["Selesai", "Aktif", "Layak", "Aman", "Terverifikasi", "Diperiksa"].includes(status)) return "success";
  if (["Draft", "Belum dikonfigurasi", "Arsip"].includes(status)) return "neutral";
  return "info";
};

export type Bucket = {
  itemId: string;
  locationId: string;
  lotId: string;
  condition: Condition;
  effective: Condition;
  qty: number;
  code: string;
  expiry: string;
};
export function stockBuckets(db: DB, itemId: string, locationId: string): Bucket[] {
  const byKey = new Map<string, Bucket>();
  const day = isoDay(db.now, tzOf(db, locationId));
  for (const m of db.movements) {
    if (m.itemId !== itemId || m.locationId !== locationId) continue;
    const key = m.lotId + "|" + m.condition;
    let b = byKey.get(key);
    if (!b) {
      const lot = db.lots.find((l) => l.id === m.lotId);
      const effective =
        m.condition === "Layak" && lot?.expiry && lot.expiry <= day ? "Kedaluwarsa" : m.condition;
      b = {
        itemId,
        locationId,
        lotId: m.lotId,
        condition: m.condition,
        effective,
        qty: 0,
        code: lot?.code ?? "",
        expiry: lot?.expiry ?? "",
      };
      byKey.set(key, b);
    }
    b.qty = round(b.qty + m.qty);
  }
  return [...byKey.values()]
    .filter((b) => b.qty > 0)
    .sort((a, b) => (a.expiry || "9999").localeCompare(b.expiry || "9999") || a.code.localeCompare(b.code));
}
export function stockBalance(db: DB, itemId: string, locationId: string) {
  const buckets = stockBuckets(db, itemId, locationId);
  return {
    actual: round(buckets.reduce((sum, b) => sum + b.qty, 0)),
    usable: round(buckets.filter((b) => b.effective === "Layak").reduce((sum, b) => sum + b.qty, 0)),
    buckets,
  };
}
export function alarmSeverity(usable: number, minimum: number | null): "Habis" | "Minimum" | null {
  if (usable <= 0) return "Habis";
  if (minimum !== null && usable <= minimum) return "Minimum";
  return null;
}
export function stockStatus(usable: number, minimum: number | null) {
  return alarmSeverity(usable, minimum) ?? (minimum === null ? "Belum dikonfigurasi" : "Aman");
}
export function transitRemaining(t: Transit) {
  return round(t.sent - t.received - t.returned - t.lost);
}
export function returnShipmentRemaining(shipment: TransferReturn) {
  return round(shipment.qty - shipment.received - (shipment.lost ?? 0));
}
export function returnInTransit(transfer: Transfer, transitId: string) {
  return round(
    (transfer.returnShipments ?? []).reduce(
      (sum, shipment) => sum + (shipment.transitId === transitId ? returnShipmentRemaining(shipment) : 0),
      0,
    ),
  );
}
export function inboundTransferRemaining(transfer: Transfer, transit: Transit) {
  return round(transitRemaining(transit) - returnInTransit(transfer, transit.id));
}
export function receiptRejected(line: ReceiptLine) {
  return round((line.delivered - line.accepted) * line.factor);
}
export function receiptMissing(line: ReceiptLine) {
  return round(Math.max(0, line.expected - line.delivered) * line.factor);
}
export function orderHasOpenExtra(db: DB, poId: string) {
  return db.receipts.some(
    (r) =>
      r.poId === poId &&
      FINAL_RECEIPT.includes(r.status) &&
      r.lines.some((l) => l.extra && receiptRejected(l) > 0 && !l.returnResolved),
  );
}
export function orderLineStats(db: DB, po: Order, line: OrderLine) {
  const shipments = db.shipments
    .filter((s) => s.poId === po.id)
    .flatMap((s) => s.lines.filter((sl) => sl.poLineId === line.id));
  const receipts = db.receipts
    .filter((r) => r.poId === po.id && FINAL_RECEIPT.includes(r.status))
    .flatMap((r) => r.lines.filter((rl) => rl.poLineId === line.id));
  const ordered = baseQty(line);
  const shipped = round(shipments.reduce((s, l) => s + baseQty(l), 0));
  const processed = round(receipts.reduce((s, l) => s + round(l.expected * l.factor), 0));
  const accepted = round(receipts.reduce((s, l) => s + round(l.accepted * l.factor), 0));
  const rejected = round(receipts.reduce((s, l) => s + receiptRejected(l), 0));
  const missing = round(receipts.reduce((s, l) => s + receiptMissing(l), 0));
  const remaining = round(Math.max(0, ordered - accepted - line.cancelled));
  const incoming = round(Math.max(0, shipped - processed));
  return {
    ordered,
    shipped,
    processed,
    accepted,
    rejected,
    missing,
    remaining,
    incoming,
    toShip: round(Math.max(0, remaining - incoming)),
    unresolvedReturn: receipts.some((l) => receiptRejected(l) > 0 && !l.returnResolved),
  };
}
export function shipmentRemaining(db: DB, shipment: Shipment, line: ShipmentLine) {
  const used = db.receipts
    .filter((r) => r.shipmentId === shipment.id && FINAL_RECEIPT.includes(r.status))
    .flatMap((r) => r.lines.filter((l) => l.shipmentLineId === line.id))
    .reduce((n, l) => n + l.expected * l.factor, 0);
  return round(Math.max(0, baseQty(line) - used));
}
export function confirmedIncoming(db: DB, itemId: string, locationId: string) {
  return round(
    db.orders
      .filter(
        (p) =>
          p.locationId === locationId &&
          [
            "Terkonfirmasi",
            "Diproses",
            "Dikirim",
            "Dikirim sebagian",
            "Diterima sebagian",
            "Selisih",
          ].includes(p.status),
      )
      .flatMap((p) =>
        p.lines.filter((l) => l.itemId === itemId).map((l) => orderLineStats(db, p, l).remaining),
      )
      .reduce((a, b) => a + b, 0),
  );
}
export function stockRows(db: DB, session: Session) {
  return db.assignments
    .filter(
      (a) =>
        hasLocation(db, session, a.locationId) &&
        (!session.locationId || a.locationId === session.locationId),
    )
    .flatMap((a) => {
      const item = db.items.find((i) => i.id === a.itemId && i.orgId === session.orgId && i.active);
      if (!item) return [];
      const balance = stockBalance(db, item.id, a.locationId);
      return [
        {
          ...a,
          item,
          ...balance,
          status: stockStatus(balance.usable, a.minimum),
          incoming: confirmedIncoming(db, item.id, a.locationId),
          transit: round(
            db.transit
              .filter(
                (t) =>
                  db.transfers.some((x) => x.id === t.transferId && x.destinationId === a.locationId) &&
                  t.itemId === item.id,
              )
              .reduce(
                (n, t) => n + inboundTransferRemaining(db.transfers.find((x) => x.id === t.transferId)!, t),
                0,
              ),
          ),
        },
      ];
    });
}
export const orderTotal = (p: Pick<Order, "lines" | "shippingCost">) =>
  Math.round(p.lines.reduce((n, l) => n + l.qty * l.price, 0) + p.shippingCost);
export const lockedBy = (db: DB, locationId: string) =>
  db.opname.find((o) => o.locationId === locationId && ACTIVE_OPNAME.includes(o.status));
export const issueVisible = (db: DB, session: Session, issue: Issue, filter = true) =>
  inScope(db, session, issue, filter) &&
  (session.role !== "operations" ||
    (issue.type === "Pemakaian" &&
      (issue.createdBy === session.userId || hasLocation(db, session, issue.destinationId))));
export const orderVisible = (db: DB, session: Session, p: Order, filter = true) =>
  session.role === "supplier"
    ? p.supplierId === session.orgId &&
      !["Draft", "Menunggu persetujuan"].includes(p.status) &&
      Boolean(p.approvedBy)
    : inScope(db, session, p, filter);
export const transferVisible = (db: DB, session: Session, t: Transfer, filter = true) =>
  t.orgId === session.orgId &&
  (hasLocation(db, session, t.locationId) || hasLocation(db, session, t.destinationId)) &&
  (!filter || !session.locationId || [t.locationId, t.destinationId].includes(session.locationId));
export const visibleNotices = (db: DB, session: Session) =>
  db.notices
    .filter(
      (n) =>
        n.orgId === session.orgId &&
        (!n.roles.length || n.roles.includes(session.role)) &&
        (!n.locationId ||
          session.role === "supplier" ||
          session.role === "adminRuwang" ||
          hasLocation(db, session, n.locationId)),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
export function supplierLinks(db: DB, storeId: string) {
  return db.relations
    .filter((r) => r.storeId === storeId && r.status === "Aktif")
    .map((r) => db.organizations.find((o) => o.id === r.supplierId && o.status === "Aktif"))
    .filter((o): o is Organization => Boolean(o));
}
export const alertSuggestion = (db: DB, a: Assignment, usable: number, factor = 1) =>
  a.target == null
    ? null
    : Math.ceil(Math.max(0, a.target - usable - confirmedIncoming(db, a.itemId, a.locationId)) / factor);
