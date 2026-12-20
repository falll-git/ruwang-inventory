"use client";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Circle,
  Clock3,
  CalendarDays,
  Truck,
  File,
  Inbox,
  Package,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { type Tone, type History, type DB, type Item, statusTone, dateTime, memberName } from "./domain";

export function Button({
  children,
  icon: Icon,
  variant = "secondary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success" | "table";
  children?: ReactNode;
}) {
  return (
    <button type="button" className={"btn btn-" + variant + " " + className} {...props}>
      {Icon && <Icon size={17} strokeWidth={1.9} />} {children}
    </button>
  );
}
export function IconButton({
  icon: Icon,
  label,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button type="button" className={"icon-btn " + className} aria-label={label} title={label} {...props}>
      <Icon size={19} strokeWidth={1.8} />
    </button>
  );
}
export function Badge({ status, tone, compact = false }: { status: string; tone?: Tone; compact?: boolean }) {
  const t = tone ?? statusTone(status);
  const Icon =
    t === "danger"
      ? AlertCircle
      : t === "warning"
        ? AlertTriangle
        : t === "success"
          ? CheckCircle2
          : t === "info"
            ? status === "Dijadwalkan"
              ? CalendarDays
              : ["Dikirim", "Dikirim sebagian", "Dalam perjalanan"].includes(status)
                ? Truck
                : Clock3
            : Circle;
  return (
    <span className={"badge badge-" + t + (compact ? " badge-compact" : "")}>
      {compact ? (
        <span aria-hidden="true" className="badge-marker" />
      ) : (
        <Icon size={13} strokeWidth={2.25} aria-hidden="true" />
      )}
      <span>{status}</span>
    </span>
  );
}
export function AlertBox({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: Tone;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const Icon =
    tone === "danger"
      ? AlertCircle
      : tone === "warning"
        ? AlertTriangle
        : tone === "success"
          ? CheckCircle2
          : AlertCircle;
  return (
    <div className={"alert-box alert-" + tone}>
      <Icon size={21} strokeWidth={1.9} />
      <div className="alert-copy">
        <strong>{title}</strong>
        {children && <div>{children}</div>}
      </div>
      {action && <div className="alert-action">{action}</div>}
    </div>
  );
}
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      {(title || action) && (
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action && <div className="panel-actions">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
export function PageHeading({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
export function Empty({
  title = "Belum ada data",
  text = "Data akan muncul setelah transaksi atau filter yang sesuai.",
  action,
}: {
  title?: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Inbox size={24} />
      </span>
      <strong>{title}</strong>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function ItemThumb({
  item,
  size = 42,
}: {
  item: Pick<Item, "name" | "image" | "photo">;
  size?: number;
}) {
  if (item.photo)
    return (
      <span className="item-thumb" style={{ width: size, height: size }}>
        <img src={item.photo} alt={item.name} width={size} height={size} />
      </span>
    );
  const index = item.image;
  const position =
    index !== undefined
      ? ((index % 4) * 100) / 3 + "% " + (Math.floor(index / 4) * 100) / 3 + "%"
      : undefined;
  return (
    <span
      className={"item-thumb " + (position ? "has-image" : "")}
      role="img"
      aria-label={item.name}
      style={{ width: size, height: size, backgroundPosition: position }}
    >
      {position === undefined && <Package size={Math.round(size * 0.46)} strokeWidth={1.7} />}
    </span>
  );
}
export function ItemCell({
  item,
  detail,
  onClick,
}: {
  item: Item;
  detail?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div className="item-cell">
      <ItemThumb item={item} />
      <div>
        <button type="button" className="text-link item-title" onClick={onClick} disabled={!onClick}>
          {item.name}
        </button>
        <div className="muted small">{detail ?? item.sku}</div>
      </div>
    </div>
  );
}
export function Field({
  label,
  hint,
  required,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={"field " + className}>
      <span className="field-label">
        {label}
        {required && <span className="required">*</span>}
      </span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
export function NumberInput({
  value,
  onChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type"> & {
  value: number | null;
  onChange: (n: number | null) => void;
}) {
  return (
    <input
      type="number"
      step="0.001"
      min={0}
      {...props}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
    />
  );
}
export function Attachments({ values, onChange }: { values: string[]; onChange: (v: string[]) => void }) {
  const fileId = useId();
  return (
    <div className="attachments">
      <label htmlFor={fileId} className="btn btn-secondary">
        <File size={16} /> Pilih bukti / surat jalan
      </label>
      <input
        className="sr-only"
        id={fileId}
        type="file"
        multiple
        accept="image/*,.pdf,.xlsx,.csv"
        onChange={(e) => {
          onChange([...new Set([...values, ...Array.from(e.target.files ?? []).map((f) => f.name)])]);
          e.target.value = "";
        }}
      />
      {values.map((f) => (
        <div className="file-chip" key={f}>
          <File size={14} />
          {f}
          <IconButton
            icon={X}
            label={"Hapus lampiran " + f}
            onClick={() => onChange(values.filter((v) => v !== f))}
          />
        </div>
      ))}
      <p className="field-hint">Nama lampiran disimpan sebagai bukti simulasi.</p>
    </div>
  );
}
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = false,
  inbox = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  inbox?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"modal " + (inbox ? "modal-inbox" : wide ? "modal-wide modal-editor" : "")}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        closeRef.current();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current!.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
            closeRef.current();
        }
      }}
    >
      <div className="modal-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <IconButton icon={X} label="Tutup dialog" onClick={onClose} />
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-footer">{footer}</div>}
    </dialog>
  );
}
export type Column<T> = {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  align?: "right" | "center";
  actions?: boolean;
};
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  pagination = true,
  pageSize = 10,
  emptyTitle,
  onRowClick,
  mobile = "scroll",
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  pagination?: boolean;
  pageSize?: number;
  emptyTitle?: string;
  onRowClick?: (r: T) => void;
  mobile?: "scroll" | "cards";
}) {
  const [sort, setSort] = useState<{ key: string; asc: boolean } | null>(null);
  const sortable = columns.filter((column) => column.sort);
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort?.key);
    if (!col?.sort) return rows;
    return [...rows].sort((a, b) => {
      const x = col.sort!(a),
        y = col.sort!(b);
      return (
        (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "id")) *
        (sort?.asc ? 1 : -1)
      );
    });
  }, [rows, columns, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const p = Math.min(page, pages);
  const current = pagination ? sorted.slice((p - 1) * pageSize, p * pageSize) : sorted;
  if (!rows.length)
    return (
      <Empty
        title={emptyTitle ?? "Tidak ada data yang cocok"}
        text="Coba ubah filter atau tambahkan data baru."
      />
    );
  return (
    <>
      {mobile === "cards" && sortable.length > 0 && (
        <div className="table-mobile-controls">
          <label>
            <ArrowUpDown size={16} />
            <select
              aria-label="Urutkan tabel"
              value={sort ? sort.key + "|" + (sort.asc ? "asc" : "desc") : ""}
              onChange={(e) => {
                const [key, direction] = e.target.value.split("|");
                setSort(key ? { key, asc: direction === "asc" } : null);
                setPage(1);
              }}
            >
              <option value="">Urutan awal</option>
              {sortable.flatMap((c) => [
                <option value={c.key + "|asc"} key={c.key + "-asc"}>
                  {c.label} ↑
                </option>,
                <option value={c.key + "|desc"} key={c.key + "-desc"}>
                  {c.label} ↓
                </option>,
              ])}
            </select>
          </label>
        </div>
      )}
      <div
        className={
          "table-scroll inventory-table" +
          (mobile === "cards" ? " inventory-cards" : "") +
          (columns.length > 8 ? " inventory-wide" : "")
        }
        tabIndex={0}
        aria-label="Tabel data"
      >
        <table role="table">
          <thead role="rowgroup">
            <tr role="row">
              {columns.map((c) => (
                <th
                  key={c.key}
                  role="columnheader"
                  scope="col"
                  data-column={c.key}
                  data-actions={c.actions || undefined}
                  className={c.align === "right" ? "align-right" : c.align === "center" ? "align-center" : ""}
                  aria-sort={sort?.key === c.key ? (sort.asc ? "ascending" : "descending") : undefined}
                >
                  {c.sort ? (
                    <button
                      className="sort-button"
                      type="button"
                      onClick={() => {
                        setSort({ key: c.key, asc: sort?.key === c.key ? !sort.asc : true });
                        setPage(1);
                      }}
                    >
                      {c.label}
                      {sort?.key === c.key ? (
                        sort.asc ? (
                          <ArrowUp size={12} />
                        ) : (
                          <ArrowDown size={12} />
                        )
                      ) : (
                        <ArrowUpDown size={12} />
                      )}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {current.map((r) => (
              <tr
                role="row"
                key={rowKey(r)}
                className={onRowClick ? "clickable-row" : ""}
                onClick={
                  onRowClick
                    ? (e) => {
                        if (!(e.target as HTMLElement).closest("button,a,input,select")) onRowClick(r);
                      }
                    : undefined
                }
              >
                {columns.map((c) => (
                  <td
                    role="cell"
                    key={c.key}
                    data-column={c.key}
                    data-label={c.label}
                    data-actions={c.actions || undefined}
                    className={
                      c.align === "right" ? "align-right" : c.align === "center" ? "align-center" : ""
                    }
                  >
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pagination && (
        <div className="pagination">
          <span>
            {(p - 1) * pageSize + 1}–{Math.min(p * pageSize, rows.length)} dari {rows.length} data
          </span>
          <div>
            <IconButton
              icon={ChevronLeft}
              label="Halaman sebelumnya"
              disabled={p <= 1}
              onClick={() => setPage(p - 1)}
            />
            <span>
              {p} / {pages}
            </span>
            <IconButton
              icon={ChevronRight}
              label="Halaman berikutnya"
              disabled={p >= pages}
              onClick={() => setPage(p + 1)}
            />
          </div>
        </div>
      )}
    </>
  );
}
export function ListTable<T>({
  rows,
  columns,
  rowKey,
  searchText,
  statusOf,
  statuses,
  keyName,
  toolbar,
  placeholder = "Cari data...",
  onRowClick,
  pageSize = 10,
  extraFiltersActive = false,
  onResetExtraFilters,
  filterKey = "",
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  searchText: (r: T) => string;
  statusOf?: (r: T) => string;
  statuses?: string[];
  keyName: string;
  toolbar?: ReactNode;
  placeholder?: string;
  onRowClick?: (r: T) => void;
  pageSize?: number;
  extraFiltersActive?: boolean;
  onResetExtraFilters?: () => void;
  filterKey?: string;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("ri-filter-" + keyName) || "{}");
      setSearch(saved.search || "");
      setStatus(saved.status || "");
    } catch {
      setSearch("");
      setStatus("");
    }
  }, [keyName]);
  const update = (q: string, s: string) => {
    setSearch(q);
    setStatus(s);
    try {
      sessionStorage.setItem("ri-filter-" + keyName, JSON.stringify({ search: q, status: s }));
    } catch {}
  };
  const filtered = rows.filter(
    (r) =>
      (!search || searchText(r).toLowerCase().includes(search.toLowerCase())) &&
      (!status || statusOf?.(r) === status),
  );
  return (
    <div className="list-wrap">
      <div className="list-toolbar">
        <div className="search-field">
          <Search size={18} />
          <input
            aria-label="Cari data"
            placeholder={placeholder}
            value={search}
            onChange={(e) => update(e.target.value, status)}
          />
          {search && <IconButton icon={X} label="Hapus pencarian" onClick={() => update("", status)} />}
        </div>
        {statusOf && statuses && (
          <label className={"table-filter" + (status ? " filter-applied" : "")}>
            <SlidersHorizontal size={15} />
            <select
              aria-label="Filter status"
              value={status}
              onChange={(e) => update(search, e.target.value)}
            >
              <option value="">Semua status</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
        )}
        {toolbar}
        {(search || status || extraFiltersActive) && (
          <Button
            variant="ghost"
            onClick={() => {
              update("", "");
              onResetExtraFilters?.();
            }}
          >
            Reset filter
          </Button>
        )}
        <span className="toolbar-count" aria-live="polite">
          <strong>{filtered.length}</strong>
          {filtered.length !== rows.length ? " / " + rows.length : ""} hasil
        </span>
      </div>
      <DataTable
        key={search + "|" + status + "|" + filterKey}
        mobile={columns.length <= 8 ? "cards" : "scroll"}
        rows={filtered}
        columns={columns}
        rowKey={rowKey}
        pageSize={pageSize}
        onRowClick={onRowClick}
      />
    </div>
  );
}
export function Timeline({ history, db }: { history: History[]; db: DB }) {
  return (
    <div className="timeline">
      {[...history].reverse().map((h, i) => (
        <div key={h.at + "-" + i} className="timeline-row">
          <span className="timeline-dot">
            <Check size={12} />
          </span>
          <div>
            <strong>{h.label}</strong>
            {h.note && <p>{h.note}</p>}
            <span>
              {memberName(db, h.actor)} · {dateTime(h.at)}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
export function DetailPair({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="detail-pair">
      <span>{label}</span>
      <strong>{children || "—"}</strong>
    </div>
  );
}
export function TextLink({
  onClick,
  children,
  className,
}: {
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button type="button" className={className ? "text-link " + className : "text-link"} onClick={onClick}>
      {children}
    </button>
  );
}
export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: string; label: string; count?: number }[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          type="button"
          role="tab"
          aria-selected={value === t.key}
          className={value === t.key ? "active" : ""}
          key={t.key}
          tabIndex={value === t.key ? 0 : -1}
          onClick={() => onChange(t.key)}
          onKeyDown={(e) => {
            const i = tabs.indexOf(t);
            const next =
              e.key === "ArrowRight"
                ? (i + 1) % tabs.length
                : e.key === "ArrowLeft"
                  ? (i + tabs.length - 1) % tabs.length
                  : e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? tabs.length - 1
                      : -1;
            if (next < 0) return;
            e.preventDefault();
            onChange(tabs[next].key);
            e.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
          }}
        >
          {t.label}
          {t.count !== undefined && <span>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
