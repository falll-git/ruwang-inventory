"use client";
import { ArrowLeft, FileDown, Plus, Printer, Trash2 } from "lucide-react";
import {
  type DB,
  type Session,
  type Item,
  type ItemLine,
  type Document,
  scopedLocations,
  locName,
  dateTime,
  memberName,
} from "./domain";
import { Button, Field, Panel, Timeline, DetailPair, Badge, PageHeading } from "./ui";
import { type ReactNode } from "react";
import { exportCsv, type Cell } from "./exports";
export const uiId = () => globalThis.crypto?.randomUUID?.() ?? "line-" + Math.random().toString(36).slice(2);
export function itemsAt(db: DB, orgId: string, locationId: string) {
  return db.items.filter(
    (i) =>
      i.orgId === orgId &&
      i.active &&
      db.assignments.some((a) => a.itemId === i.id && a.locationId === locationId),
  );
}
export function newLine(db: DB, orgId: string, locId: string): ItemLine {
  const item = itemsAt(db, orgId, locId)[0];
  return { id: uiId(), itemId: item?.id ?? "", unit: item?.unit ?? "kg", factor: 1, qty: 1 };
}
export function LocationField({
  db,
  session,
  value,
  onChange,
  label = "Lokasi penyimpanan",
  disabled = false,
}: {
  db: DB;
  session: Session;
  value: string;
  onChange: (id: string) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <Field label={label} required>
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">Pilih lokasi</option>
        {scopedLocations(db, session).map((l) => (
          <option value={l.id} key={l.id}>
            {l.name} · {l.branch}
          </option>
        ))}
      </select>
    </Field>
  );
}
export function ItemPicker({
  items,
  value,
  onChange,
  disabled = false,
}: {
  items: Item[];
  value: string;
  onChange: (i: Item) => void;
  disabled?: boolean;
}) {
  return (
    <Field label="Barang" required>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const item = items.find((i) => i.id === e.target.value);
          if (item) onChange(item);
        }}
      >
        <option value="">Pilih barang</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name} · {i.sku}
          </option>
        ))}
      </select>
    </Field>
  );
}
export function UnitPicker({
  item,
  value,
  onChange,
  disabled = false,
  extra,
  shipmentUnit,
}: {
  item?: Item;
  value: string;
  onChange: (unit: string, factor: number) => void;
  disabled?: boolean;
  extra?: { unit: string; factor: number };
  shipmentUnit?: { unit: string; factor: number };
}) {
  const units = item
    ? [
        { unit: item.unit, factor: 1 },
        ...(shipmentUnit
          ? shipmentUnit.unit === item.unit
            ? []
            : [shipmentUnit]
          : item.pack && item.pack !== item.unit
            ? [{ unit: item.pack, factor: item.factor }]
            : []),
      ]
    : [];
  if (extra && !units.some((u) => u.unit === extra.unit)) units.push(extra);
  return (
    <Field label="Satuan" required>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const u = units.find((u) => u.unit === e.target.value);
          if (u) onChange(u.unit, u.factor);
        }}
      >
        {units.map((u) => (
          <option value={u.unit} key={u.unit}>
            {u.unit}
            {u.factor !== 1 ? " (" + u.factor + " " + item?.unit + ")" : ""}
          </option>
        ))}
      </select>
    </Field>
  );
}
export function LineCard({
  number,
  onRemove,
  children,
  caption,
}: {
  number: number;
  onRemove?: () => void;
  children: ReactNode;
  caption?: string;
}) {
  return (
    <div className="line-card">
      <div className="line-card-head">
        <strong>{caption ?? "Barang " + number}</strong>
        {onRemove && (
          <button
            type="button"
            className="remove-line"
            onClick={onRemove}
            aria-label={"Hapus baris " + number}
          >
            <Trash2 size={16} /> Hapus
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
export function AddLine({ onClick, label = "Tambah barang" }: { onClick: () => void; label?: string }) {
  return (
    <Button variant="secondary" className="add-line" icon={Plus} onClick={onClick}>
      {label}
    </Button>
  );
}
export function DocumentHeading({
  title,
  number,
  status,
  back,
  actions,
  subtitle,
}: {
  title: string;
  number: string;
  status: string;
  back: () => void;
  actions?: ReactNode;
  subtitle?: string;
}) {
  return (
    <>
      <button className="back-link" onClick={back}>
        <ArrowLeft size={16} /> Kembali ke daftar
      </button>
      <PageHeading
        title={title + " " + number}
        subtitle={
          <>
            <Badge status={status} />
            {subtitle && <span>{subtitle}</span>}
          </>
        }
        actions={actions}
      />
    </>
  );
}
export function DocumentMeta({ db, doc, children }: { db: DB; doc: Document; children?: ReactNode }) {
  return (
    <Panel title="Informasi dokumen">
      <div className="detail-grid">
        <DetailPair label="Nomor">{doc.number}</DetailPair>
        <DetailPair label="Lokasi">{locName(db, doc.locationId)}</DetailPair>
        <DetailPair label="Dibuat oleh">{memberName(db, doc.createdBy)}</DetailPair>
        <DetailPair label="Diperbarui">{dateTime(doc.updatedAt)}</DetailPair>
        {children}
        {doc.notes && <DetailPair label="Catatan">{doc.notes}</DetailPair>}
        {doc.attachments.length > 0 && <DetailPair label="Lampiran">{doc.attachments.join(", ")}</DetailPair>}
      </div>
    </Panel>
  );
}
export function DocumentHistory({ db, doc }: { db: DB; doc: Document }) {
  return (
    <Panel title="Riwayat dokumen">
      <Timeline history={doc.history} db={db} />
    </Panel>
  );
}
export function PrintButton({
  filename,
  headers,
  rows,
}: {
  filename: string;
  headers: string[];
  rows: Cell[][];
}) {
  return (
    <>
      <Button icon={FileDown} onClick={() => exportCsv(filename, headers, rows)}>
        Ekspor bukti
      </Button>
      <Button icon={Printer} onClick={() => window.print()}>
        Cetak bukti
      </Button>
    </>
  );
}
export function QtyConversion({ qty, factor, unit }: { qty: number; factor: number; unit: string }) {
  return (
    <span className="conversion">
      {factor !== 1
        ? qty + " × " + factor + " " + unit + " = " + Math.round(qty * factor * 1000) / 1000 + " " + unit
        : "Satuan dasar: " + unit}
    </span>
  );
}
