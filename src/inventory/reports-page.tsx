"use client";
import { useEffect, useState } from "react";
import { Download, Printer, FileSpreadsheet, Search, X } from "lucide-react";
import { useApp } from "./store";
import {
  type DB,
  type Session,
  type PageKey,
  stockRows,
  stockBalance,
  inScope,
  orderVisible,
  orderLineStats,
  round,
  fmt,
  orgName,
  locName,
  itemName,
  itemUnit,
  memberName,
  dateTime,
  dateLabel,
  isoDay,
  scopedLocations,
  supplierLinks,
  FINAL_RECEIPT,
  tzOf,
} from "./domain";
import { Button, Badge, Panel, PageHeading, DataTable, Tabs, TextLink, Field } from "./ui";
import { exportCsv, exportXlsx, printTable, type Cell } from "./exports";
type ReportKind = "stock" | "lots" | "ledger" | "flows" | "opname" | "alarms" | "procurement";
type ReportRow = {
  id: string;
  cells: Record<string, Cell>;
  locationId: string;
  itemId: string;
  at?: string;
  supplierId?: string;
  status?: string;
  type?: string;
  link?: { page: PageKey; id: string };
};
const tabs = [
  { key: "stock", label: "Persediaan" },
  { key: "lots", label: "Lot & kondisi" },
  { key: "ledger", label: "Mutasi / kartu stok" },
  { key: "flows", label: "Masuk & keluar" },
  { key: "opname", label: "Stock opname" },
  { key: "alarms", label: "Alarm" },
  { key: "procurement", label: "Supplier & PO" },
];
function report(db: DB, s: Session, kind: ReportKind): { headers: string[]; rows: ReportRow[] } {
  const stock = stockRows(db, s);
  if (kind === "stock")
    return {
      headers: [
        "SKU",
        "Barang",
        "Lokasi",
        "Kategori",
        "Aktual",
        "Layak",
        "Satuan",
        "Minimum",
        "PO terkonfirmasi",
        "Transit masuk",
        "Status",
      ],
      rows: stock.map((r) => ({
        id: r.item.id + "-" + r.locationId,
        locationId: r.locationId,
        itemId: r.item.id,
        status: r.status,
        supplierId: r.supplierId,
        link: { page: "stock", id: r.item.id + "~" + r.locationId },
        cells: {
          SKU: r.item.sku,
          Barang: r.item.name,
          Lokasi: locName(db, r.locationId),
          Kategori: r.item.category,
          Aktual: r.actual,
          Layak: r.usable,
          Satuan: r.item.unit,
          Minimum: r.minimum ?? "—",
          "PO terkonfirmasi": r.incoming,
          "Transit masuk": r.transit,
          Status: r.status,
        },
      })),
    };
  if (kind === "lots")
    return {
      headers: ["SKU", "Barang", "Lokasi", "Lot", "Kedaluwarsa", "Kondisi", "Jumlah", "Satuan"],
      rows: stock.flatMap((r) =>
        r.buckets.map((b) => ({
          id: r.item.id + "-" + r.locationId + "-" + b.lotId + "-" + b.condition,
          locationId: r.locationId,
          itemId: r.item.id,
          status: b.effective,
          supplierId: r.supplierId,
          link: { page: "stock", id: r.item.id + "~" + r.locationId },
          cells: {
            SKU: r.item.sku,
            Barang: r.item.name,
            Lokasi: locName(db, r.locationId),
            Lot: b.code || "—",
            Kedaluwarsa: b.expiry || "—",
            Kondisi: b.effective,
            Jumlah: b.qty,
            Satuan: r.item.unit,
          },
        })),
      ),
    };
  if (kind === "ledger") {
    const totals = new Map<string, number>();
    const rows: ReportRow[] = [];
    for (const m of [...db.movements]
      .filter((m) => inScope(db, s, m))
      .sort((a, b) => a.at.localeCompare(b.at))) {
      const key = m.itemId + "|" + m.locationId;
      const before = totals.get(key) ?? 0;
      const after = round(before + m.qty);
      totals.set(key, after);
      const _item = db.items.find((i) => i.id === m.itemId);
      const page: PageKey =
        m.kind === "Penerimaan"
          ? "receipts"
          : m.kind === "Pengeluaran"
            ? "issues"
            : m.kind.startsWith("Transfer")
              ? "transfers"
              : m.kind === "Stock opname"
                ? "opname"
                : "stock";
      rows.push({
        id: m.id,
        locationId: m.locationId,
        itemId: m.itemId,
        at: m.at,
        type: m.kind,
        status: m.condition,
        link: { page, id: page === "stock" ? m.itemId + "~" + m.locationId : m.referenceId },
        cells: {
          Waktu: dateTime(m.at),
          Dokumen: m.reference,
          Barang: itemName(db, m.itemId),
          Lokasi: locName(db, m.locationId),
          Lot: db.lots.find((l) => l.id === m.lotId)?.code ?? "—",
          Tipe: m.kind,
          Awal: before,
          Mutasi: m.qty,
          Akhir: after,
          Satuan: m.unit,
          "Jumlah dokumen": m.transactionQty,
          "Satuan dokumen": m.transactionUnit,
          Faktor: m.factor,
          Kondisi: m.condition,
          Petugas: memberName(db, m.actor),
          Alasan: m.reason,
        },
      });
    }
    return {
      headers: [
        "Waktu",
        "Dokumen",
        "Barang",
        "Lokasi",
        "Lot",
        "Tipe",
        "Awal",
        "Mutasi",
        "Akhir",
        "Satuan",
        "Jumlah dokumen",
        "Satuan dokumen",
        "Faktor",
        "Kondisi",
        "Petugas",
        "Alasan",
      ],
      rows: rows.reverse(),
    };
  }
  if (kind === "flows") {
    const incoming: ReportRow[] = db.receipts
      .filter((r) => inScope(db, s, r))
      .flatMap((r) =>
        r.lines.map((l) => ({
          id: r.id + "-" + l.id,
          locationId: r.locationId,
          itemId: l.itemId,
          supplierId: r.supplierId,
          at: r.updatedAt,
          type: "Penerimaan",
          status: r.status,
          link: { page: "receipts", id: r.id },
          cells: {
            Waktu: dateTime(r.updatedAt),
            Dokumen: r.number,
            Tipe: "Penerimaan",
            Barang: itemName(db, l.itemId),
            Lokasi: locName(db, r.locationId),
            Pihak: orgName(db, r.supplierId),
            Jumlah: FINAL_RECEIPT.includes(r.status) ? round(l.accepted * l.factor) : 0,
            Satuan: itemUnit(db, l.itemId),
            Status: r.status,
          },
        })),
      );
    const outgoing: ReportRow[] = db.issues
      .filter((r) => inScope(db, s, r))
      .flatMap((r) =>
        r.lines.map((l) => ({
          id: r.id + "-" + l.id,
          locationId: r.locationId,
          itemId: l.itemId,
          at: r.updatedAt,
          type: "Pengeluaran",
          status: r.status,
          link: { page: "issues", id: r.id },
          cells: {
            Waktu: dateTime(r.updatedAt),
            Dokumen: r.number,
            Tipe: "Pengeluaran / " + r.type,
            Barang: itemName(db, l.itemId),
            Lokasi: locName(db, r.locationId),
            Pihak: r.recipient,
            Jumlah: l.posted,
            Satuan: itemUnit(db, l.itemId),
            Status: r.status,
          },
        })),
      );
    return {
      headers: ["Waktu", "Dokumen", "Tipe", "Barang", "Lokasi", "Pihak", "Jumlah", "Satuan", "Status"],
      rows: [...incoming, ...outgoing].sort((a, b) => b.at!.localeCompare(a.at!)),
    };
  }
  if (kind === "opname")
    return {
      headers: [
        "Periode",
        "Dokumen",
        "Lokasi",
        "Barang",
        "Lot",
        "Sistem",
        "Fisik",
        "Selisih",
        "Satuan",
        "Alasan",
        "Penyetuju",
        "Status",
      ],
      rows: db.opname
        .filter((o) => inScope(db, s, o))
        .flatMap((o) =>
          o.lines.map((l) => ({
            id: o.id + "-" + l.id,
            locationId: o.locationId,
            itemId: l.itemId,
            at: o.updatedAt,
            status: o.status,
            link: { page: "opname", id: o.id },
            cells: {
              Periode: o.period,
              Dokumen: o.number,
              Lokasi: locName(db, o.locationId),
              Barang: itemName(db, l.itemId),
              Lot: l.lotCode || "—",
              Sistem: l.snapshot,
              Fisik: l.count ?? "—",
              Selisih: l.count === null ? "—" : round(l.count - l.snapshot),
              Satuan: itemUnit(db, l.itemId),
              Alasan: l.reason || "—",
              Penyetuju: o.approvedBy ? memberName(db, o.approvedBy) : "—",
              Status: o.status,
            },
          })),
        ),
    };
  if (kind === "alarms")
    return {
      headers: [
        "Dibuka",
        "Barang",
        "Lokasi",
        "Stok layak",
        "Minimum",
        "Satuan",
        "Urgensi",
        "Tindak lanjut",
        "PO terkait",
        "Penanggung jawab",
      ],
      rows: db.alarms
        .filter((a) => inScope(db, s, a))
        .map((a) => {
          const item = db.items.find((i) => i.id === a.itemId);
          const assign = db.assignments.find((x) => x.itemId === a.itemId && x.locationId === a.locationId);
          return {
            id: a.id,
            locationId: a.locationId,
            itemId: a.itemId,
            supplierId: assign?.supplierId,
            at: a.openedAt,
            status: a.status,
            type: a.severity,
            link: { page: "alarms", id: a.id },
            cells: {
              Dibuka: dateTime(a.openedAt),
              Barang: itemName(db, a.itemId),
              Lokasi: locName(db, a.locationId),
              "Stok layak": stockBalance(db, a.itemId, a.locationId).usable,
              Minimum: assign?.minimum ?? "—",
              Satuan: item?.unit ?? "",
              Urgensi: a.severity,
              "Tindak lanjut": a.status,
              "PO terkait":
                db.orders
                  .filter((p) => a.poIds.includes(p.id))
                  .map((p) => p.number)
                  .join(", ") || "—",
              "Penanggung jawab": memberName(db, a.owner),
            },
          };
        }),
    };
  return {
    headers: [
      "Dokumen",
      "Supplier",
      "Lokasi",
      "Barang",
      "Dipesan",
      "Dikirim",
      "Diterima layak",
      "Ditolak",
      "Kurang",
      "Sisa",
      "Satuan",
      "Biaya barang",
      "Status",
    ],
    rows: db.orders
      .filter((p) => orderVisible(db, s, p))
      .flatMap((p) =>
        p.lines.map((l) => {
          const x = orderLineStats(db, p, l);
          return {
            id: p.id + "-" + l.id,
            locationId: p.locationId,
            itemId: l.itemId,
            supplierId: p.supplierId,
            at: p.createdAt,
            status: p.status,
            link: { page: "orders", id: p.id },
            cells: {
              Dokumen: p.number,
              Supplier: orgName(db, p.supplierId),
              Lokasi: locName(db, p.locationId),
              Barang: l.name,
              Dipesan: x.ordered,
              Dikirim: x.shipped,
              "Diterima layak": x.accepted,
              Ditolak: x.rejected,
              Kurang: x.missing,
              Sisa: x.remaining,
              Satuan: l.baseUnit,
              "Biaya barang": l.qty * l.price,
              Status: p.status,
            },
          };
        }),
      ),
  };
}
export function ReportsPage() {
  const { db, session, navigate, toast, target } = useApp();
  const [kind, setKind] = useState<ReportKind>(
    tabs.some((t) => t.key === target) ? (target as ReportKind) : "stock",
  );
  const [q, setQ] = useState("");
  const [loc, setLoc] = useState("");
  const [item, setItem] = useState("");
  const [category, setCategory] = useState("");
  const [supplier, setSupplier] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const storageKey = "ri-filter-" + session.orgId + "-" + session.role + "-reports";
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "{}");
      if (!target && tabs.some((t) => t.key === saved.kind)) setKind(saved.kind);
      setQ(saved.q ?? "");
      setLoc(saved.loc ?? "");
      setItem(saved.item ?? "");
      setCategory(saved.category ?? "");
      setSupplier(saved.supplier ?? "");
      setStatus(saved.status ?? "");
      setType(saved.type ?? "");
      setFrom(saved.from ?? "");
      setTo(saved.to ?? "");
    } catch {}
    setLoaded(true);
  }, [storageKey]);
  useEffect(() => {
    if (loaded)
      try {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ kind, q, loc, item, category, supplier, status, type, from, to }),
        );
      } catch {}
  }, [loaded, storageKey, kind, q, loc, item, category, supplier, status, type, from, to]);
  useEffect(() => {
    if (tabs.some((t) => t.key === target)) setKind(target as ReportKind);
  }, [target]);
  const { headers, rows } = report(db, loc ? { ...session, locationId: loc } : session, kind);
  const filtered = rows.filter(
    (r) =>
      (!q || Object.values(r.cells).join(" ").toLowerCase().includes(q.toLowerCase())) &&
      (!loc || r.locationId === loc) &&
      (!item || r.itemId === item) &&
      (!category || db.items.find((i) => i.id === r.itemId)?.category === category) &&
      (!supplier || r.supplierId === supplier) &&
      (!status || r.status === status) &&
      (!type || r.type === type) &&
      (!from || !r.at || isoDay(r.at, tzOf(db, r.locationId)) >= from) &&
      (!to || !r.at || isoDay(r.at, tzOf(db, r.locationId)) <= to),
  );
  const matrix = filtered.map((r) => headers.map((h) => r.cells[h] ?? ""));
  const title = tabs.find((t) => t.key === kind)!.label;
  const filename = "ruwang-inventory-" + kind + "-" + isoDay(db.now);
  const reset = () => {
    setQ("");
    setLoc("");
    setItem("");
    setCategory("");
    setSupplier("");
    setStatus("");
    setType("");
    setFrom("");
    setTo("");
  };
  return (
    <>
      <PageHeading
        title="Laporan"
        subtitle="Rekap operasional, kartu stok dan histori dokumen."
        actions={
          <>
            <Button
              icon={Download}
              onClick={() => {
                exportCsv(filename, headers, matrix);
                toast("CSV berhasil diekspor");
              }}
            >
              CSV
            </Button>
            <Button
              icon={FileSpreadsheet}
              variant="primary"
              onClick={() => {
                exportXlsx(filename, headers, matrix);
                toast("Excel berhasil diekspor");
              }}
            >
              XLSX
            </Button>
            <Button
              icon={Printer}
              onClick={() => {
                if (
                  !printTable(
                    "Ruwang Inventory — " + title,
                    orgName(db, session.orgId) + " · " + dateLabel(db.now),
                    headers,
                    matrix,
                  )
                )
                  toast("Jendela cetak diblokir", "warning");
              }}
            >
              Cetak
            </Button>
          </>
        }
      />
      <Panel>
        <Tabs
          tabs={tabs}
          value={kind}
          onChange={(k) => {
            setKind(k as ReportKind);
            reset();
          }}
        />
        <div className="report-filters">
          <div className="search-field">
            <Search size={17} />
            <input
              aria-label="Cari laporan"
              placeholder="Cari data laporan..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select value={loc} aria-label="Lokasi laporan" onChange={(e) => setLoc(e.target.value)}>
            <option value="">Semua lokasi aktif</option>
            {scopedLocations(db, session).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <select
            value={category}
            aria-label="Kategori laporan"
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Semua kategori</option>
            {db.categories[session.orgId]?.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select value={item} aria-label="Barang laporan" onChange={(e) => setItem(e.target.value)}>
            <option value="">Semua barang</option>
            {db.items
              .filter((i) => i.orgId === session.orgId)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
          </select>
          <select
            value={supplier}
            aria-label="Supplier laporan"
            onChange={(e) => setSupplier(e.target.value)}
          >
            <option value="">Semua supplier</option>
            {supplierLinks(db, session.orgId).map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          {rows.some((r) => r.status) && (
            <select value={status} aria-label="Status laporan" onChange={(e) => setStatus(e.target.value)}>
              <option value="">Semua status</option>
              {[...new Set(rows.map((r) => r.status).filter(Boolean))].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
          {rows.some((r) => r.type) && (
            <select value={type} aria-label="Tipe laporan" onChange={(e) => setType(e.target.value)}>
              <option value="">Semua tipe</option>
              {[...new Set(rows.map((r) => r.type).filter(Boolean))].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          {!["stock", "lots"].includes(kind) && (
            <>
              <Field label="Dari tanggal">
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="Sampai tanggal">
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </>
          )}
          <Button icon={X} variant="ghost" onClick={reset}>
            Reset filter
          </Button>
        </div>
        <div className="report-count">
          {filtered.length} baris · {title}
        </div>
        <DataTable<ReportRow>
          key={
            kind +
            "|" +
            q +
            "|" +
            loc +
            "|" +
            item +
            "|" +
            category +
            "|" +
            supplier +
            "|" +
            status +
            "|" +
            type +
            "|" +
            from +
            "|" +
            to
          }
          rows={filtered}
          rowKey={(r) => r.id}
          pageSize={15}
          columns={headers.map((h) => ({
            key: h,
            label: h,
            sort: (r) => r.cells[h],
            render: (r) =>
              h === "Status" || h === "Kondisi" || h === "Urgensi" || h === "Tindak lanjut" ? (
                <Badge status={String(r.cells[h])} />
              ) : r.link &&
                ((headers.includes("Dokumen") && h === "Dokumen") ||
                  (!headers.includes("Dokumen") && h === "Barang")) ? (
                <TextLink
                  className={h === "Dokumen" ? "table-reference" : undefined}
                  onClick={() => navigate(r.link!.page, r.link!.id)}
                >
                  {String(r.cells[h])}
                </TextLink>
              ) : typeof r.cells[h] === "number" ? (
                fmt(r.cells[h] as number)
              ) : (
                String(r.cells[h] ?? "—")
              ),
          }))}
        />
      </Panel>
    </>
  );
}
