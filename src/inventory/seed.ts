import {
  type DB,
  type Item,
  type Organization,
  type Location,
  type Role,
  type MovementKind,
  type Order,
  type OrderLine,
  type Receipt,
  type Issue,
  type Document,
  type Condition,
  type Shipment,
} from "./domain";
import { id, nextNumber, getLot, syncAlarms, ensureSchedules, notify } from "./core";

const now = "2026-12-30T11:15:00.000Z";
const earlier = "2026-12-01T01:00:00.000Z";
const categories = ["Bahan baku kering", "Bahan segar", "Frozen", "Minuman", "Kemasan", "Operasional"];
const roles: [Role, string][] = [
  ["owner", "Nadia Putri"],
  ["head", "Fajar Nugraha"],
  ["admin", "Alya Pratama"],
  ["warehouse", "Rizky Maulana"],
  ["operations", "Dina Laras"],
  ["finance", "Citra Wulandari"],
];
type Fixture = [
  string,
  string,
  number,
  string,
  string,
  number,
  Item["tracking"],
  number,
  number,
  number,
  string,
  number,
];
const fixtures: Fixture[] = [
  ["rice", "Beras sushi", 0, "kg", "karung", 25, "Kuantitas", 125, 75, 250, "mitra", 325000],
  ["salmon", "Salmon fillet", 1, "kg", "box", 5, "Lot & kedaluwarsa", 0, 5, 20, "nusa", 540000],
  ["nori-sheet", "Nori", 0, "pak", "dus", 10, "Kuantitas", 8, 10, 30, "mitra", 180000],
  ["teriyaki", "Saus teriyaki", 0, "L", "jeriken", 5, "Kuantitas", 2, 5, 20, "mitra", 155000],
  ["tuna", "Tuna fillet", 2, "kg", "box", 5, "Lot & kedaluwarsa", 20, 5, 30, "nusa", 420000],
  ["shrimp", "Udang kupas", 2, "kg", "pak", 2, "Lot & kedaluwarsa", 24, 5, 40, "nusa", 160000],
  ["edamame", "Edamame", 2, "kg", "pak", 1, "Lot & kedaluwarsa", 4, 5, 15, "nusa", 48000],
  ["miso", "Miso paste", 0, "kg", "pak", 1, "Lot & kedaluwarsa", 12, 3, 20, "mitra", 65000],
  ["egg", "Telur ayam", 1, "pcs", "tray", 30, "Lot & kedaluwarsa", 90, 30, 150, "mitra", 63000],
  ["cucumber", "Timun kyuri", 1, "kg", "peti", 5, "Lot", 25, 5, 40, "mitra", 85000],
  ["avocado", "Alpukat", 1, "kg", "peti", 5, "Lot", 18, 5, 30, "mitra", 125000],
  ["flour", "Tepung tempura", 0, "kg", "sak", 10, "Kuantitas", 60, 10, 100, "mitra", 140000],
  ["oil", "Minyak goreng", 0, "L", "jeriken", 5, "Kuantitas", 35, 10, 60, "mitra", 98000],
  ["soy", "Kecap asin", 0, "L", "botol", 1, "Kuantitas", 24, 5, 40, "mitra", 42000],
  ["kraft", "Kemasan kraft", 4, "pcs", "dus", 50, "Kuantitas", 400, 100, 600, "saji", 112500],
  ["cup", "Gelas plastik", 4, "pcs", "pak", 50, "Kuantitas", 320, 100, 500, "saji", 52500],
  ["wasabi", "Wasabi", 0, "kg", "tube", 0.25, "Kuantitas", 6, 1, 10, "mitra", 35000],
  ["ginger", "Jahe sushi", 0, "kg", "pak", 1, "Kuantitas", 15, 3, 20, "mitra", 54000],
  ["vinegar", "Cuka beras", 0, "L", "botol", 1, "Kuantitas", 20, 5, 30, "mitra", 42000],
  ["sugar", "Gula pasir", 0, "kg", "karung", 25, "Kuantitas", 150, 25, 200, "mitra", 400000],
  ["salt", "Garam", 0, "kg", "pak", 1, "Kuantitas", 28, 5, 40, "mitra", 12500],
  ["wakame", "Wakame", 0, "kg", "pak", 1, "Kuantitas", 9, 2, 15, "mitra", 85000],
  ["mayo", "Mayones", 0, "L", "pouch", 1, "Kuantitas", 30, 5, 40, "mitra", 48000],
  ["chopsticks", "Sumpit bambu", 4, "pcs", "dus", 100, "Kuantitas", 1000, 200, 1500, "saji", 70000],
  ["tissue", "Tisu makan", 4, "pcs", "pak", 100, "Kuantitas", 1000, 200, 1500, "saji", 25000],
  ["soap", "Sabun food grade", 5, "L", "jeriken", 5, "Kuantitas", 25, 5, 40, "saji", 105000],
];
export function createDemo(): DB {
  const db: DB = {
    schema: 1,
    now,
    seq: 1000,
    counters: {},
    organizations: [],
    locations: [],
    members: [],
    relations: [],
    items: [],
    assignments: [],
    offers: [],
    offerLinks: [],
    lots: [],
    movements: [],
    receipts: [],
    issues: [],
    transfers: [],
    transit: [],
    opname: [],
    alarms: [],
    orders: [],
    shipments: [],
    adjustments: [],
    notices: [],
    audit: [],
    categories: {},
    units: {},
    noticeSettings: {},
  };
  const addOrg = (
    id: string,
    name: string,
    kind: Organization["kind"],
    city: string,
    contact: string,
    external = false,
  ) => {
    db.organizations.push({
      id,
      name,
      kind,
      city,
      address: "Kawasan bisnis " + city,
      contact,
      email: id + "@contoh.ruwang",
      timezone: "Asia/Jakarta",
      status: "Aktif",
      createdAt: earlier,
      ...(external ? { external: true } : {}),
    });
    db.categories[id] = [...categories];
    db.units[id] = ["kg", "L", "pcs", "pak"];
    db.noticeSettings[id] = true;
  };
  addOrg("nori", "Nori Karya", "store", "Jakarta Selatan", "021 555 0101");
  addOrg("rasa", "Dapur Rasa", "store", "Tangerang Selatan", "021 555 0102");
  addOrg("mitra", "Mitra Pangan", "supplier", "Jakarta Timur", "021 555 0103");
  addOrg("nusa", "Nusa Dingin", "supplier", "Bekasi", "021 555 0104");
  addOrg("saji", "Saji Kemasan", "supplier", "Tangerang", "021 555 0105");
  addOrg("external", "Pasar Segar Jaya", "supplier", "Jakarta Selatan", "021 555 0106", true);
  const loc = (
    id: string,
    orgId: string,
    branch: string,
    name: string,
    kind: Location["kind"],
    stock: boolean,
    addr: string,
  ) =>
    db.locations.push({
      id,
      orgId,
      branch,
      name,
      kind,
      stock,
      active: true,
      address: addr,
      timezone: "Asia/Jakarta",
      opnameTime: "21:00",
    });
  loc("central", "nori", "Pusat", "Gudang Pusat", "Gudang", true, "Jl. Wijaya · Jakarta Selatan");
  loc("cold", "nori", "Pusat", "Cold Storage Pusat", "Cold storage", true, "Jl. Wijaya · Jakarta Selatan");
  loc("senayan", "nori", "Outlet Senayan", "Gudang Senayan", "Gudang", true, "Jl. Asia Afrika · Jakarta");
  loc("kemang", "nori", "Outlet Kemang", "Gudang Kemang", "Gudang", true, "Jl. Kemang Raya · Jakarta");
  loc(
    "kitchen",
    "nori",
    "Outlet Senayan",
    "Dapur Senayan",
    "Tujuan pemakaian",
    false,
    "Jl. Asia Afrika · Jakarta",
  );
  loc(
    "kitchen-kemang",
    "nori",
    "Outlet Kemang",
    "Dapur Kemang",
    "Tujuan pemakaian",
    false,
    "Jl. Kemang Raya · Jakarta",
  );
  loc("rasa-main", "rasa", "Pusat", "Gudang Rasa", "Gudang", true, "Jl. Bintaro · Tangerang Selatan");
  loc(
    "rasa-kitchen",
    "rasa",
    "Pusat",
    "Dapur Rasa",
    "Tujuan pemakaian",
    false,
    "Jl. Bintaro · Tangerang Selatan",
  );
  const member = (id: string, orgId: string, name: string, role: Role, locations: string[]) =>
    db.members.push({
      id,
      orgId,
      name,
      email: id + "@contoh.ruwang",
      role,
      locations,
      status: "Aktif",
      invitedAt: earlier,
    });
  for (const orgId of ["nori", "rasa"])
    for (const [role, name] of roles) {
      const all = db.locations.filter((l) => l.orgId === orgId).map((l) => l.id);
      const limited = orgId === "nori" ? ["central", "senayan", "kitchen"] : all;
      member(
        orgId + "-" + role,
        orgId,
        orgId === "nori" ? name : name.split(" ")[0] + " Rasa",
        role,
        role === "warehouse" || role === "operations" ? limited : all,
      );
    }
  member("mitra-supplier", "mitra", "Bima Setiawan", "supplier", []);
  member("nusa-supplier", "nusa", "Siska Andini", "supplier", []);
  member("saji-supplier", "saji", "Ardi Ramadhan", "supplier", []);
  member("ruwang-admin", "ruwang", "Ruwang Admin", "adminRuwang", []);
  for (const storeId of ["nori", "rasa"])
    for (const supplierId of ["mitra", "nusa", "saji", ...(storeId === "nori" ? ["external"] : [])])
      db.relations.push({
        id: id(db, "rel"),
        storeId,
        supplierId,
        status: "Aktif",
        invitedBy: storeId,
        at: earlier,
        note: "Hubungan pemasok aktif",
      });

  function movement(
    item: Item,
    locationId: string,
    lotId: string,
    qty: number,
    kind: MovementKind,
    doc: { id: string; number: string },
    at: string,
    condition: Condition = "Layak",
    reason = "Data simulasi",
  ) {
    db.movements.push({
      id: id(db, "mov"),
      orgId: item.orgId,
      itemId: item.id,
      locationId,
      lotId,
      condition,
      qty,
      unit: item.unit,
      transactionQty: qty,
      transactionUnit: item.unit,
      factor: 1,
      kind,
      reference: doc.number,
      referenceId: doc.id,
      actor: item.orgId + "-admin",
      at,
      reason,
    });
  }
  function assignment(
    item: Item,
    locationId: string,
    balance: number,
    minimum: number,
    target: number,
    supplierId: string,
  ) {
    db.assignments.push({
      itemId: item.id,
      locationId,
      minimum,
      target,
      supplierId,
      responsible: item.orgId + "-admin",
    });
    if (balance > 0) {
      const lotId = getLot(
        db,
        item,
        locationId,
        item.sku + "-A",
        item.tracking === "Lot & kedaluwarsa" ? "2027-02-15" : "",
      );
      movement(
        item,
        locationId,
        lotId,
        balance,
        "Stok awal",
        { id: "opening-" + locationId, number: "OPEN-202612-" + locationId.toUpperCase() },
        earlier,
      );
    }
  }
  for (const [index, f] of fixtures.entries()) {
    const [slug, name, cat, unit, pack, factor, tracking, balance, min, target, supplier, price] = f;
    const item: Item = {
      id: slug,
      orgId: "nori",
      sku: "NR-" + String(index + 1).padStart(3, "0"),
      name,
      category: categories[cat],
      unit,
      pack,
      factor,
      tracking,
      image: index < 16 ? index : undefined,
      active: true,
      description: "Bahan operasional Nori Karya.",
    };
    db.items.push(item);
    assignment(item, "central", balance, min, target, supplier);
    if (index < 8 || [14, 15, 23, 24].includes(index)) {
      const small = Math.max(Math.ceil(min * 1.3), Math.ceil(balance / 3), 1);
      assignment(
        item,
        "senayan",
        small,
        Math.max(1, Math.floor(min / 3)),
        Math.max(small + 5, Math.ceil(target / 3)),
        supplier,
      );
    }
    if ([0, 1, 2, 3, 14, 23].includes(index))
      assignment(
        item,
        "kemang",
        Math.max(5, Math.ceil(balance / 4)),
        Math.min(4, Math.max(1, Math.floor(min / 4))),
        Math.max(12, Math.floor(target / 4)),
        supplier,
      );
    if ([1, 4, 5, 6].includes(index))
      assignment(item, "cold", Math.max(10, balance), Math.max(3, min), Math.max(25, target), supplier);
    const offer = {
      id: "offer-" + slug,
      supplierId: supplier,
      sku: "SP-" + String(index + 1).padStart(3, "0"),
      name,
      unit,
      pack,
      factor,
      price,
      leadDays: supplier === "nusa" ? 1 : 2,
      active: true,
    };
    db.offers.push(offer);
    db.offerLinks.push({
      id: id(db, "link"),
      storeId: "nori",
      offerId: offer.id,
      itemId: item.id,
      verified: true,
    });
    if ([0, 1, 2, 3, 8, 9, 11, 12, 14, 15, 19, 23, 24].includes(index)) {
      const other = {
        ...item,
        id: "rasa-" + slug,
        orgId: "rasa",
        sku: "DR-" + String(index + 1).padStart(3, "0"),
        description: "Bahan operasional Dapur Rasa.",
      };
      db.items.push(other);
      assignment(
        other,
        "rasa-main",
        Math.max(10, Math.ceil(balance / 2)),
        Math.max(1, Math.floor(min / 2)),
        Math.max(20, Math.ceil(target / 2)),
        supplier,
      );
      db.offerLinks.push({
        id: id(db, "link"),
        storeId: "rasa",
        offerId: offer.id,
        itemId: other.id,
        verified: true,
      });
    }
  }
  const salmon = db.items.find((i) => i.id === "salmon")!;
  const expired = getLot(db, salmon, "central", "SLM-EXP-2612", "2026-12-29");
  movement(
    salmon,
    "central",
    expired,
    4,
    "Stok awal",
    { id: "opening-central", number: "OPEN-202612-CENTRAL" },
    earlier,
  );
  const tuna = db.items.find((i) => i.id === "tuna")!;
  const quarantine = getLot(db, tuna, "central", "TUN-QC-2612", "2027-01-10");
  movement(
    tuna,
    "central",
    quarantine,
    3,
    "Stok awal",
    { id: "opening-central", number: "OPEN-202612-CENTRAL" },
    earlier,
    "Karantina",
  );

  function historicalDoc(prefix: string, orgId: string, locId: string, at: string): Document {
    const number = nextNumber(db, prefix, orgId, locId);
    return {
      id: id(db, prefix.toLowerCase()),
      number,
      orgId,
      locationId: locId,
      createdAt: at,
      updatedAt: at,
      createdBy: orgId + "-admin",
      notes: "Riwayat transaksi simulasi",
      attachments: [],
      history: [
        { at, actor: orgId + "-admin", label: "Dibuat" },
        { at, actor: orgId + "-admin", label: "Selesai" },
      ],
    };
  }
  const ins = [4, 3, 5, 6, 4, 5, 6],
    outs = [3, 4, 5, 4, 6, 5, 9];
  const chop = db.items.find((i) => i.id === "chopsticks")!,
    tissue = db.items.find((i) => i.id === "tissue")!;
  for (let day = 0; day < 7; day++) {
    for (let j = 0; j < ins[day]; j++) {
      const at = new Date(
        Date.UTC(2026, 11, 24 + day, day === 6 && j === 5 ? 10 : 1 + j, day === 6 && j === 5 ? 45 : 5),
      ).toISOString();
      const doc = historicalDoc("IN", "nori", "central", at);
      const item = j % 2 ? tissue : chop;
      const d: Receipt = {
        ...doc,
        supplierId: "saji",
        poId: "",
        shipmentId: "",
        deliveryRef: "SJ-SK-" + (24 + day) + "-" + (j + 1),
        externalRef: "EXT-" + doc.number,
        status: "Selesai",
        validatedBy: "nori-admin",
        lines: [
          {
            id: id(db, "inl"),
            itemId: item.id,
            unit: "pcs",
            factor: 1,
            qty: 10,
            expected: 10,
            delivered: 10,
            accepted: 10,
            lotCode: "",
            expiry: "",
            reason: "",
            returnResolved: true,
          },
        ],
      };
      db.receipts.push(d);
      movement(item, "central", "", 10, "Penerimaan", d, at);
    }
    for (let j = 0; j < outs[day]; j++) {
      const at = new Date(Date.UTC(2026, 11, 24 + day, 2 + j, 25)).toISOString();
      const doc = historicalDoc("OUT", "nori", "central", at);
      const item = j % 2 ? tissue : chop;
      const d: Issue = {
        ...doc,
        destinationId: "kitchen",
        recipient: "Dapur Senayan",
        type: "Pemakaian",
        receiptId: "",
        reason: "Kebutuhan pelayanan",
        status: "Selesai",
        validatedBy: "nori-admin",
        handoverBy: "nori-operations",
        lines: [
          {
            id: id(db, "outl"),
            itemId: item.id,
            unit: "pcs",
            factor: 1,
            qty: 10,
            planned: 0,
            posted: 10,
            lotId: "",
            condition: "Layak",
          },
        ],
      };
      db.issues.push(d);
      movement(item, "central", "", -10, "Pengeluaran", d, at);
    }
  }
  function po(
    orgId: string,
    locId: string,
    supplierId: string,
    itemId: string,
    qty: number,
    status: Order["status"],
    offset: number,
  ) {
    const item = db.items.find((i) => i.id === itemId)!;
    const offer = db.offers.find((o) => o.supplierId === supplierId && o.name === item.name);
    const line: OrderLine = {
      id: id(db, "pol"),
      itemId,
      sku: item.sku,
      name: item.name,
      baseUnit: item.unit,
      unit: item.pack,
      factor: item.factor,
      qty,
      price: offer?.price ?? 100000,
      cancelled: 0,
    };
    const at = new Date(Date.parse(now) - offset * 3600000).toISOString();
    const d: Order = {
      ...historicalDoc("PO", orgId, locId, at),
      history: [
        { at, actor: orgId + "-admin", label: "Dibuat" },
        { at, actor: orgId + "-head", label: status },
      ],
      supplierId,
      status,
      lines: [line],
      expectedDate: "2026-12-31",
      shippingCost: 0,
      alarmIds: [],
      version: 1,
      externalRef: "",
      approvedBy: status === "Menunggu persetujuan" ? undefined : orgId + "-head",
    };
    db.orders.push(d);
    return d;
  }
  po("nori", "central", "saji", "kraft", 4, "Terkonfirmasi", 48);
  po("nori", "central", "mitra", "nori-sheet", 2, "Menunggu persetujuan", 28);
  const shipmentOrder = po("nori", "central", "nusa", "tuna", 2, "Dikirim", 18);
  const shipment: Shipment = {
    id: id(db, "sh"),
    number: nextNumber(db, "SJ", "nusa"),
    poId: shipmentOrder.id,
    supplierId: "nusa",
    locationId: "central",
    shippedAt: new Date(Date.parse(now) - 12 * 3600000).toISOString(),
    eta: "2026-12-30",
    deliveryRef: "SJ-ND-261230",
    notes: "Pengiriman terjadwal",
    actor: "nusa-supplier",
    lines: shipmentOrder.lines.map((l) => ({
      id: id(db, "shl"),
      poLineId: l.id,
      itemId: l.itemId,
      qty: l.qty,
      unit: l.unit,
      factor: l.factor,
    })),
  };
  db.shipments.push(shipment);
  const sent = po("nori", "central", "mitra", "teriyaki", 2, "Menunggu supplier", 5);
  po("rasa", "rasa-main", "mitra", "rasa-rice", 2, "Menunggu supplier", 3);
  notify(
    db,
    "mitra",
    "Pesanan pembelian baru",
    sent.number + " · Nori Karya",
    "info",
    "orders",
    sent.id,
    "",
    ["supplier"],
  );
  notify(
    db,
    "nori",
    "Pengiriman dijadwalkan",
    shipmentOrder.number + " · Nusa Dingin",
    "info",
    "receipts",
    shipment.id,
    "central",
    ["owner", "admin", "warehouse"],
  );
  syncAlarms(db);
  ensureSchedules(db);
  return db;
}
