import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const { createDemo } = require("../output/qa-model/seed.js");
const { applyTransaction, changeClock } = require("../output/qa-model/core.js");
const {
  stockBalance,
  orderLineStats,
  orderVisible,
  issueVisible,
  scopedLocations,
  stockRows,
  transitRemaining,
  lockedBy,
  confirmedIncoming,
} = require("../output/qa-model/domain.js");
const {
  saveIssue,
  prepareIssue,
  issueAction,
  saveReceipt,
  receiptAction,
  resolveReturn,
} = require("../output/qa-model/operations-model.js");
const {
  saveOrder,
  decideOrder,
  supplierResponse,
  shipOrder,
  receiptFromShipment,
  requestClosure,
  respondClosure,
  approveClosure,
  cancelOrder,
} = require("../output/qa-model/procurement-model.js");
const {
  saveTransfer,
  dispatchTransfer,
  receiveTransfer,
  resolveTransit,
  approveTransitLoss,
} = require("../output/qa-model/transfer-model.js");
const { startOpname, saveCounts, verifyOpname, opnameAction } = require("../output/qa-model/opname-model.js");
const {
  saveItem,
  assignItem,
  createAdjustment,
  decideAdjustment,
  changeCondition,
  inviteRelation,
  relationStatus,
  organizationStatus,
  saveOrganization,
  saveMember,
  memberStatus,
  saveLocation,
  saveOffer,
  mapOffer,
} = require("../output/qa-model/master.js");

function scenario() {
  let db = createDemo();
  const role = (role, orgId = "nori", locationId = "central") => ({
    role,
    orgId,
    userId: orgId === "ruwang" ? "ruwang-admin" : orgId + "-" + role,
    locationId,
  });
  return {
    get db() {
      return db;
    },
    step(session, change) {
      const { draft, value } = applyTransaction(db, session, change);
      db = draft;
      return value;
    },
    admin: role("admin"),
    owner: role("owner"),
    staff: role("warehouse"),
    head: role("head"),
    operations: role("operations"),
    supplier: role("supplier", "mitra", ""),
    platform: role("adminRuwang", "ruwang", ""),
    role,
    balance(item = "rice", loc = "central") {
      return stockBalance(db, item, loc).usable;
    },
    get activeRice() {
      return db.alarms.filter(
        (a) => a.itemId === "rice" && a.locationId === "central" && a.status !== "Selesai",
      );
    },
  };
}

const itemLine = (itemId, qty, unit = "kg", factor = 1) => ({ id: "", itemId, qty, unit, factor });
function requestIssue(f, item, qty, submit = true) {
  return f.step(f.operations, (db, s) =>
    saveIssue(
      db,
      s,
      {
        locationId: "central",
        destinationId: "kitchen",
        recipient: "Dapur Senayan",
        type: "Pemakaian",
        receiptId: "",
        reason: "Kebutuhan dapur",
        notes: "",
        attachments: [],
        lines: [{ ...itemLine(item, qty), lotId: "", condition: "Layak", planned: 0, posted: 0 }],
      },
      submit,
    ),
  );
}
function prepareAndHandover(f, issue, qty, reason = "", lot = "") {
  f.step(f.staff, (db, s) =>
    prepareIssue(db, s, issue.id, { [issue.lines[0].id]: { qty, lotId: lot } }, reason),
  );
  f.step(f.operations, (db, s) => issueAction(db, s, issue.id, "handover"));
}
function takeFromStock(f, item, qty) {
  const issue = requestIssue(f, item, qty);
  prepareAndHandover(f, issue, qty);
  f.step(f.admin, (db, s) => issueAction(db, s, issue.id, "finalize"));
  return issue;
}
function order(f, qty = 7, submit = true, alarmIds = []) {
  return f.step(f.admin, (db, s) =>
    saveOrder(
      db,
      s,
      {
        locationId: "central",
        supplierId: "mitra",
        expectedDate: "2026-12-31",
        shippingCost: 0,
        notes: "",
        alarmIds,
        lines: [{ ...itemLine("rice", qty, "karung", 25), price: 325_000 }],
      },
      submit,
    ),
  );
}
function approveAndConfirm(f, po) {
  f.step(f.head, (db, s) => decideOrder(db, s, po.id, "approve"));
  f.step(f.supplier, (db, s) => supplierResponse(db, s, po.id, "confirm"));
}
function ship(f, po, qty, ref) {
  return f.step(f.supplier, (db, s) =>
    shipOrder(db, s, {
      poId: po.id,
      deliveryRef: ref,
      eta: "2026-12-31",
      notes: "",
      quantities: { [po.lines[0].id]: qty },
    }),
  );
}
function receiveShipment(f, shipment, accepted, returnResolved) {
  const lines = receiptFromShipment(f.db, shipment);
  const receipt = f.step(f.staff, (db, s) =>
    saveReceipt(
      db,
      s,
      {
        locationId: "central",
        supplierId: shipment.supplierId,
        poId: shipment.poId,
        shipmentId: shipment.id,
        deliveryRef: shipment.deliveryRef,
        externalRef: "",
        notes: "",
        attachments: ["berita-acara.pdf"],
        lines: lines.map((l) => ({
          ...l,
          accepted,
          reason: l.delivered === accepted ? "" : "Kemasan rusak",
          returnResolved,
        })),
      },
      true,
    ),
  );
  f.step(f.admin, (db, s) => receiptAction(db, s, receipt.id, "finalize"));
  return receipt.id;
}
function manualReceipt(f, accepted, delivered, ref) {
  const receipt = f.step(f.admin, (db, s) =>
    saveReceipt(
      db,
      s,
      {
        locationId: "central",
        supplierId: "external",
        poId: "",
        shipmentId: "",
        deliveryRef: ref,
        externalRef: "NOTA-" + ref,
        notes: "Pembelian langsung",
        attachments: ["nota.pdf"],
        lines: [
          {
            ...itemLine("rice", delivered),
            expected: delivered,
            delivered,
            accepted,
            lotCode: "",
            expiry: "",
            reason: "Hasil inspeksi gudang",
            returnResolved: true,
          },
        ],
      },
      true,
    ),
  );
  f.step(f.admin, (db, s) => receiptAction(db, s, receipt.id, "finalize"));
  return f.db.receipts.find((r) => r.id === receipt.id);
}
function partialScenario() {
  const f = scenario();
  takeFromStock(f, "rice", 50);
  const alarm = f.activeRice[0];
  const po = order(f, 7, true, [alarm.id]);
  approveAndConfirm(f, po);
  const shipment = ship(f, po, 7, "QA-RICE-01");
  const receiptId = receiveShipment(f, shipment, 6, false);
  return { f, po, receiptId, alarm };
}

test("QA-01 · pengeluaran 50 kg membuka satu alarm tepat di 75 kg setelah finalisasi", () => {
  const f = scenario();
  assert.equal(f.balance(), 125);
  assert.equal(f.activeRice.length, 0);
  const issue = requestIssue(f, "rice", 50);
  assert.equal(f.balance(), 125);
  prepareAndHandover(f, issue, 50);
  assert.equal(f.balance(), 125);
  f.step(f.admin, (d, s) => issueAction(d, s, issue.id, "finalize"));
  assert.equal(f.balance(), 75);
  assert.deepEqual(
    f.activeRice.map((a) => a.severity),
    ["Minimum"],
  );
  assert.equal(f.db.movements.find((m) => m.referenceId === issue.id).qty, -50);
});

test("QA-02 · PO 7 × 25 kg melewati approval, konfirmasi dan pengiriman tanpa menambah saldo", () => {
  const f = scenario();
  takeFromStock(f, "rice", 50);
  const po = order(f, 7, true, [f.activeRice[0].id]);
  assert.equal(orderVisible(f.db, f.supplier, po), false);
  approveAndConfirm(f, po);
  ship(f, po, 7, "QA-NO-POST");
  const p = f.db.orders.find((p) => p.id === po.id);
  assert.equal(p.status, "Dikirim");
  assert.equal(orderVisible(f.db, f.supplier, p), true);
  assert.equal(confirmedIncoming(f.db, "rice", "central"), 175);
  assert.equal(f.balance(), 75);
  assert.equal(
    f.db.movements.some((m) => m.referenceId === po.id),
    false,
  );
});

test("QA-03 · enam karung lolos QC, satu rusak, saldo 225 kg dan sisa PO 25 kg", () => {
  const { f, po, receiptId, alarm } = partialScenario();
  assert.equal(f.balance(), 225);
  const receipt = f.db.receipts.find((r) => r.id === receiptId);
  assert.equal(receipt.status, "Selesai dengan selisih");
  assert.equal(f.db.movements.find((m) => m.referenceId === receiptId).qty, 150);
  assert.equal(f.db.alarms.find((a) => a.id === alarm.id).status, "Selesai");
  assert.equal(f.activeRice.length, 0);
  assert.equal(orderLineStats(f.db, po, po.lines[0]).remaining, 25);
  assert.equal(f.db.orders.find((p) => p.id === po.id).status, "Selisih");
});

test("QA-04 · pengganti menyelesaikan PO setelah retur disahkan, alternatif menutup sisa", () => {
  const { f, po, receiptId } = partialScenario();
  receiveShipment(f, ship(f, po, 1, "QA-RICE-02"), 1, true);
  assert.equal(f.balance(), 250);
  assert.equal(f.db.orders.find((p) => p.id === po.id).status, "Selisih");
  const lineId = f.db.receipts.find((r) => r.id === receiptId).lines[0].id;
  f.step(f.admin, (d, s) => resolveReturn(d, s, receiptId, lineId, "Bukti pengembalian supplier"));
  assert.equal(f.db.orders.find((p) => p.id === po.id).status, "Selesai");

  const alt = partialScenario();
  const other = alt.f;
  const receipt = other.db.receipts.find((r) => r.id === alt.receiptId);
  other.step(other.admin, (d, s) =>
    resolveReturn(d, s, receipt.id, receipt.lines[0].id, "Sudah dikembalikan"),
  );
  other.step(other.admin, (d, s) => requestClosure(d, s, alt.po.id, "Sisa tidak diperlukan"));
  other.step(other.supplier, (d, s) => respondClosure(d, s, alt.po.id, true));
  other.step(other.head, (d, s) => approveClosure(d, s, alt.po.id, true));
  assert.equal(other.db.orders.find((p) => p.id === alt.po.id).status, "Ditutup sebagian");
  assert.equal(other.balance(), 225);
});

test("QA-05 · opname 250 → 247 mengunci posting hingga disetujui, kemudian membuka lokasi", () => {
  const { f, po, receiptId } = partialScenario();
  const lineId = f.db.receipts.find((r) => r.id === receiptId).lines[0].id;
  f.step(f.admin, (d, s) => resolveReturn(d, s, receiptId, lineId, "Retur"));
  receiveShipment(f, ship(f, po, 1, "QA-SO-SUPPLY"), 1, true);
  const so = f.db.opname.find((o) => o.locationId === "central");
  f.step(f.admin, (d, s) => startOpname(d, s, so.id));
  assert.equal(lockedBy(f.db, "central").id, so.id);
  const issue = requestIssue(f, "rice", 1);
  prepareAndHandover(f, issue, 1);
  assert.throws(() => f.step(f.admin, (d, s) => issueAction(d, s, issue.id, "finalize")), /Lokasi terkunci/);
  assert.equal(f.balance(), 250);
  const counts = f.db.opname
    .find((o) => o.id === so.id)
    .lines.map((l) => ({
      id: l.id,
      count: l.itemId === "rice" ? 247 : l.snapshot,
      reason: l.itemId === "rice" ? "Selisih timbang" : "",
    }));
  f.step(f.staff, (d, s) => saveCounts(d, s, so.id, counts, true));
  f.step(f.admin, (d, s) => verifyOpname(d, s, so.id, {}));
  assert.equal(f.balance(), 250);
  assert.throws(() => f.step(f.staff, (d, s) => opnameAction(d, s, so.id, "approve")), /izin/);
  f.step(f.head, (d, s) => opnameAction(d, s, so.id, "approve"));
  assert.equal(f.balance(), 247);
  assert.equal(lockedBy(f.db, "central"), undefined);
  assert.equal(f.db.movements.find((m) => m.referenceId === so.id).qty, -3);
  assert.equal(f.db.opname.find((o) => o.id === so.id).status, "Selesai");
});

test("QA-06 · transfer 20 kg, terima 18 kg, sisa 2 kg direkonsiliasi", () => {
  const f = scenario();
  const before = f.balance("rice", "senayan");
  const transfer = f.step(f.admin, (d, s) =>
    saveTransfer(
      d,
      s,
      {
        locationId: "central",
        destinationId: "senayan",
        reason: "Kebutuhan outlet",
        notes: "",
        attachments: [],
        lines: [{ ...itemLine("rice", 20), lotId: "", sent: 0, cancelled: 0 }],
      },
      true,
    ),
  );
  f.step(f.admin, (d, s) => dispatchTransfer(d, s, transfer.id, { [transfer.lines[0].id]: 20 }));
  const transit = f.db.transit.find((t) => t.transferId === transfer.id);
  assert.equal(f.balance(), 105);
  assert.equal(f.balance("rice", "senayan"), before);
  assert.equal(transitRemaining(transit), 20);
  f.step(f.admin, (d, s) => receiveTransfer(d, s, transfer.id, { [transit.id]: 18 }, "Selisih timbang"));
  assert.equal(f.balance("rice", "senayan"), before + 18);
  assert.equal(transitRemaining(f.db.transit.find((t) => t.id === transit.id)), 2);
  f.step(f.admin, (d, s) =>
    resolveTransit(d, s, transfer.id, "requestLoss", { [transit.id]: 2 }, "Kehilangan berita acara BA-006"),
  );
  f.step(f.head, (d, s) => approveTransitLoss(d, s, transfer.id, true));
  assert.equal(f.db.transfers.find((t) => t.id === transfer.id).status, "Selesai");
  assert.equal(transitRemaining(f.db.transit.find((t) => t.id === transit.id)), 0);
});

test("QA-07 · saldo 4 kg tidak dapat dipenuhi 6 kg, opsi sebagian valid", () => {
  const f = scenario();
  const issue = requestIssue(f, "edamame", 6);
  assert.equal(f.balance("edamame"), 4);
  assert.throws(() => prepareAndHandover(f, issue, 6), /hanya 4 kg/);
  assert.equal(f.balance("edamame"), 4);
  prepareAndHandover(f, issue, 4, "Disepakati 4 kg");
  f.step(f.admin, (d, s) => issueAction(d, s, issue.id, "finalize"));
  assert.equal(f.balance("edamame"), 0);
  assert.equal(f.db.issues.find((x) => x.id === issue.id).status, "Sebagian");
  f.step(f.admin, (d, s) => issueAction(d, s, issue.id, "close", "Sisa tidak diperlukan"));
  assert.equal(f.db.issues.find((x) => x.id === issue.id).closedReason, "Sisa tidak diperlukan");
});

test("QA-08 · penolakan 100% menyimpan bukti tanpa mutasi, manual eksternal valid dapat diposting", () => {
  const f = scenario();
  const rejected = manualReceipt(f, 0, 25, "QA-REJECT");
  assert.equal(rejected.status, "Ditolak seluruhnya");
  assert.deepEqual(rejected.attachments, ["nota.pdf"]);
  assert.equal(f.balance(), 125);
  assert.equal(f.db.movements.filter((m) => m.referenceId === rejected.id).length, 0);
  const accepted = manualReceipt(f, 10, 10, "QA-EXTERNAL");
  assert.equal(accepted.status, "Selesai");
  assert.equal(f.balance(), 135);
});

test("QA-09 · alarm 3 → 2 → 1 karung tetap satu, eskalasi ketika habis dan buka ulang setelah pulih", () => {
  const f = scenario();
  takeFromStock(f, "rice", 50);
  const first = f.activeRice[0].id;
  for (const balance of [50, 25, 0]) {
    takeFromStock(f, "rice", 25);
    assert.equal(f.balance(), balance);
    assert.deepEqual(
      f.activeRice.map((a) => a.id),
      [first],
    );
  }
  assert.equal(f.activeRice[0].severity, "Habis");
  const triggered = f.db.notices.filter((n) => n.entityId === first && n.tone !== "success");
  assert.equal(triggered.length, 2);
  manualReceipt(f, 100, 100, "QA-RESTOCK");
  assert.equal(f.activeRice.length, 0);
  takeFromStock(f, "rice", 25);
  assert.equal(f.activeRice.length, 1);
  assert.notEqual(f.activeRice[0].id, first);
});

test("QA-10 · peran, lokasi, tenant dan visibilitas order dibatasi", () => {
  const f = scenario();
  assert(!scopedLocations(f.db, f.staff).some((l) => l.id === "kemang"));
  assert(stockRows(f.db, { ...f.staff, locationId: "" }).every((r) => r.item.orgId === "nori"));
  const po = order(f, 1, true);
  assert.throws(() => f.step(f.staff, (d, s) => decideOrder(d, s, po.id, "approve")), /izin/);
  assert.throws(
    () => f.step(f.role("head", "rasa", "rasa-main"), (d, s) => decideOrder(d, s, po.id, "approve")),
    /cakupan/,
  );
  approveAndConfirm(f, po);
  assert(
    orderVisible(
      f.db,
      f.supplier,
      f.db.orders.find((p) => p.id === po.id),
    ),
  );
  assert(
    !orderVisible(
      f.db,
      f.role("supplier", "nusa", ""),
      f.db.orders.find((p) => p.id === po.id),
    ),
  );
  const issue = requestIssue(f, "rice", 1);
  assert(!issueVisible(f.db, f.role("operations", "rasa", "rasa-main"), issue));
});

test("QA-11 · konversi karung tercatat dan lot kedaluwarsa tidak dapat dipakai", () => {
  const { f, po, receiptId } = partialScenario();
  const movement = f.db.movements.find((m) => m.referenceId === receiptId);
  assert.deepEqual(
    [movement.transactionQty, movement.transactionUnit, movement.factor, movement.qty, movement.unit],
    [6, "karung", 25, 150, "kg"],
  );
  assert.equal(orderLineStats(f.db, po, po.lines[0]).ordered, 175);
  assert.equal(stockBalance(f.db, "salmon", "central").actual, 4);
  const issue = requestIssue(f, "salmon", 1);
  assert.throws(() => prepareAndHandover(f, issue, 1), /hanya 0 kg/);
  f.step(f.admin, (d, s) => changeClock(d, s, "2027-02-15"));
  assert.equal(f.balance("edamame"), 0);
  assert.equal(stockBalance(f.db, "edamame", "central").actual, 4);
  assert.equal(
    f.db.alarms.find((a) => a.itemId === "edamame" && a.locationId === "central").severity,
    "Habis",
  );
});

test("QA-12 · revisi PO, penolakan, hitung ulang, draft dan finalisasi ganda", () => {
  const f = scenario();
  const po = order(f, 2);
  f.step(f.head, (d, s) => decideOrder(d, s, po.id, "approve"));
  f.step(f.supplier, (d, s) =>
    supplierResponse(d, s, po.id, "propose", "", {
      lines: po.lines.map((l) => ({ ...l, qty: 3, price: 335_000 })),
      expectedDate: "2027-01-02",
      shippingCost: 15_000,
      reason: "Kemasan tersedia",
      proposedAt: f.db.now,
    }),
  );
  assert.equal(f.db.orders.find((p) => p.id === po.id).status, "Revisi");
  f.step(f.head, (d, s) => decideOrder(d, s, po.id, "approve"));
  const revised = f.db.orders.find((p) => p.id === po.id);
  assert.deepEqual(
    revised.versions.map((v) => v.lines[0].qty),
    [2, 3],
  );
  f.step(f.supplier, (d, s) => supplierResponse(d, s, po.id, "reject", "Kuota pengiriman"));
  assert.equal(f.db.orders.find((p) => p.id === po.id).status, "Ditolak");
  const draft = order(f, 1, false);
  f.step(f.admin, (d, s) => cancelOrder(d, s, draft.id, "Tidak jadi dipesan"));
  assert.equal(f.db.orders.find((p) => p.id === draft.id).status, "Dibatalkan");
  assert(
    !orderVisible(
      f.db,
      f.supplier,
      f.db.orders.find((p) => p.id === draft.id),
    ),
  );

  const so = f.db.opname.find((o) => o.locationId === "central");
  f.step(f.admin, (d, s) => startOpname(d, s, so.id));
  const counts = f.db.opname
    .find((o) => o.id === so.id)
    .lines.map((l) => ({ id: l.id, count: l.snapshot, reason: "" }));
  f.step(f.staff, (d, s) => saveCounts(d, s, so.id, counts, true));
  f.step(f.head, (d, s) => opnameAction(d, s, so.id, "recount", "Cek fisik ulang"));
  assert.equal(lockedBy(f.db, "central").status, "Revisi");
  f.step(f.head, (d, s) => opnameAction(d, s, so.id, "cancel", "Jadwalkan kembali"));
  assert.equal(lockedBy(f.db, "central"), undefined);
  const issue = takeFromStock(f, "rice", 5);
  assert.throws(() => f.step(f.admin, (d, s) => issueAction(d, s, issue.id, "finalize")), /sudah diposting/);
  assert.equal(f.db.movements.filter((m) => m.referenceId === issue.id).length, 1);
  assert.equal(f.balance(), 120);
});

test("Onboarding, relasi dua pihak, pemetaan penawaran, saldo awal dan kondisi stok", () => {
  const f = scenario();
  const newStore = f.step(f.platform, (d, s) =>
    saveOrganization(d, s, {
      name: "Ruang Dapur",
      kind: "store",
      city: "Jakarta",
      address: "Jl. Raya",
      contact: "021 555 0110",
      email: "dapur@contoh.ruwang",
      timezone: "Asia/Jakarta",
    }),
  );
  const owner = f.step(f.platform, (d, s) =>
    saveMember(
      d,
      s,
      { name: "Rini", email: "rini@contoh.ruwang", role: "owner", locations: [] },
      undefined,
      newStore.id,
    ),
  );
  f.step(f.platform, (d, s) => memberStatus(d, s, owner.id, "Aktif"));
  f.step(f.platform, (d, s) => organizationStatus(d, s, newStore.id, "Aktif"));
  const actor = { orgId: newStore.id, userId: owner.id, role: "owner", locationId: "" };
  const location = f.step(actor, (d, s) =>
    saveLocation(d, s, {
      branch: "Utama",
      name: "Gudang Utama",
      kind: "Gudang",
      stock: true,
      address: "",
      timezone: "Asia/Jakarta",
      opnameTime: "21:00",
    }),
  );
  const relation = f.step(actor, (d, s) => inviteRelation(d, s, newStore.id, "mitra", "Kemitraan baru"));
  assert.equal(relation.status, "Diundang");
  assert.throws(() => f.step(actor, (d, s) => relationStatus(d, s, relation.id, "Aktif")), /pihak penerima/);
  f.step(f.supplier, (d, s) => relationStatus(d, s, relation.id, "Aktif"));
  const item = f.step(actor, (d, s) =>
    saveItem(d, s, {
      sku: "RD-001",
      name: "Beras pulen",
      category: "Bahan baku kering",
      unit: "kg",
      pack: "karung",
      factor: 25,
      tracking: "Kuantitas",
      description: "",
    }),
  );
  f.step(actor, (d, s) =>
    assignItem(d, s, {
      itemId: item.id,
      locationId: location.id,
      minimum: 75,
      target: 250,
      supplierId: "mitra",
      responsible: owner.id,
    }),
  );
  const offer = f.step(f.supplier, (d, s) =>
    saveOffer(d, s, {
      sku: "QA-FA",
      name: "Beras pulen",
      unit: "kg",
      pack: "karung",
      factor: 25,
      price: 330_000,
      leadDays: 2,
    }),
  );
  f.step(actor, (d, s) => mapOffer(d, s, offer.id, item.id));
  const adjustment = f.step(actor, (d, s) =>
    createAdjustment(d, s, {
      locationId: location.id,
      type: "Stok awal",
      itemId: item.id,
      qty: 125,
      lotId: "",
      lotCode: "",
      expiry: "",
      condition: "Layak",
      reason: "Saldo pembukaan",
      reference: "",
    }),
  );
  assert.equal(f.balance(item.id, location.id), 0);
  f.step(actor, (d, s) => decideAdjustment(d, s, adjustment.id, true));
  assert.equal(f.balance(item.id, location.id), 125);
  f.step(actor, (d, s) =>
    changeCondition(d, s, {
      locationId: location.id,
      itemId: item.id,
      lotId: "",
      from: "Layak",
      to: "Karantina",
      qty: 50,
      reason: "Pemeriksaan",
      proof: "QA-BA",
    }),
  );
  assert.equal(stockBalance(f.db, item.id, location.id).actual, 125);
  assert.equal(f.balance(item.id, location.id), 75);
});

test("Audit REC-02 · satu surat jalan dibagi per lot, barang tambahan masuk retur tanpa stok", () => {
  const f = scenario();
  const shipment = f.db.shipments.find((sh) => sh.supplierId === "nusa");
  const po = f.db.orders.find((p) => p.id === shipment.poId);
  const [line] = receiptFromShipment(f.db, shipment);
  const fromLot = (lotCode, qty) => ({
    ...line,
    lotCode,
    expiry: "2027-04-10",
    qty,
    expected: qty,
    delivered: qty,
    accepted: qty,
  });
  const extra = {
    ...itemLine("rice", 0),
    expected: 0,
    delivered: 2,
    accepted: 0,
    extra: true,
    lotCode: "",
    expiry: "",
    returnResolved: false,
    reason: "Ditemukan di luar surat jalan",
  };
  const input = {
    locationId: "central",
    supplierId: shipment.supplierId,
    poId: po.id,
    shipmentId: shipment.id,
    deliveryRef: shipment.deliveryRef,
    externalRef: "",
    notes: "",
    attachments: [],
    lines: [fromLot("TUN-QA-A", 1), fromLot("TUN-QA-B", 1), extra],
  };
  const before = f.balance("tuna");
  assert.throws(
    () =>
      f.step(f.staff, (d, s) =>
        saveReceipt(d, s, { ...input, lines: [fromLot("TUN-QA-A", 1), fromLot("TUN-QA-B", 2)] }, true),
      ),
    /seluruh lot/,
  );
  assert.throws(
    () =>
      f.step(f.staff, (d, s) =>
        saveReceipt(d, s, { ...input, lines: [...input.lines.slice(0, 2), { ...extra, accepted: 1 }] }, true),
      ),
    /di luar surat jalan/,
  );
  const receipt = f.step(f.staff, (d, s) => saveReceipt(d, s, input, true));
  f.step(f.admin, (d, s) => receiptAction(d, s, receipt.id, "finalize"));
  assert.equal(f.balance("tuna"), before + 10);
  assert.equal(f.balance(), 125);
  assert.equal(f.db.movements.filter((m) => m.referenceId === receipt.id).length, 2);
  assert.equal(f.db.orders.find((p) => p.id === po.id).status, "Selisih");
  const saved = f.db.receipts.find((r) => r.id === receipt.id);
  assert.equal(saved.status, "Selesai dengan selisih");
  const extraSaved = saved.lines.find((l) => l.extra);
  f.step(f.admin, (d, s) => resolveReturn(d, s, receipt.id, extraSaved.id, "Bukti retur QA 01"));
  assert.equal(f.db.orders.find((p) => p.id === po.id).status, "Selesai");
});

test("Audit TRF-02 · kiriman balik dipisah dari saldo dan perlu diterima di lokasi asal", () => {
  const f = scenario();
  const transfer = f.step(f.admin, (d, s) =>
    saveTransfer(
      d,
      s,
      {
        locationId: "central",
        destinationId: "senayan",
        reason: "Transfer uji",
        notes: "",
        attachments: [],
        lines: [{ ...itemLine("rice", 20), lotId: "", sent: 0, cancelled: 0 }],
      },
      true,
    ),
  );
  f.step(f.admin, (d, s) => dispatchTransfer(d, s, transfer.id, { [transfer.lines[0].id]: 20 }));
  const part = f.db.transit.find((p) => p.transferId === transfer.id);
  f.step(f.admin, (d, s) => receiveTransfer(d, s, transfer.id, { [part.id]: 18 }, "Dua kg rusak"));
  assert.throws(
    () =>
      f.step(f.admin, (d, s) =>
        resolveTransit(d, s, transfer.id, "receiveReturn", { [part.id]: 2 }, "Belum diberangkatkan"),
      ),
    /benar-benar tiba/,
  );
  f.step(f.admin, (d, s) =>
    resolveTransit(d, s, transfer.id, "sendReturn", { [part.id]: 2 }, "Surat jalan QA TRB"),
  );
  const returned = f.db.transfers.find((t) => t.id === transfer.id).returnShipments[0];
  assert.match(returned.number, /^TRB-/);
  assert.equal(stockBalance(f.db, "rice", "central").actual, 105);
  assert.equal(
    stockRows(f.db, { ...f.admin, locationId: "senayan" }).find((r) => r.item.id === "rice").transit,
    0,
  );
  assert.equal(transitRemaining(f.db.transit.find((t) => t.id === part.id)), 2);
  const lossRequest = applyTransaction(f.db, f.admin, (d, s) =>
    resolveTransit(
      d,
      s,
      transfer.id,
      "requestLoss",
      { [returned.id]: 2 },
      "Kiriman balik hilang, bukti QA 02",
    ),
  ).draft;
  const lossApproved = applyTransaction(lossRequest, f.head, (d, s) =>
    approveTransitLoss(d, s, transfer.id, true),
  ).draft;
  assert.equal(lossApproved.transfers.find((t) => t.id === transfer.id).status, "Selesai");
  assert.equal(lossApproved.transfers.find((t) => t.id === transfer.id).returnShipments[0].lost, 2);
  assert.equal(stockBalance(lossApproved, "rice", "central").actual, 105);

  f.step(f.admin, (d, s) =>
    resolveTransit(d, s, transfer.id, "receiveReturn", { [returned.id]: 1 }, "Tiba sebagian"),
  );
  assert.equal(stockBalance(f.db, "rice", "central").actual, 106);
  assert.equal(f.balance(), 105);
  f.step(f.admin, (d, s) =>
    resolveTransit(d, s, transfer.id, "receiveReturn", { [returned.id]: 1 }, "Tiba lengkap"),
  );
  assert.equal(stockBalance(f.db, "rice", "central").actual, 107);
  assert.equal(f.balance(), 105);
  assert.equal(f.db.transfers.find((t) => t.id === transfer.id).status, "Selesai");
});

test("Audit CAT-04 / SO-02 · arsip barang nol dan ubah jenis lokasi ditahan selama penghitungan", () => {
  const { archiveItem } = require("../output/qa-model/master.js");
  const f = scenario();
  const item = f.step(f.admin, (d, s) =>
    saveItem(d, s, {
      sku: "QA-LOCK-0",
      name: "Barang nol",
      category: "Bahan baku kering",
      unit: "kg",
      pack: "karung",
      factor: 25,
      tracking: "Kuantitas",
      description: "",
    }),
  );
  f.step(f.admin, (d, s) =>
    assignItem(d, s, {
      itemId: item.id,
      locationId: "central",
      minimum: 2,
      target: 6,
      supplierId: "",
      responsible: s.userId,
    }),
  );
  const so = f.db.opname.find((o) => o.locationId === "central");
  f.step(f.admin, (d, s) => startOpname(d, s, so.id));
  const loc = f.db.locations.find((l) => l.id === "central");
  assert.throws(() => f.step(f.admin, (d, s) => archiveItem(d, s, item.id)), /sedang dihitung/);
  assert.throws(
    () =>
      f.step(f.owner, (d, s) =>
        saveLocation(d, s, { ...loc, stock: false, kind: "Tujuan pemakaian" }, loc.id),
      ),
    /terkunci/,
  );
  assert.equal(lockedBy(f.db, "central").id, so.id);
  f.step(f.head, (d, s) => opnameAction(d, s, so.id, "cancel", "Hitung dijadwalkan ulang"));
  f.step(f.admin, (d, s) => archiveItem(d, s, item.id));
  assert.equal(f.db.items.find((i) => i.id === item.id).active, false);
});
