"use client";

import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  ArrowUpRight,
  CalendarDays,
  CircleAlert,
  Clock3,
  ListChecks,
  MapPin,
  ShoppingCart,
} from "lucide-react";
import {
  ACTIVE_OPNAME,
  CLOSED_ORDER,
  FINAL_RECEIPT,
  WAREHOUSE_ROLES,
  dateLabel,
  inScope,
  isoDay,
  issueVisible,
  locName,
  orderVisible,
  orgName,
  quantity,
  stockRows,
  timeLabel,
  tzOf,
  zoneLabel,
} from "./domain";
import { navigation } from "./shell";
import { useApp } from "./store";
import { AlertBox, Badge, Button, DataTable, Empty, ItemCell, TextLink, type Column } from "./ui";

type StockRow = ReturnType<typeof stockRows>[number];
type TransactionTimes = { id: string; at: string }[];
const countByDay = (events: TransactionTimes, day: string, timezone: string) =>
  new Set(events.filter((event) => isoDay(event.at, timezone) === day).map((event) => event.id)).size;

export function WarehouseDesk() {
  const { db, session, navigate } = useApp();
  const scope = session.locationId ? locName(db, session.locationId) : "Semua lokasi";
  const timezone = tzOf(db, session.locationId, session.orgId);
  const day = isoDay(db.now, timezone);
  const rows = stockRows(db, session);
  const pages = new Set(navigation(session.role).map((item) => item.key));
  const receipts = db.receipts.filter((r) => inScope(db, session, r));
  const issues = db.issues.filter((i) => issueVisible(db, session, i));
  const activeOrders = db.orders.filter(
    (p) => orderVisible(db, session, p) && !CLOSED_ORDER.includes(p.status),
  );
  const warnings = rows
    .filter((r) => r.status === "Habis" || r.status === "Minimum")
    .sort(
      (a, b) =>
        Number(b.status === "Habis") - Number(a.status === "Habis") ||
        a.item.name.localeCompare(b.item.name, "id"),
    );
  const critical = warnings.filter((r) => r.status === "Habis").length;
  const nextOpname = db.opname
    .filter((o) => inScope(db, session, o) && !["Selesai", "Dibatalkan"].includes(o.status))
    .sort(
      (a, b) =>
        Number(ACTIVE_OPNAME.includes(b.status)) - Number(ACTIVE_OPNAME.includes(a.status)) ||
        (a.scheduledDate + "T" + a.scheduledTime).localeCompare(b.scheduledDate + "T" + b.scheduledTime),
    )[0];
  const receiptEvents = receipts
    .filter((r) => FINAL_RECEIPT.includes(r.status))
    .map((r) => ({
      id: r.id,
      at: r.history.find((e) => ["Validasi final", "Selesai"].includes(e.label))?.at ?? r.updatedAt,
    }));
  const issueIds = new Set(issues.map((r) => r.id));
  const issueEvents = db.movements
    .filter((m) => m.kind === "Pengeluaran" && issueIds.has(m.referenceId))
    .map((m) => ({ id: m.referenceId, at: m.at }));
  const recent = [
    ...receipts.map((r) => ({
      id: r.id,
      num: r.number,
      at: r.updatedAt,
      name: orgName(db, r.supplierId),
      status: r.status,
      to: "receipts" as const,
    })),
    ...issues.map((r) => ({
      id: r.id,
      num: r.number,
      at: r.updatedAt,
      name: r.recipient,
      status: r.status,
      to: "issues" as const,
    })),
  ]
    .filter((r) => pages.has(r.to))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 4);
  const canWarehouse = WAREHOUSE_ROLES.includes(session.role);
  const canPO = ["owner", "admin"].includes(session.role);
  const goToStock = (r: StockRow) => navigate("stock", r.item.id + "~" + r.locationId);
  const columns: Column<StockRow>[] = [
    {
      key: "item",
      label: "Barang",
      render: (r) => (
        <ItemCell
          item={r.item}
          detail={r.item.sku + (session.locationId ? "" : " · " + locName(db, r.locationId))}
          onClick={() => goToStock(r)}
        />
      ),
    },
    { key: "usable", label: "Stok layak / minimum", render: (r) => <StockSignal row={r} /> },
    { key: "status", label: "Status", render: (r) => <Badge status={r.status} /> },
    {
      key: "action",
      label: "",
      align: "right",
      render: (r) => (
        <button
          type="button"
          className="desk-row-arrow"
          aria-label={"Lihat stok " + r.item.name}
          onClick={() => goToStock(r)}
        >
          <ArrowUpRight size={17} />
        </button>
      ),
    },
  ];

  return (
    <div className="warehouse-desk">
      <header className="desk-heading">
        <div>
          <h1>Dashboard</h1>
          <p>
            <CalendarDays size={15} />
            {dateLabel(day, timezone, true)} <span className="desk-middle-dot" /> <MapPin size={15} />
            {scope}
          </p>
        </div>
        <div className="desk-heading-actions">
          {(canWarehouse || session.role === "operations") && (
            <Button icon={ArrowUpFromLine} onClick={() => navigate("issues", "new")}>
              Keluarkan barang
            </Button>
          )}
          {canWarehouse && (
            <Button variant="primary" icon={ArrowDownToLine} onClick={() => navigate("receipts", "new")}>
              Terima barang
            </Button>
          )}
        </div>
      </header>
      {session.role === "operations" ? (
        <section className="desk-board">
          <div className="desk-section-head">
            <div>
              <h2>Permintaan barang</h2>
              <p>Lacak penyiapan dan serah terima dari gudang.</p>
            </div>
            <TextLink onClick={() => navigate("issues")}>
              Lihat semua <ArrowRight size={16} />
            </TextLink>
          </div>
          <DataTable
            rows={issues
              .slice()
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
              .slice(0, 8)}
            rowKey={(r) => r.id}
            pagination={false}
            columns={[
              {
                key: "num",
                label: "Nomor",
                render: (r) => <TextLink onClick={() => navigate("issues", r.id)}>{r.number}</TextLink>,
              },
              { key: "to", label: "Tujuan", render: (r) => r.recipient },
              { key: "status", label: "Status", render: (r) => <Badge status={r.status} /> },
            ]}
          />
        </section>
      ) : (
        <>
          {nextOpname && ACTIVE_OPNAME.includes(nextOpname.status) && (
            <AlertBox
              title={locName(db, nextOpname.locationId) + " terkunci untuk stock opname"}
              tone="warning"
              action={<Button onClick={() => navigate("opname", nextOpname.id)}>Lihat sesi</Button>}
            >
              Draft masih bisa disiapkan. Saldo dapat diposting setelah sesi selesai.
            </AlertBox>
          )}
          <div className="desk-workspace">
            <section className="desk-board desk-stock">
              <div className="desk-figures" aria-label="Ringkasan operasional">
                <DeskFigure
                  value={new Set(rows.map((r) => r.item.id)).size}
                  label="SKU aktif"
                  onClick={() => navigate("stock")}
                />
                <DeskFigure
                  value={warnings.length}
                  label="Alarm stok"
                  tone={critical ? "danger" : warnings.length ? "warning" : undefined}
                  onClick={pages.has("alarms") ? () => navigate("alarms") : undefined}
                />
                <DeskFigure
                  value={countByDay(receiptEvents, day, timezone)}
                  label="Penerimaan hari ini"
                  onClick={() => navigate("receipts")}
                />
                <DeskFigure
                  value={countByDay(issueEvents, day, timezone)}
                  label="Pengeluaran hari ini"
                  onClick={() => navigate("issues")}
                />
                <DeskFigure
                  value={activeOrders.length}
                  label="PO aktif"
                  onClick={pages.has("orders") ? () => navigate("orders") : undefined}
                />
              </div>
              <div className="desk-section-head desk-stock-head">
                <div>
                  <h2>Stok perlu tindakan</h2>
                  <p>
                    {warnings.length ? (
                      <>
                        <CircleAlert size={14} /> {critical} habis <span className="desk-middle-dot" />{" "}
                        {warnings.length - critical} minimum
                      </>
                    ) : (
                      "Saldo layak dalam batas aman"
                    )}
                  </p>
                </div>
                {canPO && (
                  <Button variant="secondary" icon={ShoppingCart} onClick={() => navigate("alarms")}>
                    Buat PO
                  </Button>
                )}
              </div>
              <div className="desk-stock-table">
                <DataTable
                  rows={warnings.slice(0, 6)}
                  columns={columns}
                  rowKey={(r) => r.item.id + "~" + r.locationId}
                  pagination={false}
                  emptyTitle="Semua stok dalam kondisi aman"
                />
              </div>
              <div className="desk-stock-list">
                {warnings.length ? (
                  <ul aria-label="Barang perlu tindakan">
                    {warnings.slice(0, 6).map((r) => (
                      <li key={r.item.id + "~" + r.locationId}>
                        <div className="desk-stock-list-title">
                          <ItemCell
                            item={r.item}
                            detail={session.locationId ? r.item.sku : locName(db, r.locationId)}
                            onClick={() => goToStock(r)}
                          />
                          <Badge status={r.status} />
                        </div>
                        <StockSignal row={r} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty
                    title="Semua stok dalam kondisi aman"
                    text="Stok layak tersedia untuk kebutuhan operasional."
                  />
                )}
              </div>
              <div className="desk-board-foot">
                <TextLink onClick={() => navigate("stock")}>
                  Lihat persediaan <ArrowRight size={15} />
                </TextLink>
                {warnings.length > 6 && pages.has("alarms") && (
                  <TextLink onClick={() => navigate("alarms")}>
                    Semua {warnings.length} alarm <ArrowUpRight size={15} />
                  </TextLink>
                )}
              </div>
            </section>

            <aside className="desk-rail" aria-label="Jadwal dan pengadaan">
              {nextOpname ? (
                <button
                  className="opname-ticket"
                  type="button"
                  onClick={() => navigate("opname", nextOpname.id)}
                >
                  <span className="ticket-label">
                    <ListChecks size={19} /> Stock opname <ArrowUpRight size={17} />
                  </span>
                  <span className="ticket-date">
                    <strong>{Number(nextOpname.scheduledDate.slice(-2))}</strong>
                    <span>
                      {dateLabel(nextOpname.scheduledDate, tzOf(db, nextOpname.locationId), true)
                        .split(" ")
                        .slice(1)
                        .join(" ")}
                      <span>
                        <Clock3 size={13} />
                        {nextOpname.scheduledTime.replace(":", ".")}{" "}
                        {zoneLabel(tzOf(db, nextOpname.locationId))}
                      </span>
                    </span>
                  </span>
                  <span className="ticket-status">
                    <Badge status={nextOpname.status} compact />
                    <span>
                      {nextOpname.lines.length
                        ? nextOpname.lines.filter((l) => l.count !== null).length +
                          " / " +
                          nextOpname.lines.length +
                          " baris"
                        : db.assignments.filter(
                            (a) =>
                              a.locationId === nextOpname.locationId &&
                              db.items.some((i) => i.id === a.itemId && i.active),
                          ).length + " SKU"}
                    </span>
                  </span>
                </button>
              ) : (
                <section className="desk-board desk-no-schedule">
                  <h2>Stock opname</h2>
                  <p>Jadwal selesai untuk lokasi ini.</p>
                  <TextLink onClick={() => navigate("opname")}>
                    Lihat seluruh sesi <ArrowRight size={15} />
                  </TextLink>
                </section>
              )}
              {pages.has("orders") && (
                <section className="desk-board desk-orders">
                  <div className="desk-section-head">
                    <div>
                      <h2>Pesanan pembelian</h2>
                      <p>{activeOrders.length} PO aktif</p>
                    </div>
                    <TextLink onClick={() => navigate("orders")}>
                      Semua <ArrowUpRight size={15} />
                    </TextLink>
                  </div>
                  {activeOrders.length ? (
                    <ul>
                      {[...activeOrders]
                        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                        .slice(0, 4)
                        .map((p) => (
                          <li key={p.id}>
                            <button type="button" onClick={() => navigate("orders", p.id)}>
                              <span>
                                <strong>{p.number}</strong>
                                <small>{orgName(db, p.supplierId)}</small>
                              </span>
                              <Badge status={p.status} compact />
                            </button>
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <Empty
                      title="Belum ada PO aktif"
                      text="Pesanan yang sedang diproses akan muncul di sini."
                    />
                  )}
                </section>
              )}
            </aside>
          </div>

          <div className="desk-secondary">
            <section className="desk-board desk-trend">
              <Trend at={db.now} timezone={timezone} receipts={receiptEvents} issues={issueEvents} />
            </section>
            <section className="desk-board desk-activity">
              <div className="desk-section-head">
                <div>
                  <h2>Aktivitas terakhir</h2>
                </div>
                <TextLink
                  onClick={() =>
                    navigate(
                      pages.has("reports") ? "reports" : "receipts",
                      pages.has("reports") ? "flows" : "",
                    )
                  }
                >
                  Lihat semua <ArrowUpRight size={15} />
                </TextLink>
              </div>
              {recent.length ? (
                <ul>
                  {recent.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => navigate(r.to, r.id)}>
                        <span className={"desk-event-icon event-" + r.to}>
                          {r.to === "receipts" ? (
                            <ArrowDownToLine size={17} />
                          ) : (
                            <ArrowUpFromLine size={17} />
                          )}
                        </span>
                        <span className="desk-event-detail">
                          <strong>{r.to === "receipts" ? "Penerimaan" : "Pengeluaran"}</strong>
                          <small>
                            {r.num} · {r.name}
                          </small>
                        </span>
                        <span className="desk-event-status">
                          <Badge status={r.status} compact />
                          <small>{timeLabel(r.at, timezone)}</small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="Belum ada aktivitas" text="Transaksi dari lokasi ini akan muncul di sini." />
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
function DeskFigure({
  label,
  value,
  tone,
  onClick,
}: {
  label: string;
  value: number;
  tone?: "danger" | "warning";
  onClick?: () => void;
}) {
  const className = "desk-figure" + (tone ? " figure-" + tone : "");
  const content = (
    <>
      <strong>{value}</strong>
      <span>{label}</span>
    </>
  );
  return onClick ? (
    <button className={className} onClick={onClick} type="button">
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}

function StockSignal({ row: r }: { row: StockRow }) {
  const ratio = r.minimum && r.minimum > 0 ? Math.min(1, r.usable / r.minimum) : 0;
  return (
    <div className={"stock-signal " + (r.status === "Habis" ? "signal-critical" : "signal-minimum")}>
      <div className="stock-quantities">
        <strong>{quantity(r.usable, r.item.unit)}</strong>
        <span>{r.minimum === null ? "Min. —" : "Min. " + quantity(r.minimum, r.item.unit)}</span>
      </div>
      {r.minimum !== null && r.minimum > 0 && (
        <div className="stock-ruler" aria-hidden="true">
          <span style={{ width: ratio * 100 + "%" }} />
        </div>
      )}
    </div>
  );
}

function Trend({
  at,
  timezone,
  receipts,
  issues,
}: {
  at: string;
  timezone: string;
  receipts: TransactionTimes;
  issues: TransactionTimes;
}) {
  const [selected, setSelected] = useState(6);
  const format = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: timezone });
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.parse(at) - (6 - i) * 86400000);
    const key = isoDay(date.toISOString(), timezone);
    return {
      key,
      label: format.format(date),
      incoming: countByDay(receipts, key, timezone),
      outgoing: countByDay(issues, key, timezone),
    };
  });
  const active = days[selected];
  const max = Math.max(4, ...days.flatMap((d) => [d.incoming, d.outgoing]));
  return (
    <>
      <div className="desk-section-head">
        <div>
          <h2>Transaksi 7 hari</h2>
          <p>Dokumen masuk dan keluar per hari</p>
        </div>
        <div className="trend-values" aria-live="polite">
          <span>{active.label}</span>
          <strong>
            <i /> {active.incoming} masuk
          </strong>
          <strong>
            <i /> {active.outgoing} keluar
          </strong>
        </div>
      </div>
      <div className="trend-week" role="group" aria-label="Pilih tanggal transaksi">
        {days.map((d, i) => (
          <button
            key={d.key}
            className={"trend-day" + (selected === i ? " current" : "")}
            type="button"
            aria-pressed={selected === i}
            aria-label={d.label + ", " + d.incoming + " masuk, " + d.outgoing + " keluar"}
            onClick={() => setSelected(i)}
          >
            <span className="trend-columns" aria-hidden="true">
              <span style={{ height: (d.incoming / max) * 100 + "%" }} />
              <span style={{ height: (d.outgoing / max) * 100 + "%" }} />
            </span>
            <span className="trend-day-label">{d.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
