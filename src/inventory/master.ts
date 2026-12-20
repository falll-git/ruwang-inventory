import {
  type DB,
  type Session,
  type Item,
  type Assignment,
  type Adjustment,
  type Condition,
  type Location,
  type Organization,
  type Member,
  type Relation,
  type Offer,
  type OfferLink,
  APPROVERS,
  VALIDATORS,
  STORE_ROLES,
  CLOSED_ORDER,
  stockBalance,
  stockBuckets,
  lockedBy,
  locName,
  isoDay,
  tzOf,
  fmt,
  hasLocation,
} from "./domain";
import {
  check,
  id,
  permit,
  location,
  unlocked,
  getItem,
  positive,
  nonnegative,
  validateBase,
  required,
  dateValid,
  document,
  trace,
  audit,
  notify,
  getLot,
  post,
  consume,
} from "./core";

export function saveItem(db: DB, s: Session, input: Omit<Item, "id" | "orgId" | "active">, itemId?: string) {
  permit(db, s, ["owner", "admin"]);
  required(input.sku, "SKU wajib diisi.");
  required(input.name, "Nama barang wajib diisi.");
  check(db.categories[s.orgId]?.includes(input.category), "Pilih kategori yang tersedia.");
  check(db.units[s.orgId]?.includes(input.unit), "Pilih satuan dasar yang tersedia.");
  positive(input.factor, "Isi kemasan wajib lebih besar dari 0.");
  check(
    !input.photo ||
      (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(input.photo) &&
        input.photo.length <= 205000),
    "Foto harus berformat JPG, PNG atau WebP hingga 150 KB.",
  );
  check(
    ["kg", "g", "L", "ml"].includes(input.unit) || Number.isInteger(input.factor),
    "Konversi satuan hitungan harus bilangan bulat.",
  );
  check(
    !db.items.some(
      (i) => i.orgId === s.orgId && i.sku.toLowerCase() === input.sku.trim().toLowerCase() && i.id !== itemId,
    ),
    "SKU sudah digunakan dalam organisasi.",
  );
  const existing = itemId ? db.items.find((i) => i.id === itemId && i.orgId === s.orgId) : undefined;
  if (itemId) check(existing, "Barang tidak ditemukan.");
  if (existing) {
    if (db.movements.some((m) => m.itemId === existing.id))
      check(
        existing.unit === input.unit && existing.tracking === input.tracking,
        "Satuan dasar dan pelacakan barang berhistori tidak dapat diubah.",
      );
    Object.assign(existing, input, { sku: input.sku.trim(), name: input.name.trim() });
    audit(db, s, "Katalog diperbarui", existing.id, existing.sku);
    return existing;
  }
  const item: Item = {
    ...input,
    id: id(db, "item"),
    orgId: s.orgId,
    sku: input.sku.trim(),
    name: input.name.trim(),
    active: true,
  };
  db.items.push(item);
  audit(db, s, "Barang ditambahkan", item.id, item.sku);
  return item;
}
export function assignItem(db: DB, s: Session, a: Assignment) {
  permit(db, s, ["owner", "admin"]);
  const item = getItem(db, s.orgId, a.itemId);
  location(db, s, a.locationId);
  check(
    db.members.some(
      (m) =>
        m.id === a.responsible &&
        m.orgId === s.orgId &&
        m.status === "Aktif" &&
        ["owner", "admin", "head"].includes(m.role) &&
        hasLocation(
          db,
          { orgId: m.orgId, role: m.role, userId: m.id, locationId: a.locationId },
          a.locationId,
        ),
    ),
    "Pilih penanggung jawab aktif yang memiliki akses lokasi.",
  );
  if (a.minimum !== null) validateBase(item, a.minimum, true);
  if (a.target !== null) {
    validateBase(item, a.target);
    check(a.minimum === null || a.target > a.minimum, "Target stok harus lebih tinggi dari batas minimum.");
  }
  if (a.supplierId)
    check(
      db.relations.some(
        (r) => r.storeId === s.orgId && r.supplierId === a.supplierId && r.status === "Aktif",
      ),
      "Supplier belum terhubung aktif.",
    );
  const existing = db.assignments.find((x) => x.itemId === a.itemId && x.locationId === a.locationId);
  if (existing) Object.assign(existing, a);
  else db.assignments.push(a);
  audit(db, s, "Pengaturan barang-lokasi", a.itemId, locName(db, a.locationId));
}
export function archiveItem(db: DB, s: Session, itemId: string) {
  permit(db, s, ["owner", "admin"]);
  const item = db.items.find((i) => i.id === itemId && i.orgId === s.orgId);
  check(item, "Barang tidak ditemukan.");
  if (item.active) {
    check(
      !db.assignments.some(
        (a) =>
          a.itemId === item.id && lockedBy(db, a.locationId)?.lines.some((line) => line.itemId === item.id),
      ),
      "Barang sedang dihitung pada stock opname. Selesaikan sesi sebelum mengarsipkan.",
    );
    check(
      !db.adjustments.some((a) => a.itemId === item.id && a.status === "Menunggu persetujuan"),
      "Selesaikan koreksi atau usulan stok awal sebelum mengarsipkan barang.",
    );
    check(
      !db.assignments.some((a) => a.itemId === item.id && stockBalance(db, item.id, a.locationId).actual > 0),
      "Selesaikan saldo barang di seluruh lokasi terlebih dahulu.",
    );
    check(
      !db.orders.some((p) => !CLOSED_ORDER.includes(p.status) && p.lines.some((l) => l.itemId === item.id)),
      "Masih terdapat PO aktif untuk barang ini.",
    );
    check(
      !db.receipts.some(
        (r) =>
          ["Draft", "Menunggu validasi", "Revisi"].includes(r.status) &&
          r.lines.some((l) => l.itemId === item.id),
      ) &&
        !db.issues.some(
          (o) =>
            !["Selesai", "Dibatalkan", "Ditolak"].includes(o.status) &&
            o.lines.some((l) => l.itemId === item.id),
        ) &&
        !db.transfers.some(
          (t) => !["Selesai", "Dibatalkan"].includes(t.status) && t.lines.some((l) => l.itemId === item.id),
        ),
      "Masih ada transaksi barang yang belum selesai.",
    );
  }
  item.active = !item.active;
  audit(db, s, item.active ? "Barang diaktifkan" : "Barang diarsipkan", item.id, item.name);
}
export function createAdjustment(
  db: DB,
  s: Session,
  input: Pick<
    Adjustment,
    | "locationId"
    | "type"
    | "itemId"
    | "qty"
    | "lotCode"
    | "expiry"
    | "lotId"
    | "condition"
    | "reason"
    | "reference"
  >,
) {
  permit(db, s, ["owner", "admin"]);
  location(db, s, input.locationId);
  const item = getItem(db, s.orgId, input.itemId, input.locationId);
  validateBase(item, Math.abs(input.qty));
  check(input.type !== "Stok awal" || input.qty > 0, "Stok awal harus positif.");
  if (input.type === "Stok awal")
    check(
      !db.movements.some((m) => m.itemId === item.id && m.locationId === input.locationId) &&
        !db.adjustments.some(
          (a) =>
            a.itemId === item.id &&
            a.locationId === input.locationId &&
            a.type === "Stok awal" &&
            a.status === "Menunggu persetujuan",
        ),
      "Stok awal sudah memiliki histori atau usulan. Gunakan koreksi.",
    );
  required(input.reason, "Alasan wajib diisi.");
  if (input.qty > 0 && item.tracking !== "Kuantitas") {
    required(input.lotCode, "Nomor lot wajib diisi.");
    if (item.tracking === "Lot & kedaluwarsa") dateValid(input.expiry, "Tanggal kedaluwarsa");
  }
  const adjustment: Adjustment = {
    ...document(db, s, "ADJ", input.locationId),
    ...input,
    status: "Menunggu persetujuan",
  };
  db.adjustments.unshift(adjustment);
  notify(
    db,
    s.orgId,
    "Persetujuan " + input.type.toLowerCase(),
    adjustment.number + " · " + item.name,
    "info",
    "settings",
    adjustment.id,
    input.locationId,
    APPROVERS,
  );
  return adjustment;
}
export function decideAdjustment(db: DB, s: Session, adjustmentId: string, approve: boolean, reason = "") {
  permit(db, s, APPROVERS);
  const d = db.adjustments.find((d) => d.id === adjustmentId && d.orgId === s.orgId);
  check(d?.status === "Menunggu persetujuan", "Usulan sudah diproses atau tidak ditemukan.");
  location(db, s, d.locationId);
  if (!approve) {
    required(reason, "Alasan penolakan wajib diisi.");
    d.status = "Ditolak";
    trace(db, s, d, "Ditolak", reason);
    return;
  }
  unlocked(db, d.locationId);
  const item = getItem(db, s.orgId, d.itemId, d.locationId);
  if (d.type === "Stok awal")
    check(
      !db.movements.some((m) => m.itemId === item.id && m.locationId === d.locationId),
      "Saldo awal sudah diposting.",
    );
  if (d.qty > 0) {
    const lotId = getLot(db, item, d.locationId, d.lotCode, d.expiry);
    post(db, s, {
      item,
      locationId: d.locationId,
      lotId,
      condition: d.condition,
      qty: d.qty,
      kind: d.type,
      doc: d,
      reason: d.reason,
    });
  } else
    consume(db, s, {
      item,
      locationId: d.locationId,
      lotId: d.lotId,
      condition: d.condition,
      qty: -d.qty,
      kind: d.type,
      doc: d,
      reason: d.reason,
    });
  d.approvedBy = s.userId;
  d.status = "Selesai";
  trace(db, s, d, "Disetujui dan diposting", d.reason);
  audit(db, s, d.type + " diposting", d.id, fmt(d.qty));
}
export function changeCondition(
  db: DB,
  s: Session,
  input: {
    locationId: string;
    itemId: string;
    lotId: string;
    from: Condition;
    to: Condition;
    qty: number;
    reason: string;
    proof: string;
  },
) {
  permit(db, s, VALIDATORS);
  location(db, s, input.locationId);
  unlocked(db, input.locationId);
  const item = getItem(db, s.orgId, input.itemId, input.locationId);
  validateBase(item, input.qty);
  required(input.reason, "Alasan perubahan kondisi wajib diisi.");
  check(input.from !== input.to, "Pilih kondisi tujuan yang berbeda.");
  const bucket = stockBuckets(db, item.id, input.locationId).find(
    (b) => b.lotId === input.lotId && b.condition === input.from,
  );
  check(bucket && bucket.qty >= input.qty, "Kuantitas kondisi tidak mencukupi.");
  if (input.to === "Layak")
    check(
      !bucket.expiry || bucket.expiry > isoDay(db.now, tzOf(db, input.locationId)),
      "Lot kedaluwarsa tidak dapat dikembalikan ke stok layak.",
    );
  const d = document(db, s, "COND", input.locationId);
  const reason = input.reason + (input.proof ? " · Bukti: " + input.proof : "");
  post(db, s, {
    item,
    locationId: input.locationId,
    lotId: bucket.lotId,
    condition: input.from,
    qty: -input.qty,
    kind: "Kondisi",
    doc: d,
    reason,
  });
  post(db, s, {
    item,
    locationId: input.locationId,
    lotId: bucket.lotId,
    condition: input.to,
    qty: input.qty,
    kind: "Kondisi",
    doc: d,
    reason,
  });
  audit(db, s, "Perubahan kondisi " + input.from + " → " + input.to, item.id, reason);
}
export function saveLocation(
  db: DB,
  s: Session,
  input: Omit<Location, "id" | "orgId" | "active">,
  existingId?: string,
) {
  permit(db, s, ["owner"]);
  required(input.name, "Nama lokasi wajib diisi.");
  required(input.branch, "Nama cabang wajib diisi.");
  check(/^([01]\d|2[0-3]):[0-5]\d$/.test(input.opnameTime), "Jam stock opname tidak valid.");
  const existing = db.locations.find((l) => l.id === existingId && l.orgId === s.orgId);
  if (existingId) check(existing, "Lokasi tidak ditemukan.");
  check(
    !db.locations.some(
      (l) => l.id !== existingId && l.orgId === s.orgId && l.name.toLowerCase() === input.name.toLowerCase(),
    ),
    "Nama lokasi sudah dipakai.",
  );
  if (existing) {
    if (existing.stock && !input.stock) {
      check(!lockedBy(db, existing.id), "Lokasi masih terkunci oleh stock opname.");
      check(
        !db.assignments.some(
          (a) => a.locationId === existing.id && stockBalance(db, a.itemId, existing.id).actual > 0,
        ),
        "Lokasi masih memiliki stok.",
      );
      check(
        !db.transfers.some(
          (t) =>
            [t.locationId, t.destinationId].includes(existing.id) &&
            !["Selesai", "Dibatalkan"].includes(t.status),
        ) &&
          !db.orders.some((o) => o.locationId === existing.id && !CLOSED_ORDER.includes(o.status)) &&
          !db.adjustments.some((a) => a.locationId === existing.id && a.status === "Menunggu persetujuan") &&
          !db.receipts.some(
            (r) =>
              r.locationId === existing.id && ["Draft", "Menunggu validasi", "Revisi"].includes(r.status),
          ) &&
          !db.issues.some(
            (o) => o.locationId === existing.id && !["Selesai", "Ditolak", "Dibatalkan"].includes(o.status),
          ),
        "Lokasi masih memiliki transaksi aktif.",
      );
      for (const o of db.opname.filter((o) => o.locationId === existing.id && o.status === "Dijadwalkan")) {
        o.status = "Dibatalkan";
        trace(db, s, o, "Lokasi diubah menjadi tujuan pemakaian");
      }
    }
    Object.assign(existing, input);
    db.opname
      .filter((o) => o.locationId === existing.id && o.status === "Dijadwalkan")
      .forEach((o) => {
        o.scheduledTime = input.opnameTime;
      });
    audit(db, s, "Lokasi diperbarui", existing.id, existing.name);
    return existing;
  }
  const l: Location = { ...input, id: id(db, "loc"), orgId: s.orgId, active: true };
  db.locations.push(l);
  audit(db, s, "Lokasi ditambahkan", l.id, l.name);
  return l;
}
export function archiveLocation(db: DB, s: Session, locationId: string) {
  permit(db, s, ["owner"]);
  const l = db.locations.find((l) => l.id === locationId && l.orgId === s.orgId);
  check(l, "Lokasi tidak ditemukan.");
  if (l.active) {
    check(
      !db.assignments.some((a) => a.locationId === l.id && stockBalance(db, a.itemId, l.id).actual > 0),
      "Lokasi masih memiliki persediaan.",
    );
    check(
      !lockedBy(db, l.id) &&
        !db.transfers.some(
          (t) =>
            [t.locationId, t.destinationId].includes(l.id) && !["Selesai", "Dibatalkan"].includes(t.status),
        ),
      "Lokasi masih memiliki transaksi atau sesi aktif.",
    );
    check(
      !db.orders.some((p) => p.locationId === l.id && !CLOSED_ORDER.includes(p.status)) &&
        !db.receipts.some(
          (r) => r.locationId === l.id && ["Draft", "Revisi", "Menunggu validasi"].includes(r.status),
        ) &&
        !db.issues.some(
          (o) => o.locationId === l.id && !["Selesai", "Ditolak", "Dibatalkan"].includes(o.status),
        ),
      "Selesaikan dokumen aktif terlebih dahulu.",
    );
  }
  l.active = !l.active;
  audit(db, s, l.active ? "Lokasi diaktifkan" : "Lokasi diarsipkan", l.id, l.name);
}
export function saveMember(
  db: DB,
  s: Session,
  input: Pick<Member, "name" | "email" | "role" | "locations">,
  memberId?: string,
  orgId = s.orgId,
) {
  permit(db, s, orgId === s.orgId ? ["owner", "supplier"] : ["adminRuwang"]);
  const org = db.organizations.find((o) => o.id === orgId);
  check(org && !org.external, "Undangan pengguna hanya tersedia untuk organisasi portal.");
  check(
    org.kind === "supplier" ? input.role === "supplier" : STORE_ROLES.includes(input.role),
    "Peran tidak cocok dengan organisasi.",
  );
  required(input.name, "Nama pengguna wajib diisi.");
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email), "Alamat email tidak valid.");
  check(
    input.locations.every((l) => db.locations.some((x) => x.id === l && x.orgId === orgId)),
    "Cakupan lokasi tidak valid.",
  );
  check(
    org.kind !== "store" || input.role === "owner" || input.locations.length > 0,
    "Pilih minimal satu lokasi akses.",
  );
  check(
    !db.members.some(
      (m) =>
        m.orgId === orgId &&
        m.email.toLowerCase() === input.email.toLowerCase() &&
        m.role === input.role &&
        m.id !== memberId,
    ),
    "Keanggotaan dengan email dan peran ini sudah ada.",
  );
  const existing = db.members.find((m) => m.id === memberId && m.orgId === orgId);
  if (memberId) check(existing, "Pengguna tidak ditemukan.");
  if (existing) {
    check(
      existing.id !== s.userId || input.role === existing.role,
      "Tidak dapat mengubah peran sesi sendiri.",
    );
    Object.assign(existing, input);
    audit(db, s, "Keanggotaan diperbarui", existing.id, existing.name, orgId);
    return existing;
  }
  const member: Member = { ...input, id: id(db, "member"), orgId, status: "Diundang", invitedAt: db.now };
  db.members.push(member);
  notify(
    db,
    orgId,
    "Undangan pengguna baru",
    member.name + " · " + member.email,
    "info",
    "settings",
    member.id,
    "",
    ["owner"],
  );
  audit(db, s, "Undangan pengguna dibuat", member.id, member.email, orgId);
  return member;
}
export function memberStatus(db: DB, s: Session, memberId: string, status: Member["status"]) {
  const m = db.members.find((m) => m.id === memberId && (m.orgId === s.orgId || s.role === "adminRuwang"));
  check(m && m.id !== s.userId, "Keanggotaan tidak dapat diubah.");
  permit(db, s, m.orgId === s.orgId ? ["owner", "supplier"] : ["adminRuwang"]);
  if (m.role === "owner" && status !== "Aktif" && m.status === "Aktif")
    check(
      db.members.filter((x) => x.orgId === m.orgId && x.role === "owner" && x.status === "Aktif").length > 1,
      "Organisasi membutuhkan minimal satu Owner aktif.",
    );
  m.status = status;
  audit(db, s, "Status pengguna: " + status, m.id, m.email, m.orgId);
}
export function saveOrganization(
  db: DB,
  s: Session,
  input: Omit<Organization, "id" | "createdAt" | "status">,
  orgId?: string,
) {
  permit(db, s, orgId === s.orgId ? ["owner", "supplier"] : ["adminRuwang"]);
  required(input.name, "Nama organisasi wajib diisi.");
  required(input.city, "Kota wajib diisi.");
  const existing = db.organizations.find((o) => o.id === orgId);
  if (orgId) check(existing, "Organisasi tidak ditemukan.");
  if (existing) {
    check(
      existing.kind === input.kind && existing.external === input.external,
      "Jenis organisasi tidak dapat diubah.",
    );
    Object.assign(existing, input);
    audit(db, s, "Profil organisasi diperbarui", existing.id, existing.name, existing.id);
    return existing;
  }
  const org: Organization = { ...input, id: id(db, "org"), createdAt: db.now, status: "Diundang" };
  db.organizations.push(org);
  db.categories[org.id] = ["Bahan baku kering", "Bahan segar", "Frozen", "Minuman", "Kemasan", "Operasional"];
  db.units[org.id] = ["kg", "L", "pcs", "pak"];
  audit(db, s, "Organisasi didaftarkan", org.id, org.name, org.id);
  return org;
}
export function organizationStatus(db: DB, s: Session, orgId: string, status: Organization["status"]) {
  permit(db, s, ["adminRuwang"]);
  const org = db.organizations.find((o) => o.id === orgId);
  check(org, "Organisasi tidak ditemukan.");
  org.status = status;
  audit(db, s, "Status organisasi: " + status, org.id, org.name, org.id);
}
export function inviteRelation(db: DB, s: Session, storeId: string, supplierId: string, note: string) {
  permit(db, s, ["owner", "admin", "supplier", "adminRuwang"]);
  check(
    s.role === "adminRuwang" || s.orgId === storeId || s.orgId === supplierId,
    "Hubungan tidak berada di workspace ini.",
  );
  const store = db.organizations.find((o) => o.id === storeId && o.kind === "store" && o.status === "Aktif");
  const supplier = db.organizations.find(
    (o) => o.id === supplierId && o.kind === "supplier" && o.status === "Aktif",
  );
  check(store && supplier, "Toko atau supplier tidak aktif.");
  const existing = db.relations.find((r) => r.storeId === storeId && r.supplierId === supplierId);
  check(!existing || ["Ditolak", "Dinonaktifkan"].includes(existing.status), "Hubungan sudah ada.");
  const invitedBy = s.orgId === "ruwang" ? storeId : s.orgId;
  const status = supplier.external ? ("Aktif" as const) : ("Diundang" as const);
  const relation: Relation = existing ?? {
    id: id(db, "rel"),
    storeId,
    supplierId,
    status,
    invitedBy,
    at: db.now,
    note,
  };
  Object.assign(relation, { status, invitedBy, at: db.now, note });
  if (!existing) db.relations.push(relation);
  if (!supplier.external) {
    const other = invitedBy === storeId ? supplierId : storeId;
    notify(
      db,
      other,
      "Undangan hubungan baru",
      (invitedBy === storeId ? store.name : supplier.name) + " mengundang kerja sama",
      "info",
      other === supplierId ? "relationships" : "suppliers",
      relation.id,
    );
  }
  audit(db, s, "Hubungan supplier dibuat", relation.id, note);
  return relation;
}
export function relationStatus(
  db: DB,
  s: Session,
  relationId: string,
  status: "Aktif" | "Ditolak" | "Dinonaktifkan",
  reason = "",
) {
  permit(db, s, ["owner", "admin", "supplier", "adminRuwang"]);
  const r = db.relations.find((r) => r.id === relationId);
  check(
    r && (s.role === "adminRuwang" || [r.storeId, r.supplierId].includes(s.orgId)),
    "Hubungan tidak ditemukan.",
  );
  if (status === "Dinonaktifkan") {
    check(r.status === "Aktif", "Hubungan belum aktif.");
    required(reason, "Masukkan alasan penonaktifan.");
  } else {
    check(
      r.status === "Diundang" && s.orgId !== r.invitedBy && s.role !== "adminRuwang",
      "Undangan harus ditanggapi oleh pihak penerima.",
    );
    if (status === "Ditolak") required(reason, "Alasan penolakan wajib diisi.");
  }
  r.status = status;
  r.note = reason || r.note;
  const other = s.orgId === r.storeId ? r.supplierId : r.storeId;
  notify(
    db,
    other,
    "Hubungan " + status.toLowerCase(),
    reason || "Status kerja sama diperbarui.",
    status === "Aktif" ? "success" : "warning",
    other === r.supplierId ? "relationships" : "suppliers",
    r.id,
  );
  audit(db, s, "Hubungan " + status, r.id, reason);
}
export function saveExternalSupplier(
  db: DB,
  s: Session,
  input: Pick<Organization, "name" | "city" | "address" | "contact" | "email">,
) {
  permit(db, s, ["owner", "admin"]);
  required(input.name, "Nama supplier wajib diisi.");
  const org: Organization = {
    id: id(db, "supplier"),
    ...input,
    kind: "supplier",
    timezone: "Asia/Jakarta",
    status: "Aktif",
    external: true,
    createdAt: db.now,
  };
  db.organizations.push(org);
  inviteRelation(db, s, s.orgId, org.id, "Supplier eksternal tercatat");
  return org;
}
export function saveOffer(
  db: DB,
  s: Session,
  input: Omit<Offer, "id" | "supplierId" | "active">,
  offerId?: string,
) {
  permit(db, s, ["supplier"]);
  required(input.name, "Nama penawaran wajib diisi.");
  required(input.sku, "SKU supplier wajib diisi.");
  required(input.unit, "Satuan dasar wajib diisi.");
  required(input.pack, "Kemasan wajib diisi.");
  positive(input.factor, "Isi kemasan wajib positif.");
  positive(input.price, "Harga wajib positif.");
  nonnegative(input.leadDays, "Lead time tidak valid.");
  check(Number.isInteger(input.leadDays), "Lead time harus dalam hari bulat.");
  check(
    !db.offers.some((o) => o.supplierId === s.orgId && o.sku === input.sku && o.id !== offerId),
    "SKU supplier sudah dipakai.",
  );
  const existing = db.offers.find((o) => o.id === offerId && o.supplierId === s.orgId);
  if (offerId) check(existing, "Penawaran tidak ditemukan.");
  if (existing) {
    Object.assign(existing, input);
    audit(db, s, "Penawaran diperbarui", existing.id);
    return existing;
  }
  const offer: Offer = { ...input, id: id(db, "offer"), supplierId: s.orgId, active: true };
  db.offers.push(offer);
  audit(db, s, "Penawaran ditambahkan", offer.id);
  return offer;
}
export function toggleOffer(db: DB, s: Session, offerId: string) {
  permit(db, s, ["supplier"]);
  const o = db.offers.find((o) => o.id === offerId && o.supplierId === s.orgId);
  check(o, "Penawaran tidak ditemukan.");
  o.active = !o.active;
  audit(db, s, o.active ? "Penawaran aktif" : "Penawaran diarsipkan", o.id);
}
export function mapOffer(db: DB, s: Session, offerId: string, itemId: string) {
  permit(db, s, ["owner", "admin"]);
  const offer = db.offers.find((o) => o.id === offerId && o.active);
  check(offer, "Penawaran tidak aktif.");
  const item = getItem(db, s.orgId, itemId);
  check(offer.unit === item.unit, "Satuan dasar penawaran dan katalog harus sama.");
  check(
    db.relations.some(
      (r) => r.storeId === s.orgId && r.supplierId === offer.supplierId && r.status === "Aktif",
    ),
    "Supplier belum terhubung.",
  );
  let link: OfferLink | undefined = db.offerLinks.find((l) => l.storeId === s.orgId && l.offerId === offerId);
  if (link) {
    link.itemId = itemId;
    link.verified = true;
  } else {
    link = { id: id(db, "link"), storeId: s.orgId, offerId, itemId, verified: true };
    db.offerLinks.push(link);
  }
  audit(db, s, "Penawaran dipetakan dan diverifikasi", link.id, item.sku);
}
