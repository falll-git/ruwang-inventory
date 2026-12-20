import {
  type DB,
  type Session,
  type Role,
  type Document,
  type History,
  type PageKey,
  type Tone,
  type Condition,
  type Item,
  type Movement,
  type MovementKind,
  type Bucket,
  STORE_ROLES,
  round,
  quantity,
  isoDay,
  monthEnd,
  currentMember,
  hasLocation,
  isActiveOrg,
  alarmSeverity,
  stockBalance,
  stockBuckets,
  lockedBy,
  tzOf,
} from "./domain";

export function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
export function id(db: DB, prefix: string) {
  return prefix + "-" + ++db.seq;
}
export function nextNumber(db: DB, prefix: string, orgId: string, locationId = "") {
  const month = isoDay(db.now, tzOf(db, locationId, orgId))
    .slice(0, 7)
    .replace("-", "");
  const key = orgId + ":" + prefix + ":" + month;
  const number = (db.counters[key] ?? 0) + 1;
  db.counters[key] = number;
  return prefix + "-" + month + "-" + String(number).padStart(4, "0");
}
export function actor(db: DB, session: Session) {
  const m = currentMember(db, session);
  check(
    m?.status === "Aktif" && (session.orgId === "ruwang" || isActiveOrg(db, session.orgId)),
    "Sesi demo tidak memiliki akses aktif.",
  );
  return m;
}
export function permit(db: DB, session: Session, roles: Role[]) {
  const m = actor(db, session);
  check(roles.includes(m.role), "Peran ini tidak memiliki izin untuk tindakan tersebut.");
  return m;
}
export function location(db: DB, session: Session, locationId: string, requireStock = true) {
  check(STORE_ROLES.includes(session.role), "Pilih workspace toko terlebih dahulu.");
  check(hasLocation(db, session, locationId), "Lokasi berada di luar cakupan akun Anda.");
  const l = db.locations.find((l) => l.id === locationId);
  check(l && l.active && (!requireStock || l.stock), "Pilih lokasi penyimpanan yang aktif.");
  return l;
}
export function unlocked(db: DB, locationId: string) {
  const lock = lockedBy(db, locationId);
  check(
    !lock,
    "Lokasi terkunci oleh stock opname " + (lock?.number ?? "") + ". Selesaikan sesi sebelum posting saldo.",
  );
}
export function getItem(db: DB, orgId: string, itemId: string, locationId?: string) {
  const item = db.items.find((i) => i.id === itemId && i.orgId === orgId && i.active);
  check(item, "Pilih barang aktif yang sesuai organisasi.");
  if (locationId)
    check(
      db.assignments.some((a) => a.itemId === itemId && a.locationId === locationId),
      item.name + " belum ditugaskan ke lokasi ini.",
    );
  return item;
}
export function positive(value: number, message = "Kuantitas wajib lebih besar dari 0.") {
  check(Number.isFinite(value) && value > 0 && Math.abs(value - round(value)) < 0.000001, message);
}
export function nonnegative(value: number, message = "Kuantitas tidak valid.") {
  check(Number.isFinite(value) && value >= 0 && Math.abs(value - round(value)) < 0.000001, message);
}
export function validateBase(item: Item, value: number, allowZero = false) {
  if (allowZero) nonnegative(value);
  else positive(value);
  if (!["kg", "g", "L", "ml"].includes(item.unit))
    check(Number.isInteger(value), item.name + " harus menggunakan jumlah satuan dasar bilangan bulat.");
}
export function validateUnit(item: Item, unit: string, factor: number) {
  check(
    (unit === item.unit && factor === 1) || (unit === item.pack && factor === item.factor && factor > 0),
    "Satuan atau konversi tidak sesuai katalog " + item.name + ".",
  );
}
export const required = (value: string, message: string) => {
  check(value.trim(), message);
  return value.trim();
};
export function dateValid(value: string, label = "Tanggal") {
  const parsed = new Date(value + "T00:00:00Z");
  check(
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value,
    label + " tidak valid.",
  );
}
export function event(db: DB, session: Session, label: string, note?: string): History {
  return { at: db.now, actor: actor(db, session).id, label, note };
}
export function document(
  db: DB,
  session: Session,
  prefix: string,
  locId: string,
  notes = "",
  attachments: string[] = [],
): Document {
  const who = actor(db, session);
  return {
    id: id(db, prefix.toLowerCase()),
    number: nextNumber(db, prefix, session.orgId, locId),
    orgId: session.orgId,
    locationId: locId,
    createdAt: db.now,
    updatedAt: db.now,
    createdBy: who.id,
    notes,
    attachments,
    history: [{ at: db.now, actor: who.id, label: "Dibuat" }],
  };
}
export function trace(db: DB, session: Session, doc: Document, label: string, note?: string) {
  doc.history.push(event(db, session, label, note));
  doc.updatedAt = db.now;
}
export function audit(
  db: DB,
  session: Session,
  action: string,
  entity: string,
  detail = "",
  orgId = session.orgId,
) {
  db.audit.unshift({
    id: id(db, "audit"),
    orgId,
    at: db.now,
    actor: actor(db, session).id,
    action,
    entity,
    detail,
  });
}
export function notify(
  db: DB,
  orgId: string,
  title: string,
  body: string,
  tone: Tone,
  page: PageKey,
  entityId: string,
  locationId = "",
  roles: Role[] = [],
) {
  db.notices.unshift({
    id: id(db, "notice"),
    orgId,
    locationId,
    roles,
    tone,
    title,
    body,
    page,
    entityId,
    at: db.now,
    readBy: [],
  });
}
export function advance(db: DB) {
  db.now = new Date(new Date(db.now).getTime() + 1000).toISOString();
}
export function getLot(db: DB, item: Item, locId: string, code: string, expiry: string): string {
  if (item.tracking === "Kuantitas") return "";
  required(code, "Nomor lot/batch wajib diisi untuk " + item.name + ".");
  if (item.tracking === "Lot & kedaluwarsa") dateValid(expiry, "Tanggal kedaluwarsa " + item.name);
  if (expiry) dateValid(expiry, "Tanggal kedaluwarsa");
  const existing = db.lots.find(
    (l) =>
      l.itemId === item.id && l.locationId === locId && l.code.toLowerCase() === code.trim().toLowerCase(),
  );
  if (existing) {
    check(existing.expiry === expiry, "Lot " + code + " sudah tercatat dengan tanggal kedaluwarsa berbeda.");
    return existing.id;
  }
  const lot = { id: id(db, "lot"), itemId: item.id, locationId: locId, code: code.trim(), expiry };
  db.lots.push(lot);
  return lot.id;
}
type Posting = {
  item: Item;
  locationId: string;
  lotId: string;
  condition: Condition;
  qty: number;
  kind: MovementKind;
  doc: Pick<Document, "id" | "number">;
  reason: string;
  unit?: string;
  factor?: number;
};
export function post(db: DB, session: Session, p: Posting) {
  check(Number.isFinite(p.qty) && round(p.qty) !== 0, "Mutasi harus memiliki jumlah yang valid.");
  if (p.qty < 0) {
    const available =
      stockBuckets(db, p.item.id, p.locationId).find(
        (b) => b.lotId === p.lotId && b.condition === p.condition,
      )?.qty ?? 0;
    check(round(available + p.qty) >= 0, "Saldo " + p.item.name + " tidak mencukupi.");
  }
  const factor = p.factor ?? 1;
  const entry: Movement = {
    id: id(db, "mov"),
    orgId: p.item.orgId,
    itemId: p.item.id,
    locationId: p.locationId,
    lotId: p.lotId,
    condition: p.condition,
    qty: round(p.qty),
    unit: p.item.unit,
    transactionQty: p.qty / factor,
    transactionUnit: p.unit ?? p.item.unit,
    factor,
    kind: p.kind,
    reference: p.doc.number,
    referenceId: p.doc.id,
    actor: actor(db, session).id,
    at: db.now,
    reason: p.reason,
  };
  db.movements.push(entry);
}
type Consumption = Omit<Posting, "lotId" | "condition" | "qty"> & {
  qty: number;
  lotId?: string;
  condition: Condition;
};
export function consume(db: DB, session: Session, p: Consumption): { bucket: Bucket; qty: number }[] {
  validateBase(p.item, p.qty);
  const candidates = stockBuckets(db, p.item.id, p.locationId).filter(
    (b) => b.effective === p.condition && (!p.lotId || b.lotId === p.lotId),
  );
  const available = round(candidates.reduce((n, b) => n + b.qty, 0));
  check(
    p.qty <= available,
    "Stok " +
      p.item.name +
      " hanya " +
      quantity(available, p.item.unit) +
      " untuk kondisi " +
      p.condition +
      ".",
  );
  let remaining = p.qty;
  const allocations: { bucket: Bucket; qty: number }[] = [];
  for (const b of candidates) {
    const qty = Math.min(b.qty, remaining);
    if (qty <= 0) break;
    post(db, session, { ...p, lotId: b.lotId, condition: b.condition, qty: -qty });
    allocations.push({ bucket: b, qty });
    remaining = round(remaining - qty);
  }
  check(remaining === 0, "Alokasi stok tidak lengkap.");
  return allocations;
}
export function syncAlarms(db: DB) {
  const seen = new Set<string>();
  for (const a of db.assignments) {
    const item = db.items.find((i) => i.id === a.itemId && i.active);
    const loc = db.locations.find((l) => l.id === a.locationId && l.active && l.stock);
    if (!item || !loc || loc.orgId !== item.orgId) continue;
    const key = a.itemId + "|" + a.locationId;
    seen.add(key);
    const balance = stockBalance(db, a.itemId, a.locationId);
    const severity = alarmSeverity(balance.usable, a.minimum);
    const active = db.alarms.find(
      (v) => v.itemId === a.itemId && v.locationId === a.locationId && v.status !== "Selesai",
    );
    if (!severity && active) {
      active.status = "Selesai";
      active.closedAt = db.now;
      active.updatedAt = db.now;
      active.history.push({
        at: db.now,
        actor: "Sistem",
        label: "Stok pulih",
        note: quantity(balance.usable, item.unit),
      });
      notify(
        db,
        item.orgId,
        item.name + " kembali aman",
        loc.name + " · " + quantity(balance.usable, item.unit),
        "success",
        "alarms",
        active.id,
        loc.id,
        ["admin", "head", "owner"],
      );
    } else if (severity && !active) {
      const alarm = {
        id: id(db, "alarm"),
        orgId: item.orgId,
        locationId: loc.id,
        itemId: item.id,
        severity,
        status: "Aktif" as const,
        openedAt: db.now,
        updatedAt: db.now,
        owner: a.responsible,
        note: "",
        poIds: [],
        history: [
          {
            at: db.now,
            actor: "Sistem",
            label: "Alarm " + severity,
            note: quantity(balance.usable, item.unit),
          },
        ],
      };
      db.alarms.unshift(alarm);
      notify(
        db,
        item.orgId,
        severity === "Habis" ? "Stok habis: " + item.name : "Batas minimum: " + item.name,
        loc.name +
          " · " +
          quantity(balance.usable, item.unit) +
          (a.minimum !== null ? " / minimum " + quantity(a.minimum, item.unit) : ""),
        severity === "Habis" ? "danger" : "warning",
        "alarms",
        alarm.id,
        loc.id,
        ["owner", "head", "admin"],
      );
    } else if (severity && active) {
      if (active.severity !== severity) {
        active.severity = severity;
        active.updatedAt = db.now;
        active.history.push({ at: db.now, actor: "Sistem", label: "Urgensi menjadi " + severity });
        if (severity === "Habis")
          notify(
            db,
            item.orgId,
            item.name + " kini habis",
            loc.name + " · perlu ditindaklanjuti",
            "danger",
            "alarms",
            active.id,
            loc.id,
            ["owner", "head", "admin"],
          );
      }
    }
  }
  for (const a of db.alarms) {
    if (a.status !== "Selesai" && !seen.has(a.itemId + "|" + a.locationId)) {
      a.status = "Selesai";
      a.closedAt = db.now;
      a.updatedAt = db.now;
      a.history.push({ at: db.now, actor: "Sistem", label: "Barang atau lokasi diarsipkan" });
    }
  }
}
export function alarmAction(
  db: DB,
  session: Session,
  alarmId: string,
  action: "Ditinjau" | "Ditindaklanjuti",
  note: string,
) {
  permit(db, session, ["owner", "head", "admin"]);
  const a = db.alarms.find((a) => a.id === alarmId);
  check(a && a.orgId === session.orgId && a.status !== "Selesai", "Alarm aktif tidak ditemukan.");
  location(db, session, a.locationId);
  if (action === "Ditindaklanjuti") required(note, "Catat tindak lanjut alarm.");
  a.status = action;
  a.note = note.trim();
  a.updatedAt = db.now;
  a.history.push(event(db, session, action, note));
  audit(db, session, action + " alarm", a.id, note);
}
export function ensureSchedules(db: DB) {
  for (const l of db.locations.filter((l) => l.stock && l.active && isActiveOrg(db, l.orgId))) {
    const day = isoDay(db.now, l.timezone);
    const period = day.slice(0, 7);
    const last = monthEnd(day);
    let routine = db.opname.find(
      (o) =>
        o.locationId === l.id && o.period === period && o.scheduledDate === last && o.status !== "Dibatalkan",
    );
    if (!routine) {
      routine = {
        id: id(db, "so"),
        number: nextNumber(db, "SO", l.orgId, l.id),
        orgId: l.orgId,
        locationId: l.id,
        createdAt: db.now,
        updatedAt: db.now,
        createdBy: "Sistem",
        notes: "Jadwal rutin akhir bulan",
        attachments: [],
        history: [{ at: db.now, actor: "Sistem", label: "Jadwal dibuat" }],
        scheduledDate: last,
        scheduledTime: l.opnameTime,
        period,
        status: "Dijadwalkan",
        lines: [],
      };
      db.opname.push(routine);
    }
    const days = (Date.parse(last) - Date.parse(day)) / 86400000;
    if (days >= 0 && days <= 3 && routine.status === "Dijadwalkan" && db.noticeSettings[l.orgId] !== false) {
      const title = days === 0 ? "Stock opname hari ini" : "Stock opname mendekat";
      if (!db.notices.some((n) => n.entityId === routine!.id && n.title === title))
        notify(
          db,
          l.orgId,
          title,
          l.name + " · " + last + " pukul " + l.opnameTime,
          "info",
          "opname",
          routine.id,
          l.id,
          ["admin", "head", "owner"],
        );
    }
  }
}
export function applyTransaction<T>(db: DB, session: Session, change: (draft: DB, session: Session) => T) {
  const draft = structuredClone(db);
  advance(draft);
  const value = change(draft, session);
  syncAlarms(draft);
  ensureSchedules(draft);
  return { draft, value };
}
export function changeClock(db: DB, session: Session, day: string) {
  permit(db, session, ["owner", "admin", "adminRuwang"]);
  dateValid(day);
  check(day >= isoDay(db.now), "Tanggal simulasi tidak boleh mundur. Gunakan reset demo untuk kembali.");
  if (day > isoDay(db.now)) db.now = new Date(day + "T10:00:00+07:00").toISOString();
  ensureSchedules(db);
  syncAlarms(db);
  audit(db, session, "Tanggal simulasi diubah", "demo", day);
}
