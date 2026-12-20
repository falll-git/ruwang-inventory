"use client";
import { useState } from "react";
import { Plus, Truck, CheckCircle2, Send, Edit3, ArrowDownToLine } from "lucide-react";
import { useApp } from "./store";
import {
  type Order,
  type OrderProposal,
  type ItemLine,
  APPROVERS,
  CLOSED_ORDER,
  orderVisible,
  orderLineStats,
  orderHasOpenExtra,
  orderTotal,
  shipmentRemaining,
  baseQty,
  round,
  quantity,
  rupiah,
  orgName,
  locName,
  dateTime,
  dateLabel,
  scopedLocations,
  supplierLinks,
  stockBalance,
  alertSuggestion,
  isoDay,
  itemName,
  itemUnit,
} from "./domain";
import {
  saveOrder,
  decideOrder,
  supplierResponse,
  markProcessing,
  shipOrder,
  cancelOrder,
  requestClosure,
  respondClosure,
  approveClosure,
  type OrderInput,
} from "./procurement-model";
import {
  Button,
  Badge,
  Panel,
  PageHeading,
  DataTable,
  ListTable,
  TextLink,
  Field,
  Modal,
  NumberInput,
  DetailPair,
  AlertBox,
  Empty,
} from "./ui";
import {
  LocationField,
  ItemPicker,
  UnitPicker,
  LineCard,
  AddLine,
  DocumentHeading,
  DocumentMeta,
  DocumentHistory,
  PrintButton,
  itemsAt,
  newLine,
  QtyConversion,
} from "./form-parts";
const statuses = [
  "Draft",
  "Menunggu persetujuan",
  "Menunggu supplier",
  "Revisi",
  "Terkonfirmasi",
  "Diproses",
  "Dikirim",
  "Dikirim sebagian",
  "Diterima sebagian",
  "Selisih",
  "Selesai",
  "Ditutup sebagian",
  "Ditolak",
  "Dibatalkan",
];
const canShip = ["Terkonfirmasi", "Diproses", "Dikirim", "Dikirim sebagian", "Diterima sebagian", "Selisih"];
export function OrdersPage() {
  const { db, session, target, navigate } = useApp();
  const supplier = session.role === "supplier";
  const can = ["owner", "admin"].includes(session.role);
  const rows = db.orders
    .filter((p) => orderVisible(db, session, p))
    .filter((p) => !supplier || !["Draft", "Menunggu persetujuan"].includes(p.status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const p = rows.find((p) => p.id === target);
  if (p) return <OrderDetail key={p.id} po={p} />;
  const open = can && (target === "new" || target.startsWith("new-alarm:") || target.startsWith("new-item:"));
  return (
    <>
      <PageHeading
        title="Pesanan pembelian"
        subtitle={
          supplier
            ? "Tinjau pesanan toko, konfirmasi dan atur pengiriman."
            : "Kelola PO dari kebutuhan stok sampai barang diterima."
        }
        actions={
          can ? (
            <Button icon={Plus} variant="primary" onClick={() => navigate("orders", "new")}>
              Buat PO
            </Button>
          ) : undefined
        }
      />
      <div className="mini-summary">
        <span>
          <b>{rows.filter((p) => p.status === "Menunggu supplier").length}</b> Menunggu supplier
        </span>
        <span>
          <b>{rows.filter((p) => canShip.includes(p.status)).length}</b> Dalam proses
        </span>
        <span>
          <b>{rows.filter((p) => p.status === "Selisih").length}</b> Selisih
        </span>
        <span>
          <b>{rows.filter((p) => CLOSED_ORDER.includes(p.status)).length}</b> Riwayat selesai
        </span>
      </div>
      <Panel>
        <ListTable
          rows={rows}
          keyName={session.orgId + "-po"}
          rowKey={(p) => p.id}
          searchText={(p) =>
            p.number +
            " " +
            orgName(db, supplier ? p.orgId : p.supplierId) +
            " " +
            p.lines.map((l) => l.name).join(" ")
          }
          statusOf={(p) => p.status}
          statuses={
            supplier ? statuses.filter((s) => s !== "Draft" && s !== "Menunggu persetujuan") : statuses
          }
          columns={[
            {
              key: "number",
              label: "Nomor PO",
              sort: (p) => p.number,
              render: (p) => (
                <TextLink className="table-reference" onClick={() => navigate("orders", p.id)}>
                  {p.number}
                </TextLink>
              ),
            },
            {
              key: "partner",
              label: supplier ? "Toko" : "Supplier",
              render: (p) => orgName(db, supplier ? p.orgId : p.supplierId),
            },
            { key: "location", label: "Tujuan", render: (p) => locName(db, p.locationId) },
            {
              key: "date",
              label: "Estimasi",
              sort: (p) => p.expectedDate,
              render: (p) => dateLabel(p.expectedDate),
            },
            {
              key: "total",
              label: "Total PO",
              sort: (p) => orderTotal(p),
              render: (p) => <b>{rupiah(orderTotal(p))}</b>,
            },
            { key: "status", label: "Status", render: (p) => <Badge status={p.status} /> },
          ]}
        />
      </Panel>
      {open && <OrderForm target={target} onClose={() => navigate("orders")} />}
    </>
  );
}
function OrderDetail({ po: p }: { po: Order }) {
  const { db, session, navigate, run, confirm } = useApp();
  const supplier = session.role === "supplier";
  const admin = ["owner", "admin"].includes(session.role);
  const approver = APPROVERS.includes(session.role);
  const external = Boolean(db.organizations.find((o) => o.id === p.supplierId)?.external);
  const [edit, setEdit] = useState(false),
    [proposal, setProposal] = useState(false),
    [ship, setShip] = useState(false),
    [externalResponse, setExternalResponse] = useState(false),
    [closure, setClosure] = useState(false);
  const shipments = db.shipments.filter((sh) => sh.poId === p.id);
  const receipts = db.receipts.filter(
    (r) => r.poId === p.id && ["Selesai", "Selesai dengan selisih", "Ditolak seluruhnya"].includes(r.status),
  );
  const pending = p.lines.map((l) => orderLineStats(db, p, l));
  const readyShip = canShip.includes(p.status) && pending.some((x) => x.toShip > 0) && !p.closure;
  const canClose =
    admin &&
    canShip.includes(p.status) &&
    !p.closure &&
    !orderHasOpenExtra(db, p.id) &&
    pending.some((x) => x.remaining > 0) &&
    pending.every((x) => x.incoming === 0 && !x.unresolvedReturn);
  const decision = (action: "approve" | "revise" | "reject", reason = "") =>
    run((d, s) => decideOrder(d, s, p.id, action, reason)).ok;
  return (
    <>
      <DocumentHeading
        title="Purchase order"
        number={p.number}
        status={p.status}
        subtitle={orgName(db, supplier ? p.orgId : p.supplierId) + " · Versi " + p.version}
        back={() => navigate("orders")}
        actions={
          <>
            <PrintButton
              filename={p.number}
              headers={[
                "Dokumen",
                "Toko",
                "Supplier",
                "Tujuan",
                "Versi",
                "Barang",
                "Jumlah",
                "Satuan",
                "Harga satuan",
                "Subtotal",
                "Biaya kirim",
                "Nilai pesanan",
                "Status",
              ]}
              rows={p.lines.map((l, i) => [
                p.number,
                orgName(db, p.orgId),
                orgName(db, p.supplierId),
                locName(db, p.locationId),
                p.version,
                l.name,
                l.qty,
                l.unit,
                l.price,
                l.price * l.qty,
                i === 0 ? p.shippingCost : 0,
                i === 0 ? orderTotal(p) : 0,
                p.status,
              ])}
            />
            {admin && (p.status === "Draft" || (p.status === "Revisi" && !p.proposal)) && (
              <Button icon={Edit3} variant="primary" onClick={() => setEdit(true)}>
                Edit / ajukan PO
              </Button>
            )}
            {approver && (p.status === "Menunggu persetujuan" || (p.status === "Revisi" && p.proposal)) && (
              <>
                <Button
                  onClick={() =>
                    confirm({
                      title: "Minta revisi PO?",
                      description: "Catatan dikembalikan kepada admin toko untuk diperbaiki.",
                      tone: "warning",
                      reason: true,
                      label: "Minta revisi",
                      run: (r) => decision("revise", r),
                    })
                  }
                >
                  Minta revisi
                </Button>
                <Button
                  variant="danger"
                  onClick={() =>
                    confirm({
                      title: "Tolak pesanan?",
                      description: "Pesanan ditolak dengan alasan tercatat.",
                      tone: "danger",
                      reason: true,
                      label: "Tolak PO",
                      run: (r) => decision("reject", r),
                    })
                  }
                >
                  Tolak
                </Button>
                <Button
                  icon={CheckCircle2}
                  variant="primary"
                  onClick={() =>
                    confirm({
                      title: "Setujui & kirim PO?",
                      description:
                        "PO dikirim ke supplier untuk dikonfirmasi. Saldo persediaan belum berubah.",
                      tone: "info",
                      label: "Setujui dan kirim",
                      run: () => decision("approve"),
                    })
                  }
                >
                  Setujui & kirim
                </Button>
              </>
            )}
            {supplier && p.status === "Menunggu supplier" && (
              <>
                <Button
                  variant="danger"
                  onClick={() =>
                    confirm({
                      title: "Tolak pesanan toko?",
                      description: "Toko akan menerima alasan penolakan.",
                      tone: "danger",
                      reason: true,
                      label: "Tolak pesanan",
                      run: (r) => run((d, s) => supplierResponse(d, s, p.id, "reject", r)).ok,
                    })
                  }
                >
                  Tolak
                </Button>
                <Button onClick={() => setProposal(true)}>Usulkan perubahan</Button>
                <Button
                  icon={CheckCircle2}
                  variant="primary"
                  onClick={() =>
                    confirm({
                      title: "Konfirmasi PO?",
                      description: "Setujui jumlah, harga, dan jadwal pesanan versi " + p.version + ".",
                      label: "Konfirmasi pesanan",
                      run: () =>
                        run((d, s) => supplierResponse(d, s, p.id, "confirm"), "Pesanan dikonfirmasi").ok,
                    })
                  }
                >
                  Konfirmasi pesanan
                </Button>
              </>
            )}
            {admin && external && p.status === "Menunggu supplier" && (
              <Button variant="primary" onClick={() => setExternalResponse(true)}>
                Catat konfirmasi eksternal
              </Button>
            )}
            {(supplier || (admin && external)) && p.status === "Terkonfirmasi" && (
              <Button onClick={() => run((d, s) => markProcessing(d, s, p.id), "Pesanan diproses")}>
                Mulai proses
              </Button>
            )}
            {(supplier || (admin && external)) && readyShip && (
              <Button variant="primary" icon={Truck} onClick={() => setShip(true)}>
                Buat pengiriman
              </Button>
            )}
            {admin && canClose && <Button onClick={() => setClosure(true)}>Ajukan penutupan sisa</Button>}
            {supplier && p.closure && !p.closure.supplierAgreed && (
              <>
                <Button
                  variant="danger"
                  onClick={() =>
                    confirm({
                      title: "Tolak penutupan sisa?",
                      description: "Kewajiban PO tetap berjalan.",
                      reason: true,
                      tone: "danger",
                      label: "Tolak penutupan",
                      run: (r) => run((d, s) => respondClosure(d, s, p.id, false, r)).ok,
                    })
                  }
                >
                  Tolak penutupan
                </Button>
                <Button
                  variant="primary"
                  onClick={() =>
                    confirm({
                      title: "Setujui penutupan sisa?",
                      description: p.closure!.reason,
                      label: "Setuju",
                      tone: "warning",
                      run: () => run((d, s) => respondClosure(d, s, p.id, true)).ok,
                    })
                  }
                >
                  Setuju tutup sisa
                </Button>
              </>
            )}
            {approver && p.closure?.supplierAgreed && (
              <>
                <Button
                  onClick={() =>
                    confirm({
                      title: "Tolak penutupan sisa?",
                      description: "PO tetap berjalan.",
                      reason: true,
                      tone: "danger",
                      label: "Tolak",
                      run: (r) => run((d, s) => approveClosure(d, s, p.id, false, r)).ok,
                    })
                  }
                >
                  Tolak penutupan
                </Button>
                <Button
                  variant="primary"
                  onClick={() =>
                    confirm({
                      title: "Setujui penutupan sisa PO?",
                      description:
                        "Kewajiban yang belum diterima ditutup secara resmi dengan catatan persetujuan kedua pihak.",
                      tone: "warning",
                      label: "Setujui penutupan",
                      run: () => run((d, s) => approveClosure(d, s, p.id, true)).ok,
                    })
                  }
                >
                  Setujui penutupan
                </Button>
              </>
            )}
            {!supplier &&
              ["owner", "admin", "head"].includes(session.role) &&
              ["Draft", "Menunggu persetujuan", "Menunggu supplier", "Revisi"].includes(p.status) &&
              !shipments.length && (
                <Button
                  variant="danger"
                  onClick={() =>
                    confirm({
                      title: "Batalkan PO?",
                      description: "Pesanan dan histori pembatalan tetap tercatat.",
                      tone: "danger",
                      reason: true,
                      label: "Batalkan PO",
                      run: (r) => run((d, s) => cancelOrder(d, s, p.id, r)).ok,
                    })
                  }
                >
                  Batalkan PO
                </Button>
              )}
          </>
        }
      />
      {p.status === "Selisih" && (
        <AlertBox tone="warning" title="Selisih penerimaan perlu diselesaikan">
          Periksa jumlah ditolak, kurang, penggantian, dan retur fisik pada hasil penerimaan toko.
        </AlertBox>
      )}
      {p.closure && (
        <AlertBox
          tone="warning"
          title={p.closure.supplierAgreed ? "Menunggu persetujuan penutupan" : "Penutupan sisa diajukan"}
        >
          {p.closure.reason}
        </AlertBox>
      )}
      {p.proposal && (
        <Panel title="Usulan perubahan supplier" subtitle={p.proposal.reason}>
          <DataTable
            rows={p.proposal.lines}
            rowKey={(l) => l.id}
            pagination={false}
            columns={[
              { key: "name", label: "Barang", render: (l) => l.name },
              {
                key: "old",
                label: "Jumlah semula",
                render: (l) => quantity(p.lines.find((x) => x.id === l.id)?.qty ?? 0, l.unit),
              },
              { key: "new", label: "Jumlah diusulkan", render: (l) => <b>{quantity(l.qty, l.unit)}</b> },
              { key: "price", label: "Harga diusulkan", render: (l) => rupiah(l.price) },
            ]}
          />
          <div className="detail-grid">
            <DetailPair label="Estimasi baru">{dateLabel(p.proposal.expectedDate)}</DetailPair>
            <DetailPair label="Biaya kirim">{rupiah(p.proposal.shippingCost)}</DetailPair>
          </div>
        </Panel>
      )}
      <div className="two-grid">
        <DocumentMeta db={db} doc={p}>
          <DetailPair label="Toko">{orgName(db, p.orgId)}</DetailPair>
          <DetailPair label="Supplier">{orgName(db, p.supplierId)}</DetailPair>
          <DetailPair label="Estimasi pengiriman">{dateLabel(p.expectedDate)}</DetailPair>
          <DetailPair label="Total PO">{rupiah(orderTotal(p))}</DetailPair>
          <DetailPair label="Referensi eksternal">{p.externalRef || "—"}</DetailPair>
        </DocumentMeta>
        <DocumentHistory db={db} doc={p} />
      </div>
      <Panel
        title="Barang dipesan & pemenuhan"
        subtitle="Jumlah pemenuhan dan sisa menggunakan satuan dasar masing-masing barang."
      >
        <DataTable
          rows={p.lines}
          rowKey={(l) => l.id}
          pagination={false}
          columns={[
            {
              key: "name",
              label: "Barang",
              render: (l) => (
                <div>
                  <strong>{l.name}</strong>
                  <div className="muted small">{l.sku}</div>
                </div>
              ),
            },
            {
              key: "qty",
              label: "Dipesan",
              render: (l) => (
                <div>
                  <b>{quantity(l.qty, l.unit)}</b>
                  <div className="muted small">{quantity(baseQty(l), l.baseUnit)}</div>
                </div>
              ),
            },
            { key: "price", label: "Harga / kemasan", render: (l) => rupiah(l.price) },
            {
              key: "shipped",
              label: "Dikirim kumulatif",
              render: (l) => quantity(orderLineStats(db, p, l).shipped, l.baseUnit),
            },
            {
              key: "accepted",
              label: "Diterima layak",
              render: (l) => (
                <b className="text-success">{quantity(orderLineStats(db, p, l).accepted, l.baseUnit)}</b>
              ),
            },
            {
              key: "reject",
              label: "Ditolak / kurang",
              render: (l) => {
                const x = orderLineStats(db, p, l);
                return quantity(x.rejected, l.baseUnit) + " / " + quantity(x.missing, l.baseUnit);
              },
            },
            {
              key: "remain",
              label: "Sisa kewajiban",
              render: (l) => <b>{quantity(orderLineStats(db, p, l).remaining, l.baseUnit)}</b>,
            },
            { key: "total", label: "Subtotal", render: (l) => rupiah(l.qty * l.price) },
          ]}
        />
        <div className="total-row">
          <span>Biaya pengiriman {rupiah(p.shippingCost)}</span>
          <strong>Total {rupiah(orderTotal(p))}</strong>
        </div>
      </Panel>
      <div className="two-grid">
        <Panel title="Pengiriman & surat jalan">
          {shipments.length ? (
            <div className="compact-list">
              {shipments.map((sh) => (
                <div className="compact-row" key={sh.id}>
                  <div>
                    <strong>{sh.deliveryRef}</strong>
                    <span>
                      {sh.number} · ETA {dateLabel(sh.eta)}
                    </span>
                  </div>
                  {supplier ? (
                    <Button variant="ghost" onClick={() => navigate("shipments", sh.id)}>
                      Detail
                    </Button>
                  ) : sh.lines.some((l) => shipmentRemaining(db, sh, l) > 0) &&
                    WAREHOUSE_CAN(session.role) ? (
                    <Button
                      variant="primary"
                      icon={ArrowDownToLine}
                      onClick={() => navigate("receipts", "new-shipment:" + sh.id)}
                    >
                      Terima
                    </Button>
                  ) : (
                    <Badge
                      status={
                        sh.lines.some((l) => shipmentRemaining(db, sh, l) > 0) ? "Dikirim" : "Diperiksa"
                      }
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Belum ada pengiriman" />
          )}
        </Panel>
        <Panel title="Respons penerimaan toko">
          {receipts.length ? (
            <div className="compact-list">
              {receipts.map((r) => (
                <div className="compact-row" key={r.id}>
                  <div>
                    <strong>
                      {supplier ? (
                        r.number
                      ) : (
                        <TextLink onClick={() => navigate("receipts", r.id)}>{r.number}</TextLink>
                      )}
                    </strong>
                    <span>
                      {r.lines
                        .map((l) => itemName(db, l.itemId) + ": " + quantity(l.accepted, l.unit) + " layak")
                        .join(" · ")}
                    </span>
                    {r.lines
                      .filter((l) => l.reason)
                      .map((l) => (
                        <small key={l.id}>
                          {l.reason}{" "}
                          {l.delivered > l.accepted
                            ? l.returnResolved
                              ? "· Retur selesai"
                              : "· Retur tertunda"
                            : ""}
                        </small>
                      ))}
                  </div>
                  <Badge status={r.status} />
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Belum ada hasil QC" />
          )}
        </Panel>
      </div>
      {!!p.versions?.length && (
        <Panel title="Versi persetujuan PO">
          <DataTable
            rows={p.versions}
            rowKey={(v) => String(v.version)}
            pagination={false}
            columns={[
              { key: "version", label: "Versi", render: (v) => v.version },
              { key: "date", label: "Disetujui", render: (v) => dateTime(v.approvedAt) },
              {
                key: "items",
                label: "Barang & jumlah",
                render: (v) => v.lines.map((l) => l.name + " · " + quantity(l.qty, l.unit)).join(", "),
              },
              { key: "eta", label: "Estimasi", render: (v) => dateLabel(v.expectedDate) },
              { key: "total", label: "Total", render: (v) => rupiah(orderTotal(v)) },
              { key: "note", label: "Catatan", render: (v) => v.reason || "—" },
            ]}
          />
        </Panel>
      )}
      {edit && <OrderForm po={p} onClose={() => setEdit(false)} />}
      {proposal && <ProposalForm po={p} onClose={() => setProposal(false)} />}
      {ship && <ShipmentForm po={p} onClose={() => setShip(false)} />}
      {externalResponse && <ExternalResponse po={p} onClose={() => setExternalResponse(false)} />}
      {closure && <ClosureForm po={p} onClose={() => setClosure(false)} />}
    </>
  );
}
const WAREHOUSE_CAN = (role: string) => ["owner", "admin", "warehouse"].includes(role);
function OrderForm({ po, target = "", onClose }: { po?: Order; target?: string; onClose: () => void }) {
  const { db, session, run, navigate } = useApp();
  const alarm = target.startsWith("new-alarm:")
    ? db.alarms.find((a) => a.id === target.slice(10) && a.orgId === session.orgId)
    : undefined;
  const [manualItem, manualLoc] = target.startsWith("new-item:") ? target.slice(9).split("~") : ["", ""];
  const loc =
    po?.locationId ??
    alarm?.locationId ??
    (manualLoc || session.locationId || scopedLocations(db, session)[0]?.id || "");
  const preferred = db.assignments.find(
    (a) => a.itemId === (alarm?.itemId || manualItem) && a.locationId === loc,
  );
  const supplierId =
    po?.supplierId ?? (preferred?.supplierId || supplierLinks(db, session.orgId)[0]?.id || "");
  function makeLine(
    locId: string,
    supId: string,
    itemId?: string,
    qty?: number,
  ): ItemLine & { price: number } {
    const base = newLine(db, session.orgId, locId);
    const item = db.items.find((i) => i.id === (itemId || base.itemId));
    const offer = db.offerLinks
      .filter((x) => x.storeId === session.orgId && x.itemId === item?.id && x.verified)
      .map((x) => db.offers.find((o) => o.id === x.offerId && o.supplierId === supId && o.active))
      .find(Boolean);
    return {
      ...base,
      itemId: item?.id ?? "",
      unit: offer?.pack ?? item?.pack ?? base.unit,
      factor: offer?.factor ?? item?.factor ?? 1,
      qty: qty ?? 1,
      price: offer?.price ?? 0,
    };
  }
  const first = makeLine(loc, supplierId, alarm?.itemId || manualItem || undefined);
  if (alarm && preferred) {
    const suggested = alertSuggestion(
      db,
      preferred,
      stockBalance(db, preferred.itemId, preferred.locationId).usable,
      first.factor,
    );
    first.qty = suggested ?? 1;
  }
  const [form, setForm] = useState<OrderInput>(
    po
      ? { ...po, lines: po.lines.map((l) => ({ ...l })) }
      : {
          locationId: loc,
          supplierId,
          expectedDate: isoDay(new Date(Date.parse(db.now) + 2 * 86400000).toISOString()),
          shippingCost: 0,
          notes: "",
          alarmIds: alarm ? [alarm.id] : [],
          lines: [first],
        },
  );
  const [error, setError] = useState("");
  const patch = (p: Partial<OrderInput>) => setForm((f) => ({ ...f, ...p }));
  const update = (i: number, p: Partial<ItemLine & { price: number }>) =>
    setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) }));
  const submit = (send: boolean) => {
    const r = run(
      (d, s) => saveOrder(d, s, form, send, po?.id),
      send ? "PO diajukan untuk persetujuan" : "Draft PO disimpan",
    );
    if (r.ok) {
      onClose();
      navigate("orders", r.value.id);
    } else setError(r.error);
  };
  return (
    <Modal
      title={po ? "Edit pesanan pembelian" : "Buat pesanan pembelian"}
      subtitle="Pilih supplier, barang, kemasan dan estimasi pengiriman."
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button onClick={() => submit(false)}>Simpan draft</Button>
          <Button variant="primary" icon={Send} onClick={() => submit(true)}>
            Ajukan persetujuan
          </Button>
        </>
      }
    >
      {alarm && (
        <AlertBox title="PO dari alarm stok" tone="warning">
          Saran jumlah memperhitungkan stok layak dan PO terkonfirmasi.{" "}
          {first.qty === 0
            ? "Sisa pesanan sudah memenuhi target. Isi jumlah secara sadar jika tetap perlu membeli."
            : "Sesuaikan jumlah sesuai kebutuhan."}
        </AlertBox>
      )}
      <div className="form-grid">
        <LocationField
          db={db}
          session={session}
          value={form.locationId}
          onChange={(locationId) =>
            patch({ locationId, lines: [makeLine(locationId, form.supplierId)], alarmIds: [] })
          }
        />
        <Field label="Supplier" required>
          <select
            value={form.supplierId}
            onChange={(e) =>
              patch({
                supplierId: e.target.value,
                lines: form.lines.map((l) => ({
                  ...makeLine(form.locationId, e.target.value, l.itemId, l.qty),
                  id: l.id,
                })),
              })
            }
          >
            <option value="">Pilih supplier</option>
            {supplierLinks(db, session.orgId).map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Estimasi pengiriman" required>
          <input
            type="date"
            value={form.expectedDate}
            onChange={(e) => patch({ expectedDate: e.target.value })}
          />
        </Field>
        <Field label="Biaya kirim (Rp)">
          <NumberInput value={form.shippingCost} step="1" onChange={(n) => patch({ shippingCost: n ?? 0 })} />
        </Field>
      </div>
      <div className="form-divider">Daftar barang dipesan</div>
      {form.lines.map((l, i) => {
        const item = db.items.find((i) => i.id === l.itemId);
        const catalogPack = item ? makeLine(form.locationId, form.supplierId, item.id) : undefined;
        return (
          <LineCard
            key={l.id}
            number={i + 1}
            onRemove={
              form.lines.length > 1 ? () => patch({ lines: form.lines.filter((_, j) => j !== i) }) : undefined
            }
          >
            <div className="form-grid cols-3">
              <ItemPicker
                items={itemsAt(db, session.orgId, form.locationId)}
                value={l.itemId}
                onChange={(item) =>
                  update(i, { ...makeLine(form.locationId, form.supplierId, item.id), id: l.id })
                }
              />
              <UnitPicker
                item={item}
                value={l.unit}
                shipmentUnit={catalogPack}
                extra={{ unit: l.unit, factor: l.factor }}
                onChange={(unit, factor) => {
                  const qty = round((l.qty * l.factor) / factor);
                  if (round(qty * factor) !== round(l.qty * l.factor)) {
                    setError("Pilih satuan dasar agar jumlah pesanan tetap presisi.");
                    return;
                  }
                  setError("");
                  update(i, { qty, unit, factor, price: Math.round((l.price / l.factor) * factor) });
                }}
              />
              <Field label="Jumlah kemasan" required>
                <NumberInput value={l.qty} onChange={(n) => update(i, { qty: n ?? 0 })} />
              </Field>
              <Field label="Harga satuan (Rp)" required>
                <NumberInput value={l.price} step="1" onChange={(n) => update(i, { price: n ?? 0 })} />
              </Field>
              <DetailPair label="Subtotal">{rupiah(l.qty * l.price)}</DetailPair>
            </div>
            <QtyConversion qty={l.qty} factor={l.factor} unit={item?.unit ?? l.unit} />
          </LineCard>
        );
      })}
      <AddLine
        onClick={() => patch({ lines: [...form.lines, makeLine(form.locationId, form.supplierId)] })}
      />
      <Field label="Catatan kepada supplier">
        <textarea rows={2} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
      </Field>
      <div className="total-row">
        <span>Estimasi total pesanan</span>
        <strong>{rupiah(form.lines.reduce((n, l) => n + l.qty * l.price, form.shippingCost))}</strong>
      </div>
      {error && (
        <AlertBox title="Periksa pesanan" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function ProposalForm({ po: p, onClose }: { po: Order; onClose: () => void }) {
  const { db, run } = useApp();
  const [form, setForm] = useState<OrderProposal>({
    lines: p.lines.map((l) => ({ ...l })),
    expectedDate: p.expectedDate,
    shippingCost: p.shippingCost,
    reason: "",
    proposedAt: db.now,
  });
  const [error, setError] = useState("");
  return (
    <Modal
      title="Usulkan perubahan PO"
      subtitle={p.number}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run(
                (db, s) => supplierResponse(db, s, p.id, "propose", "", form),
                "Usulan dikirim ke toko",
              );
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Kirim usulan
          </Button>
        </>
      }
    >
      {form.lines.map((l, i) => (
        <LineCard key={l.id} number={i + 1} caption={l.name}>
          <div className="form-grid">
            <Field label={"Jumlah baru (" + l.unit + ")"}>
              <NumberInput
                value={l.qty}
                onChange={(n) =>
                  setForm({ ...form, lines: form.lines.map((x, j) => (j === i ? { ...x, qty: n ?? 0 } : x)) })
                }
              />
            </Field>
            <Field label="Harga baru (Rp)">
              <NumberInput
                value={l.price}
                step="1"
                onChange={(n) =>
                  setForm({
                    ...form,
                    lines: form.lines.map((x, j) => (j === i ? { ...x, price: n ?? 0 } : x)),
                  })
                }
              />
            </Field>
          </div>
        </LineCard>
      ))}
      <div className="form-grid">
        <Field label="Estimasi baru">
          <input
            type="date"
            value={form.expectedDate}
            onChange={(e) => setForm({ ...form, expectedDate: e.target.value })}
          />
        </Field>
        <Field label="Biaya pengiriman">
          <NumberInput
            value={form.shippingCost}
            onChange={(n) => setForm({ ...form, shippingCost: n ?? 0 })}
          />
        </Field>
        <Field label="Alasan perubahan" required className="span-full">
          <textarea
            rows={3}
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
          />
        </Field>
      </div>
      {error && (
        <AlertBox title="Periksa usulan" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function ShipmentForm({ po: p, onClose }: { po: Order; onClose: () => void }) {
  const { db, run } = useApp();
  const rows = p.lines.filter((l) => orderLineStats(db, p, l).toShip > 0);
  const [qty, setQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(rows.map((l) => [l.id, round(orderLineStats(db, p, l).toShip / l.factor)])),
  );
  const [ref, setRef] = useState("");
  const [eta, setEta] = useState(p.expectedDate);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal
      title="Buat surat jalan & pengiriman"
      subtitle={p.number + " · " + locName(db, p.locationId)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            icon={Truck}
            variant="primary"
            onClick={() => {
              const r = run(
                (db, s) => shipOrder(db, s, { poId: p.id, deliveryRef: ref, eta, notes, quantities: qty }),
                "Pengiriman dicatat dan toko diberi notifikasi",
              );
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Tandai dikirim
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Nomor surat jalan" required>
          <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="SJ-202612-..." />
        </Field>
        <Field label="Estimasi tiba" required>
          <input type="date" value={eta} onChange={(e) => setEta(e.target.value)} />
        </Field>
      </div>
      {rows.map((l) => (
        <Field
          key={l.id}
          label={l.name + " (" + l.unit + ")"}
          hint={"Sisa dapat dikirim: " + quantity(orderLineStats(db, p, l).toShip, l.baseUnit)}
        >
          <NumberInput value={qty[l.id]} onChange={(n) => setQty({ ...qty, [l.id]: n ?? 0 })} />
        </Field>
      ))}
      <Field label="Catatan pengiriman">
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error && (
        <AlertBox title="Periksa pengiriman" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function ExternalResponse({ po, onClose }: { po: Order; onClose: () => void }) {
  const { run } = useApp();
  const [ref, setRef] = useState("");
  const [status, setStatus] = useState("confirm");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal
      title="Catat tanggapan supplier eksternal"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((db, s) =>
                supplierResponse(db, s, po.id, status as "confirm" | "reject", reason, undefined, ref),
              );
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Simpan konfirmasi
          </Button>
        </>
      }
    >
      <Field label="Referensi komunikasi" required>
        <input value={ref} onChange={(e) => setRef(e.target.value)} />
      </Field>
      <Field label="Tanggapan">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="confirm">Dikonfirmasi</option>
          <option value="reject">Ditolak</option>
        </select>
      </Field>
      <Field label="Alasan / catatan">
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {error && (
        <AlertBox title="Periksa tanggapan" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function ClosureForm({ po, onClose }: { po: Order; onClose: () => void }) {
  const { db, run } = useApp();
  const [reason, setReason] = useState("");
  const [ref, setRef] = useState("");
  const external = db.organizations.find((o) => o.id === po.supplierId)?.external;
  const [error, setError] = useState("");
  return (
    <Modal
      title="Ajukan penutupan sisa PO"
      subtitle="Sisa yang belum diterima akan ditinjau kedua pihak."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={() => {
              const r = run((d, s) => requestClosure(d, s, po.id, reason, ref));
              if (r.ok) onClose();
              else setError(r.error);
            }}
          >
            Ajukan penutupan
          </Button>
        </>
      }
    >
      <Field label="Alasan penutupan" required>
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {external && (
        <Field label="Referensi persetujuan supplier" required>
          <input value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
      )}
      {error && (
        <AlertBox title="Periksa penutupan" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
export function ShipmentsPage() {
  const { db, session, target, navigate } = useApp();
  const rows = db.shipments.filter((sh) => sh.supplierId === session.orgId);
  const selected = rows.find((sh) => sh.id === target);
  if (selected) {
    const p = db.orders.find((p) => p.id === selected.poId)!;
    return (
      <>
        <DocumentHeading
          title="Pengiriman"
          number={selected.number}
          status={
            selected.lines.some((l) => shipmentRemaining(db, selected, l) > 0) ? "Dikirim" : "Diperiksa"
          }
          back={() => navigate("shipments")}
          actions={
            <PrintButton
              filename={selected.number}
              headers={["Surat jalan", "PO", "Tujuan", "Barang", "Jumlah dikirim", "Satuan", "Estimasi tiba"]}
              rows={selected.lines.map((l) => [
                selected.deliveryRef,
                p.number,
                locName(db, selected.locationId),
                itemName(db, l.itemId),
                l.qty,
                l.unit,
                selected.eta,
              ])}
            />
          }
        />
        <Panel title="Surat jalan">
          <div className="detail-grid">
            <DetailPair label="Nomor surat jalan">{selected.deliveryRef}</DetailPair>
            <DetailPair label="PO">
              <TextLink onClick={() => navigate("orders", p.id)}>{p.number}</TextLink>
            </DetailPair>
            <DetailPair label="Pelanggan">{orgName(db, p.orgId)}</DetailPair>
            <DetailPair label="Tujuan">{locName(db, selected.locationId)}</DetailPair>
            <DetailPair label="Dikirim">{dateTime(selected.shippedAt)}</DetailPair>
            <DetailPair label="ETA">{dateLabel(selected.eta)}</DetailPair>
            <DetailPair label="Catatan">{selected.notes}</DetailPair>
          </div>
        </Panel>
        <Panel title="Barang dikirim">
          <DataTable
            rows={selected.lines}
            rowKey={(l) => l.id}
            columns={[
              {
                key: "item",
                label: "Barang",
                render: (l) => p.lines.find((pl) => pl.id === l.poLineId)?.name ?? itemName(db, l.itemId),
              },
              { key: "qty", label: "Jumlah dikirim", render: (l) => quantity(l.qty, l.unit) },
              {
                key: "left",
                label: "Menunggu pemeriksaan",
                render: (l) => quantity(shipmentRemaining(db, selected, l), itemUnit(db, l.itemId)),
              },
            ]}
          />
        </Panel>
      </>
    );
  }
  return (
    <>
      <PageHeading
        title="Pengiriman supplier"
        subtitle="Surat jalan dan status pemeriksaan toko."
        actions={
          <Button variant="primary" onClick={() => navigate("orders")}>
            Buat dari PO
          </Button>
        }
      />
      <Panel>
        <ListTable
          rows={rows}
          keyName={session.orgId + "-shipments"}
          rowKey={(r) => r.id}
          searchText={(r) => r.number + " " + r.deliveryRef}
          columns={[
            {
              key: "ref",
              label: "Surat jalan",
              render: (r) => <TextLink onClick={() => navigate("shipments", r.id)}>{r.deliveryRef}</TextLink>,
            },
            { key: "po", label: "Pesanan", render: (r) => db.orders.find((p) => p.id === r.poId)?.number },
            { key: "to", label: "Tujuan", render: (r) => locName(db, r.locationId) },
            { key: "date", label: "Dikirim", render: (r) => dateTime(r.shippedAt) },
            { key: "eta", label: "ETA", render: (r) => dateLabel(r.eta) },
            {
              key: "status",
              label: "Status",
              render: (r) => (
                <Badge
                  status={r.lines.some((l) => shipmentRemaining(db, r, l) > 0) ? "Dikirim" : "Diperiksa"}
                />
              ),
            },
          ]}
        />
      </Panel>
    </>
  );
}
