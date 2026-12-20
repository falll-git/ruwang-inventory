"use client";
import { useState } from "react";
import { Plus, Truck, ArrowLeftRight, Edit3, ArrowDownToLine } from "lucide-react";
import { useApp } from "./store";
import {
  type Transfer,
  type TransferLine,
  WAREHOUSE_ROLES,
  VALIDATORS,
  APPROVERS,
  transferVisible,
  transitRemaining,
  inboundTransferRemaining,
  returnInTransit,
  returnShipmentRemaining,
  baseQty,
  round,
  quantity,
  itemName,
  itemUnit,
  locName,
  dateTime,
  scopedLocations,
  hasLocation,
  stockBuckets,
} from "./domain";
import {
  saveTransfer,
  transferDraftAction,
  dispatchTransfer,
  receiveTransfer,
  resolveTransit,
  approveTransitLoss,
  type TransferInput,
} from "./transfer-model";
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
  Attachments,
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
type Operation = "dispatch" | "receive" | "sendReturn" | "receiveReturn" | "loss";
export function TransfersPage() {
  const { db, session, target, navigate } = useApp();
  const rows = db.transfers
    .filter((t) => transferVisible(db, session, t))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const selected = rows.find((t) => t.id === target);
  const can = WAREHOUSE_ROLES.includes(session.role);
  if (selected) return <TransferDetail key={selected.id} transfer={selected} />;
  return (
    <>
      <PageHeading
        title="Transfer lokasi"
        subtitle="Lacak pergerakan stok antar gudang dan outlet."
        actions={
          can ? (
            <Button variant="primary" icon={Plus} onClick={() => navigate("transfers", "new")}>
              Buat transfer
            </Button>
          ) : undefined
        }
      />
      <div className="mini-summary">
        <span>
          <b>{rows.filter((t) => t.status === "Siap dikirim").length}</b> Siap dikirim
        </span>
        <span>
          <b>{rows.filter((t) => ["Dalam perjalanan", "Diterima sebagian"].includes(t.status)).length}</b>{" "}
          Dalam perjalanan
        </span>
        <span>
          <b>{rows.filter((t) => t.status === "Selisih").length}</b> Selisih
        </span>
      </div>
      <Panel>
        <ListTable
          rows={rows}
          keyName={session.orgId + "-transfer"}
          rowKey={(r) => r.id}
          searchText={(r) => r.number + " " + locName(db, r.locationId) + " " + locName(db, r.destinationId)}
          statusOf={(r) => r.status}
          statuses={[
            "Draft",
            "Siap dikirim",
            "Dalam perjalanan",
            "Diterima sebagian",
            "Selisih",
            "Selesai",
            "Dibatalkan",
          ]}
          columns={[
            {
              key: "num",
              label: "Nomor transfer",
              render: (r) => <TextLink onClick={() => navigate("transfers", r.id)}>{r.number}</TextLink>,
            },
            { key: "from", label: "Asal", render: (r) => locName(db, r.locationId) },
            { key: "to", label: "Tujuan", render: (r) => locName(db, r.destinationId) },
            { key: "items", label: "Barang", render: (r) => r.lines.length + " SKU" },
            { key: "date", label: "Waktu", sort: (r) => r.updatedAt, render: (r) => dateTime(r.updatedAt) },
            { key: "status", label: "Status", render: (r) => <Badge status={r.status} /> },
          ]}
        />
      </Panel>
      {target === "new" && can && <TransferForm onClose={() => navigate("transfers")} />}
    </>
  );
}
function TransferDetail({ transfer: d }: { transfer: Transfer }) {
  const { db, session, navigate, run, confirm } = useApp();
  const [edit, setEdit] = useState(false);
  const [operation, setOperation] = useState<Operation | null>(null);
  const parts = db.transit.filter((t) => t.transferId === d.id);
  const from = hasLocation(db, session, d.locationId),
    to = hasLocation(db, session, d.destinationId),
    validator = VALIDATORS.includes(session.role),
    can = WAREHOUSE_ROLES.includes(session.role),
    open = !["Selesai", "Dibatalkan"].includes(d.status);
  const unsent = d.lines.some((l) => round(baseQty(l) - l.sent - l.cancelled) > 0),
    inbound = parts.some((t) => inboundTransferRemaining(d, t) > 0),
    returning = (d.returnShipments ?? []).some((ship) => returnShipmentRemaining(ship) > 0);
  return (
    <>
      <DocumentHeading
        title="Transfer"
        number={d.number}
        status={d.status}
        subtitle={locName(db, d.locationId) + " → " + locName(db, d.destinationId)}
        back={() => navigate("transfers")}
        actions={
          <>
            {parts.length > 0 && (
              <PrintButton
                filename={d.number}
                headers={[
                  "Dokumen",
                  "Asal",
                  "Tujuan",
                  "Barang",
                  "Diminta",
                  "Dikirim",
                  "Diterima",
                  "Sisa transit",
                  "Transit kembali",
                  "Kembali",
                  "Kehilangan",
                  "Satuan",
                  "Status",
                ]}
                rows={d.lines.map((l) => {
                  const lineParts = parts.filter((p) => p.lineId === l.id);
                  return [
                    d.number,
                    locName(db, d.locationId),
                    locName(db, d.destinationId),
                    itemName(db, l.itemId),
                    baseQty(l),
                    l.sent,
                    lineParts.reduce((n, p) => n + p.received, 0),
                    lineParts.reduce((n, p) => n + transitRemaining(p), 0),
                    lineParts.reduce((n, p) => n + returnInTransit(d, p.id), 0),
                    lineParts.reduce((n, p) => n + p.returned, 0),
                    lineParts.reduce((n, p) => n + p.lost, 0),
                    itemUnit(db, l.itemId),
                    d.status,
                  ];
                })}
              />
            )}
            {d.status === "Draft" && can && from && (
              <>
                <Button icon={Edit3} onClick={() => setEdit(true)}>
                  Edit draft
                </Button>
                <Button
                  variant="primary"
                  onClick={() => run((db, s) => transferDraftAction(db, s, d.id, "submit"))}
                >
                  Siap dikirim
                </Button>
              </>
            )}
            {open && d.status !== "Draft" && from && validator && unsent && (
              <Button icon={Truck} variant="primary" onClick={() => setOperation("dispatch")}>
                Kirim barang
              </Button>
            )}
            {open && to && validator && inbound && !d.pendingLoss && (
              <Button icon={ArrowDownToLine} variant="primary" onClick={() => setOperation("receive")}>
                Terima transfer
              </Button>
            )}
            {open && inbound && to && validator && !d.pendingLoss && (
              <Button onClick={() => setOperation("sendReturn")}>Kirim balik barang</Button>
            )}
            {open && (inbound || returning) && validator && !d.pendingLoss && (
              <Button onClick={() => setOperation("loss")}>Ajukan selisih</Button>
            )}
            {open && returning && from && validator && !d.pendingLoss && (
              <Button icon={ArrowDownToLine} variant="primary" onClick={() => setOperation("receiveReturn")}>
                Terima barang kembali
              </Button>
            )}
            {d.pendingLoss && APPROVERS.includes(session.role) && (
              <>
                <Button
                  onClick={() =>
                    confirm({
                      title: "Tolak penyelesaian selisih?",
                      description: "Sisa barang tetap tercatat dalam transit.",
                      tone: "danger",
                      label: "Tolak",
                      reason: true,
                      run: (reason) => run((db, s) => approveTransitLoss(db, s, d.id, false, reason)).ok,
                    })
                  }
                >
                  Tolak selisih
                </Button>
                <Button
                  variant="primary"
                  onClick={() =>
                    confirm({
                      title: "Setujui penyelesaian transit?",
                      description:
                        "Jumlah kehilangan yang disetujui dikeluarkan dari catatan barang dalam perjalanan.",
                      tone: "warning",
                      label: "Setujui selisih",
                      run: () => run((db, s) => approveTransitLoss(db, s, d.id, true)).ok,
                    })
                  }
                >
                  Setujui selisih
                </Button>
              </>
            )}
            {open && ["Draft", "Siap dikirim"].includes(d.status) && !parts.length && can && from && (
              <Button
                variant="danger"
                onClick={() =>
                  confirm({
                    title: "Batalkan transfer?",
                    description: "Transfer belum diberangkatkan dan dapat dibatalkan.",
                    tone: "danger",
                    reason: true,
                    label: "Batalkan",
                    run: (reason) => run((db, s) => transferDraftAction(db, s, d.id, "cancel", reason)).ok,
                  })
                }
              >
                Batalkan
              </Button>
            )}
            {open && parts.length > 0 && unsent && from && validator && (
              <Button
                onClick={() =>
                  confirm({
                    title: "Tutup sisa belum dikirim?",
                    description: "Jumlah yang sudah berada di transit tetap harus diselesaikan.",
                    tone: "warning",
                    label: "Tutup sisa",
                    reason: true,
                    run: (reason) =>
                      run((db, s) => resolveTransit(db, s, d.id, "closeUnsent", {}, reason)).ok,
                  })
                }
              >
                Tutup sisa belum dikirim
              </Button>
            )}
          </>
        }
      />
      <div className="transfer-route">
        <div>
          <span>Asal</span>
          <strong>{locName(db, d.locationId)}</strong>
        </div>
        <span className="transfer-arrow">
          <ArrowLeftRight size={25} />
        </span>
        <div>
          <span>Tujuan</span>
          <strong>{locName(db, d.destinationId)}</strong>
        </div>
        <Badge status={d.status} />
      </div>
      {inbound && (
        <AlertBox title="Barang masih dalam perjalanan" tone={d.status === "Selisih" ? "warning" : "info"}>
          Stok asal sudah dikurangi saat dispatch. Saldo tujuan bertambah hanya setelah penerimaan layak
          divalidasi.
        </AlertBox>
      )}
      {returning && (
        <AlertBox title="Barang dalam perjalanan kembali" tone="info">
          Saldo asal akan bertambah pada kondisi karantina setelah penerimaan balik divalidasi.
        </AlertBox>
      )}
      {d.pendingLoss && (
        <AlertBox title="Usulan penyelesaian selisih" tone="warning">
          {d.pendingLoss.reason}
        </AlertBox>
      )}
      <Panel title="Rekonsiliasi transfer">
        <DataTable
          rows={d.lines}
          rowKey={(l) => l.id}
          pagination={false}
          columns={[
            { key: "item", label: "Barang", render: (l) => <strong>{itemName(db, l.itemId)}</strong> },
            { key: "req", label: "Diminta", render: (l) => quantity(baseQty(l), itemUnit(db, l.itemId)) },
            { key: "sent", label: "Dikirim", render: (l) => quantity(l.sent, itemUnit(db, l.itemId)) },
            {
              key: "rec",
              label: "Diterima",
              render: (l) =>
                quantity(
                  parts.filter((p) => p.lineId === l.id).reduce((n, p) => n + p.received, 0),
                  itemUnit(db, l.itemId),
                ),
            },
            {
              key: "transit",
              label: "Dalam transit",
              render: (l) => (
                <strong>
                  {quantity(
                    parts.filter((p) => p.lineId === l.id).reduce((n, p) => n + transitRemaining(p), 0),
                    itemUnit(db, l.itemId),
                  )}
                </strong>
              ),
            },
            {
              key: "back",
              label: "Transit kembali",
              render: (l) =>
                quantity(
                  parts
                    .filter((p) => p.lineId === l.id)
                    .reduce((sum, p) => sum + returnInTransit(d, p.id), 0),
                  itemUnit(db, l.itemId),
                ),
            },
            {
              key: "ret",
              label: "Kembali diterima",
              render: (l) =>
                quantity(
                  parts.filter((p) => p.lineId === l.id).reduce((n, p) => n + p.returned, 0),
                  itemUnit(db, l.itemId),
                ),
            },
            {
              key: "loss",
              label: "Selisih disahkan",
              render: (l) =>
                quantity(
                  parts.filter((p) => p.lineId === l.id).reduce((n, p) => n + p.lost, 0),
                  itemUnit(db, l.itemId),
                ),
            },
          ]}
        />
      </Panel>
      <div className="two-grid">
        <DocumentMeta db={db} doc={d}>
          <DetailPair label="Tujuan">{locName(db, d.destinationId)}</DetailPair>
          <DetailPair label="Alasan">{d.reason}</DetailPair>
        </DocumentMeta>
        <DocumentHistory db={db} doc={d} />
      </div>
      {parts.length > 0 && (
        <Panel title="Rincian barang dalam transit">
          <DataTable
            rows={parts}
            rowKey={(p) => p.id}
            columns={[
              { key: "item", label: "Barang", render: (p) => itemName(db, p.itemId) },
              { key: "lot", label: "Lot", render: (p) => p.code || "—" },
              { key: "s", label: "Dikirim", render: (p) => quantity(p.sent, itemUnit(db, p.itemId)) },
              {
                key: "r",
                label: "Sisa transit",
                render: (p) => quantity(transitRemaining(p), itemUnit(db, p.itemId)),
              },
              { key: "note", label: "Catatan selisih", render: (p) => p.issue || "—" },
              { key: "date", label: "Dispatch", render: (p) => dateTime(p.at) },
            ]}
          />
        </Panel>
      )}
      {!!d.returnShipments?.length && (
        <Panel
          title="Surat jalan pengiriman balik"
          subtitle={locName(db, d.destinationId) + " → " + locName(db, d.locationId)}
        >
          <DataTable
            rows={d.returnShipments}
            rowKey={(s) => s.id}
            columns={[
              { key: "ref", label: "Surat jalan balik", render: (s) => <strong>{s.number}</strong> },
              {
                key: "item",
                label: "Barang",
                render: (s) => itemName(db, parts.find((p) => p.id === s.transitId)?.itemId ?? ""),
              },
              {
                key: "qty",
                label: "Dikirim / diterima",
                render: (s) => {
                  const unit = itemUnit(db, parts.find((p) => p.id === s.transitId)?.itemId ?? "");
                  return (
                    quantity(s.qty, unit) +
                    " / " +
                    quantity(s.received, unit) +
                    (s.lost ? " · selisih " + quantity(s.lost, unit) : "")
                  );
                },
              },
              {
                key: "status",
                label: "Status",
                render: (s) => (
                  <Badge
                    status={
                      returnShipmentRemaining(s) > 0
                        ? "Dalam perjalanan"
                        : s.lost
                          ? "Ditutup sebagian"
                          : "Selesai"
                    }
                  />
                ),
              },
              { key: "proof", label: "Bukti", render: (s) => s.proof },
              { key: "at", label: "Dikirim pada", render: (s) => dateTime(s.at) },
            ]}
          />
        </Panel>
      )}
      {edit && <TransferForm transfer={d} onClose={() => setEdit(false)} />}
      {operation && (
        <TransferOperation
          key={operation}
          transfer={d}
          operation={operation}
          onClose={() => setOperation(null)}
        />
      )}
    </>
  );
}
function TransferForm({ transfer, onClose }: { transfer?: Transfer; onClose: () => void }) {
  const { db, session, run, navigate } = useApp();
  const loc = transfer?.locationId ?? (session.locationId || scopedLocations(db, session)[0]?.id || "");
  const dests = db.locations.filter((l) => l.orgId === session.orgId && l.stock && l.active);
  const line = (id: string): TransferLine => ({
    ...newLine(db, session.orgId, id),
    lotId: "",
    sent: 0,
    cancelled: 0,
  });
  const [form, setForm] = useState<TransferInput>(
    transfer
      ? { ...transfer, lines: transfer.lines.map((l) => ({ ...l })) }
      : {
          locationId: loc,
          destinationId: dests.find((l) => l.id !== loc)?.id ?? "",
          reason: "",
          notes: "",
          attachments: [],
          lines: [line(loc)],
        },
  );
  const [error, setError] = useState("");
  const patch = (p: Partial<TransferInput>) => setForm((f) => ({ ...f, ...p }));
  const update = (i: number, p: Partial<TransferLine>) =>
    setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) }));
  const submit = (send: boolean) => {
    const r = run(
      (d, s) => saveTransfer(d, s, form, send, transfer?.id),
      send ? "Transfer siap dikirim" : "Draft transfer disimpan",
    );
    if (r.ok) {
      onClose();
      navigate("transfers", r.value.id);
    } else setError(r.error);
  };
  return (
    <Modal
      wide
      title={transfer ? "Edit transfer" : "Buat transfer"}
      subtitle="Pilih lokasi dan barang yang akan dipindahkan."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button onClick={() => submit(false)}>Simpan draft</Button>
          <Button variant="primary" onClick={() => submit(true)}>
            Siap dikirim
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <LocationField
          db={db}
          session={session}
          label="Lokasi asal"
          value={form.locationId}
          onChange={(locationId) =>
            patch({
              locationId,
              destinationId: dests.find((l) => l.id !== locationId)?.id ?? "",
              lines: [line(locationId)],
            })
          }
        />
        <Field label="Lokasi tujuan" required>
          <select value={form.destinationId} onChange={(e) => patch({ destinationId: e.target.value })}>
            <option value="">Pilih tujuan</option>
            {dests
              .filter((l) => l.id !== form.locationId)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} · {l.branch}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Alasan" required className="span-full">
          <input
            value={form.reason}
            onChange={(e) => patch({ reason: e.target.value })}
            placeholder="Kebutuhan cabang"
          />
        </Field>
      </div>
      <div className="form-divider">Barang transfer</div>
      {form.lines.map((l, i) => {
        const item = db.items.find((x) => x.id === l.itemId);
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
                items={itemsAt(db, session.orgId, form.locationId).filter((item) =>
                  db.assignments.some((a) => a.itemId === item.id && a.locationId === form.destinationId),
                )}
                value={l.itemId}
                onChange={(item) => update(i, { itemId: item.id, unit: item.unit, factor: 1, lotId: "" })}
              />
              <UnitPicker
                item={item}
                value={l.unit}
                onChange={(unit, factor) => update(i, { unit, factor })}
              />
              <Field label="Jumlah transfer">
                <NumberInput value={l.qty} onChange={(n) => update(i, { qty: n ?? 0 })} />
              </Field>
              <Field label="Lot / batch">
                <select value={l.lotId} onChange={(e) => update(i, { lotId: e.target.value })}>
                  <option value="">Otomatis · FEFO</option>
                  {stockBuckets(db, l.itemId, form.locationId)
                    .filter((b) => b.effective === "Layak" && b.lotId)
                    .map((b) => (
                      <option key={b.lotId} value={b.lotId}>
                        {b.code} · {quantity(b.qty, item?.unit)}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
            <QtyConversion qty={l.qty} factor={l.factor} unit={item?.unit ?? l.unit} />
          </LineCard>
        );
      })}
      <AddLine onClick={() => patch({ lines: [...form.lines, line(form.locationId)] })} />
      <Field label="Catatan">
        <textarea rows={2} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
      </Field>
      <Attachments values={form.attachments} onChange={(attachments) => patch({ attachments })} />
      {error && (
        <AlertBox tone="danger" title="Periksa transfer">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function TransferOperation({
  transfer: d,
  operation,
  onClose,
}: {
  transfer: Transfer;
  operation: Operation;
  onClose: () => void;
}) {
  const { db, run, confirm } = useApp();
  const parts = db.transit.filter((t) => t.transferId === d.id);
  const outbound = parts.filter((t) => inboundTransferRemaining(d, t) > 0);
  const returning = (d.returnShipments ?? []).filter((s) => returnShipmentRemaining(s) > 0);
  const returnRows = returning.map((ship) => {
    const itemId = parts.find((p) => p.id === ship.transitId)?.itemId ?? "";
    return {
      id: ship.id,
      itemId,
      unit: itemUnit(db, itemId),
      max: returnShipmentRemaining(ship),
      label:
        ship.number + (operation === "loss" ? " · Jumlah selisih kiriman balik" : " · Jumlah tiba kembali"),
    };
  });
  const rows =
    operation === "dispatch"
      ? d.lines
          .filter((l) => baseQty(l) > l.sent + l.cancelled)
          .map((l) => ({
            id: l.id,
            itemId: l.itemId,
            unit: l.unit,
            max: round((baseQty(l) - l.sent - l.cancelled) / l.factor),
            label: "Jumlah kirim",
          }))
      : operation === "receiveReturn"
        ? returnRows
        : [
            ...outbound.map((p) => ({
              id: p.id,
              itemId: p.itemId,
              unit: itemUnit(db, p.itemId),
              max: inboundTransferRemaining(d, p),
              label:
                operation === "receive"
                  ? "Jumlah layak diterima"
                  : operation === "sendReturn"
                    ? "Jumlah kirim balik"
                    : "Jumlah selisih",
            })),
            ...(operation === "loss" ? returnRows : []),
          ];
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(rows.map((r) => [r.id, operation === "loss" && rows.length > 1 ? 0 : r.max])),
  );
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const title =
    operation === "dispatch"
      ? "Kirim barang"
      : operation === "receive"
        ? "Terima transfer"
        : operation === "sendReturn"
          ? "Kirim balik barang"
          : operation === "receiveReturn"
            ? "Terima barang kembali"
            : "Ajukan kehilangan / selisih";
  const summary = rows
    .filter((r) => values[r.id] > 0)
    .map((r) => quantity(values[r.id], r.unit) + " " + itemName(db, r.itemId))
    .join(", ");
  const submit = () =>
    confirm({
      title: title + "?",
      description:
        (summary ? summary + ". " : "") +
        (operation === "dispatch"
          ? "Stok " + locName(db, d.locationId) + " berkurang ketika diberangkatkan."
          : operation === "receive"
            ? "Jumlah layak menambah saldo " + locName(db, d.destinationId) + ". Sisa tetap dalam transit."
            : operation === "sendReturn"
              ? "Barang berangkat dari " + locName(db, d.destinationId) + " dengan surat jalan balik."
              : operation === "receiveReturn"
                ? "Barang tiba di " + locName(db, d.locationId) + " dan dicatat sebagai karantina."
                : "Penyelesaian kehilangan menunggu persetujuan Kepala Gudang."),
      tone: "warning",
      label: operation === "loss" ? "Ajukan" : "Finalisasi",
      run: () => {
        const r = run((db, s) =>
          operation === "dispatch"
            ? dispatchTransfer(db, s, d.id, values)
            : operation === "receive"
              ? receiveTransfer(db, s, d.id, values, reason)
              : resolveTransit(db, s, d.id, operation === "loss" ? "requestLoss" : operation, values, reason),
        );
        if (r.ok) onClose();
        else setError(r.error);
        return r.ok;
      },
    });
  return (
    <Modal
      title={title}
      subtitle={d.number}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={submit}>
            Lanjutkan
          </Button>
        </>
      }
    >
      {rows.map((r) => (
        <Field
          key={r.id}
          label={itemName(db, r.itemId) + " · " + r.label + " (" + r.unit + ")"}
          hint={"Maksimal " + quantity(r.max, r.unit)}
        >
          <NumberInput
            value={values[r.id]}
            max={r.max}
            onChange={(n) => setValues({ ...values, [r.id]: n ?? 0 })}
          />
        </Field>
      ))}
      {operation !== "dispatch" && (
        <Field
          label={operation === "receive" ? "Catatan selisih atau kekurangan" : "Alasan dan referensi bukti"}
          required={operation !== "receive"}
        >
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      )}
      {error && (
        <AlertBox title="Periksa jumlah" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
