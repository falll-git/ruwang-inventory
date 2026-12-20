"use client";
import { useState } from "react";
import { Plus, ArrowDownToLine, Truck, CheckCircle2, Edit3, Send } from "lucide-react";
import { useApp } from "./store";
import {
  type Receipt,
  type ReceiptLine,
  type Shipment,
  WAREHOUSE_ROLES,
  VALIDATORS,
  FINAL_RECEIPT,
  inScope,
  orgName,
  locName,
  itemName,
  itemUnit,
  dateTime,
  quantity,
  round,
  receiptRejected,
  receiptMissing,
  shipmentRemaining,
  scopedLocations,
  supplierLinks,
  lockedBy,
  dateLabel,
} from "./domain";
import { saveReceipt, receiptAction, resolveReturn, type ReceiptInput } from "./operations-model";
import { receiptFromShipment } from "./procurement-model";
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
  uiId,
} from "./form-parts";

export function ReceiptsPage() {
  const { db, session, target, navigate } = useApp();
  const canCreate = WAREHOUSE_ROLES.includes(session.role);
  const rows = db.receipts
    .filter((r) => inScope(db, session, r))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ships = db.shipments.filter(
    (sh) =>
      db.orders.some((p) => p.id === sh.poId && inScope(db, session, p)) &&
      sh.lines.some((l) => shipmentRemaining(db, sh, l) > 0),
  );
  const selected = rows.find((r) => r.id === target);
  if (selected) return <ReceiptDetail key={selected.id} receipt={selected} />;
  const shipment = ships.find(
    (sh) => sh.id === (target.startsWith("new-shipment:") ? target.slice(13) : target),
  );
  const open = canCreate && (target === "new" || Boolean(shipment));
  return (
    <>
      <PageHeading
        title="Penerimaan barang"
        subtitle="Catat barang masuk, inspeksi QC, dan bukti penerimaan."
        actions={
          canCreate ? (
            <Button variant="primary" icon={Plus} onClick={() => navigate("receipts", "new")}>
              Terima barang
            </Button>
          ) : undefined
        }
      />
      {ships.length > 0 && (
        <Panel
          title={
            <span className="inline-title">
              <Truck size={20} /> Pengiriman menunggu penerimaan{" "}
              <span className="count-pill">{ships.length}</span>
            </span>
          }
          subtitle="Barang dari supplier masih tercatat dalam perjalanan."
        >
          <div className="compact-list">
            {ships.map((sh) => {
              const p = db.orders.find((p) => p.id === sh.poId)!;
              return (
                <div className="compact-row" key={sh.id}>
                  <div>
                    <strong>
                      {sh.deliveryRef} · {orgName(db, sh.supplierId)}
                    </strong>
                    <span>
                      {p.number} · {locName(db, sh.locationId)} · ETA {dateLabel(sh.eta)}
                    </span>
                  </div>
                  {canCreate ? (
                    <Button
                      variant="primary"
                      icon={ArrowDownToLine}
                      onClick={() => navigate("receipts", "new-shipment:" + sh.id)}
                    >
                      Periksa barang
                    </Button>
                  ) : (
                    <Badge status="Dikirim" />
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
      <Panel title="Riwayat penerimaan">
        <ListTable
          keyName={session.orgId + "-receipts"}
          rows={rows}
          rowKey={(r) => r.id}
          searchText={(r) =>
            r.number + " " + r.deliveryRef + " " + orgName(db, r.supplierId) + " " + locName(db, r.locationId)
          }
          statusOf={(r) => r.status}
          statuses={[
            "Draft",
            "Menunggu validasi",
            "Revisi",
            "Selesai",
            "Selesai dengan selisih",
            "Ditolak seluruhnya",
            "Dibatalkan",
          ]}
          columns={[
            {
              key: "num",
              label: "Nomor penerimaan",
              sort: (r) => r.number,
              render: (r) => <TextLink onClick={() => navigate("receipts", r.id)}>{r.number}</TextLink>,
            },
            { key: "sup", label: "Supplier", render: (r) => orgName(db, r.supplierId) },
            { key: "ref", label: "Surat jalan", render: (r) => r.deliveryRef },
            { key: "loc", label: "Lokasi", render: (r) => locName(db, r.locationId) },
            { key: "date", label: "Waktu", sort: (r) => r.updatedAt, render: (r) => dateTime(r.updatedAt) },
            { key: "status", label: "Status", render: (r) => <Badge status={r.status} /> },
          ]}
        />
      </Panel>
      {open && <ReceiptForm key={target} shipment={shipment} onClose={() => navigate("receipts")} />}
    </>
  );
}
function ReceiptDetail({ receipt: r }: { receipt: Receipt }) {
  const { db, session, navigate, run, confirm } = useApp();
  const [edit, setEdit] = useState(false);
  const validator = VALIDATORS.includes(session.role),
    staff = WAREHOUSE_ROLES.includes(session.role);
  const act = (action: "submit" | "finalize" | "revise" | "cancel", reason = "") =>
    run(
      (d, s) => receiptAction(d, s, r.id, action, reason),
      action === "finalize" ? "Penerimaan berhasil diposting" : "Status penerimaan diperbarui",
    ).ok;
  const canEdit = staff && ["Draft", "Revisi"].includes(r.status) && (r.poId || validator);
  return (
    <>
      <DocumentHeading
        title="Penerimaan"
        number={r.number}
        status={r.status}
        subtitle={orgName(db, r.supplierId)}
        back={() => navigate("receipts")}
        actions={
          <>
            {FINAL_RECEIPT.includes(r.status) && (
              <PrintButton
                filename={r.number}
                headers={[
                  "Dokumen",
                  "Supplier",
                  "Lokasi",
                  "Surat jalan",
                  "Barang",
                  "Layak",
                  "Ditolak (dasar)",
                  "Kurang (dasar)",
                  "Satuan dokumen",
                  "Satuan dasar",
                  "Lot",
                  "Alasan",
                  "Status",
                ]}
                rows={r.lines.map((l) => [
                  r.number,
                  orgName(db, r.supplierId),
                  locName(db, r.locationId),
                  r.deliveryRef,
                  itemName(db, l.itemId),
                  l.accepted,
                  receiptRejected(l),
                  receiptMissing(l),
                  l.unit,
                  itemUnit(db, l.itemId),
                  l.lotCode,
                  l.reason,
                  r.status,
                ])}
              />
            )}
            {canEdit && (
              <>
                <Button icon={Edit3} onClick={() => setEdit(true)}>
                  Edit draft
                </Button>
                <Button icon={Send} variant="primary" onClick={() => act("submit")}>
                  Ajukan validasi
                </Button>
              </>
            )}
            {validator && r.status === "Menunggu validasi" && (
              <>
                <Button
                  onClick={() =>
                    confirm({
                      title: "Minta revisi penerimaan",
                      description: "Petugas dapat memperbaiki hasil inspeksi.",
                      reason: true,
                      label: "Minta revisi",
                      tone: "warning",
                      run: (reason) => act("revise", reason),
                    })
                  }
                >
                  Minta revisi
                </Button>
                <Button
                  variant="primary"
                  icon={CheckCircle2}
                  onClick={() =>
                    confirm({
                      title: "Validasi penerimaan barang?",
                      description:
                        locName(db, r.locationId) +
                        " menerima " +
                        r.lines
                          .map((l) => quantity(l.accepted, l.unit) + " " + itemName(db, l.itemId))
                          .join(", ") +
                        ". Barang ditolak atau kurang dicatat terpisah.",
                      tone: "warning",
                      label: "Finalisasi penerimaan",
                      run: () => act("finalize"),
                    })
                  }
                >
                  Validasi penerimaan
                </Button>
              </>
            )}
            {canEdit && (
              <Button
                variant="danger"
                onClick={() =>
                  confirm({
                    title: "Batalkan draft penerimaan?",
                    description: "Draft dibatalkan dan riwayatnya tetap tercatat.",
                    tone: "danger",
                    label: "Batalkan draft",
                    reason: true,
                    run: (reason) => act("cancel", reason),
                  })
                }
              >
                Batalkan
              </Button>
            )}
          </>
        }
      />
      {lockedBy(db, r.locationId) && r.status === "Menunggu validasi" && (
        <AlertBox tone="warning" title="Posting stok terkunci">
          Stock opname di lokasi ini masih berlangsung.
        </AlertBox>
      )}
      {r.status === "Selesai dengan selisih" || r.status === "Ditolak seluruhnya" ? (
        <AlertBox title="Terdapat selisih penerimaan" tone="warning">
          Stok bertambah hanya dari barang yang dinyatakan layak. Tinjau retur dan pesanan pengganti.
        </AlertBox>
      ) : null}
      <div className="two-grid">
        <DocumentMeta db={db} doc={r}>
          <DetailPair label="Supplier">{orgName(db, r.supplierId)}</DetailPair>
          <DetailPair label="Surat jalan">{r.deliveryRef}</DetailPair>
          <DetailPair label="PO terkait">
            {r.poId ? (
              <TextLink onClick={() => navigate("orders", r.poId)}>
                {db.orders.find((p) => p.id === r.poId)?.number}
              </TextLink>
            ) : (
              r.externalRef
            )}
          </DetailPair>
          <DetailPair label="Validator">
            {db.members.find((m) => m.id === r.validatedBy)?.name ?? "—"}
          </DetailPair>
        </DocumentMeta>
        <DocumentHistory db={db} doc={r} />
      </div>
      <Panel title="Hasil pemeriksaan barang">
        <DataTable
          rows={r.lines}
          rowKey={(l) => l.id}
          pagination={false}
          columns={[
            {
              key: "item",
              label: "Barang",
              render: (l) => (
                <div>
                  <strong>{itemName(db, l.itemId)}</strong>
                  {l.extra && <Badge status="Di luar surat jalan" tone="warning" />}
                  <div className="muted small">
                    {l.lotCode ? l.lotCode + (l.expiry ? " · " + dateLabel(l.expiry) : "") : "Tanpa lot"}
                  </div>
                </div>
              ),
            },
            { key: "exp", label: "Seharusnya", render: (l) => quantity(l.expected, l.unit) },
            { key: "del", label: "Dikirim", render: (l) => quantity(l.delivered, l.unit) },
            {
              key: "accepted",
              label: "Layak",
              render: (l) => <strong className="text-success">{quantity(l.accepted, l.unit)}</strong>,
            },
            {
              key: "rej",
              label: "Ditolak",
              render: (l) => (
                <span className={receiptRejected(l) > 0 ? "text-danger" : ""}>
                  {quantity(receiptRejected(l), itemUnit(db, l.itemId))}
                </span>
              ),
            },
            {
              key: "miss",
              label: "Kurang",
              render: (l) => quantity(receiptMissing(l), itemUnit(db, l.itemId)),
            },
            {
              key: "note",
              label: "Alasan / retur",
              render: (l) => (
                <div>
                  {l.reason || "—"}
                  {receiptRejected(l) > 0 && (
                    <div>
                      <Badge
                        status={l.returnResolved ? "Retur selesai" : "Retur tertunda"}
                        tone={l.returnResolved ? "success" : "warning"}
                      />
                      {!l.returnResolved && validator && FINAL_RECEIPT.includes(r.status) && (
                        <Button
                          variant="ghost"
                          onClick={() =>
                            confirm({
                              title: "Tutup retur fisik?",
                              description: "Pastikan barang yang ditolak telah dikembalikan ke supplier.",
                              reason: true,
                              tone: "warning",
                              label: "Retur selesai",
                              run: (reason) => run((d, s) => resolveReturn(d, s, r.id, l.id, reason)).ok,
                            })
                          }
                        >
                          Selesaikan retur
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ),
            },
          ]}
        />
      </Panel>
      {edit && <ReceiptForm receipt={r} onClose={() => setEdit(false)} />}
    </>
  );
}
function ReceiptForm({
  receipt,
  shipment,
  onClose,
}: {
  receipt?: Receipt;
  shipment?: Shipment;
  onClose: () => void;
}) {
  const { db, session, run, navigate } = useApp();
  const manualAllowed = VALIDATORS.includes(session.role);
  const loc =
    receipt?.locationId ??
    shipment?.locationId ??
    (session.locationId || scopedLocations(db, session)[0]?.id || "");
  const suppliers = supplierLinks(db, session.orgId);
  const available = db.shipments.filter(
    (sh) =>
      db.orders.some((p) => p.id === sh.poId && inScope(db, session, p, false)) &&
      sh.lines.some((l) => shipmentRemaining(db, sh, l) > 0),
  );
  const asReceiptLine = (locId: string): ReceiptLine => ({
    ...newLine(db, session.orgId, locId),
    expected: 1,
    delivered: 1,
    accepted: 1,
    lotCode: "",
    expiry: "",
    reason: "",
    returnResolved: true,
  });
  const fromShipment = (sh: Shipment) => receiptFromShipment(db, sh).map((l) => ({ ...l, id: uiId() }));
  const initial: ReceiptInput = receipt
    ? { ...receipt, lines: receipt.lines.map((l) => ({ ...l })) }
    : {
        locationId: loc,
        supplierId: shipment?.supplierId ?? suppliers[0]?.id ?? "",
        poId: shipment?.poId ?? "",
        shipmentId: shipment?.id ?? "",
        deliveryRef: shipment?.deliveryRef ?? "",
        externalRef: "",
        notes: "",
        attachments: [],
        lines: shipment ? fromShipment(shipment) : [asReceiptLine(loc)],
      };
  const [form, setForm] = useState<ReceiptInput>(initial);
  const [error, setError] = useState("");
  const patch = (p: Partial<ReceiptInput>) => setForm((f) => ({ ...f, ...p }));
  const update = (i: number, p: Partial<ReceiptLine>) =>
    setForm((f) => ({ ...f, lines: f.lines.map((l, index) => (i === index ? { ...l, ...p } : l)) }));
  const selectedShipment = available.find((sh) => sh.id === form.shipmentId);
  const splitLot = (index: number) => {
    const line = form.lines[index];
    const item = db.items.find((i) => i.id === line.itemId);
    if (!item) return;
    const step = ["kg", "g", "L", "ml"].includes(item.unit) ? 0.001 : 1;
    const expected = round(line.expected * line.factor);
    const accepted = round(line.accepted * line.factor);
    const delivered = round(line.delivered * line.factor);
    const moved = Math.min(round(expected - step), Math.max(step, Math.floor(accepted / step / 2) * step));
    if (moved < step || moved > accepted) return;
    const base = { unit: item.unit, factor: 1 };
    const first = {
      ...line,
      ...base,
      expected: round(expected - moved),
      delivered: round(delivered - moved),
      accepted: round(accepted - moved),
    };
    const second = {
      ...line,
      ...base,
      id: uiId(),
      expected: moved,
      delivered: moved,
      accepted: moved,
      lotCode: "",
      expiry: "",
      reason: "",
    };
    patch({ lines: form.lines.flatMap((l, i) => (i === index ? [first, second] : [l])) });
  };
  const addExtra = () => {
    const line = asReceiptLine(form.locationId);
    patch({
      lines: [...form.lines, { ...line, extra: true, expected: 0, accepted: 0, returnResolved: false }],
    });
  };
  const selectShipment = (id: string) => {
    const sh = available.find((s) => s.id === id);
    if (sh)
      patch({
        shipmentId: sh.id,
        poId: sh.poId,
        supplierId: sh.supplierId,
        locationId: sh.locationId,
        deliveryRef: sh.deliveryRef,
        lines: fromShipment(sh),
      });
    else
      patch({
        shipmentId: "",
        poId: "",
        deliveryRef: "",
        externalRef: "",
        lines: [asReceiptLine(form.locationId)],
      });
  };
  const submit = (send: boolean) => {
    const r = run(
      (d, s) => saveReceipt(d, s, form, send, receipt?.id),
      send ? "Penerimaan diajukan untuk validasi" : "Draft penerimaan disimpan",
    );
    if (r.ok) {
      onClose();
      navigate("receipts", r.value.id);
    } else setError(r.error);
  };
  return (
    <Modal
      title={receipt ? "Edit penerimaan" : "Penerimaan barang"}
      subtitle="Periksa surat jalan, jumlah, lot dan kondisi barang."
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button onClick={() => submit(false)}>Simpan draft</Button>
          <Button variant="primary" onClick={() => submit(true)}>
            Ajukan validasi
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Sumber penerimaan" className="span-full">
          <select
            aria-label="Sumber pengiriman"
            value={form.shipmentId}
            onChange={(e) => selectShipment(e.target.value)}
          >
            <option value="">
              {manualAllowed ? "Penerimaan manual / pesanan eksternal" : "Pilih pengiriman supplier"}
            </option>
            {available.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.deliveryRef} · {orgName(db, sh.supplierId)} · {locName(db, sh.locationId)}
              </option>
            ))}
          </select>
        </Field>
        <LocationField
          db={db}
          session={session}
          value={form.locationId}
          disabled={!!form.poId}
          onChange={(locId) => patch({ locationId: locId, lines: [asReceiptLine(locId)] })}
        />
        <Field label="Supplier" required>
          <select
            value={form.supplierId}
            disabled={!!form.poId}
            onChange={(e) => patch({ supplierId: e.target.value })}
          >
            <option value="">Pilih supplier</option>
            {suppliers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nomor surat jalan" required>
          <input
            value={form.deliveryRef}
            onChange={(e) => patch({ deliveryRef: e.target.value })}
            placeholder="SJ-202612-0001"
            readOnly={!!form.poId}
          />
        </Field>
        {!form.poId && (
          <Field label="Referensi pesanan eksternal" required>
            <input
              value={form.externalRef}
              onChange={(e) => patch({ externalRef: e.target.value })}
              placeholder="Nomor pesanan / nota"
            />
          </Field>
        )}
        <Field
          label={form.poId ? "Catatan" : "Alasan penerimaan manual"}
          required={!form.poId}
          className="span-full"
        >
          <textarea rows={2} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
        </Field>
      </div>
      <div className="form-divider">Inspeksi barang</div>
      {form.poId && (
        <div className="inspection-guide">
          <Truck size={19} />
          <div>
            <strong>Periksa terhadap surat jalan {form.deliveryRef}</strong>
            <p>
              Pisahkan SKU yang datang dalam beberapa lot. Barang di luar surat jalan dicatat untuk retur.
            </p>
          </div>
        </div>
      )}
      {form.lines.map((l, i) => {
        const item = db.items.find((x) => x.id === l.itemId);
        const source = selectedShipment?.lines.find((sl) => sl.id === l.shipmentLineId);
        const minStep = item && ["kg", "g", "L", "ml"].includes(item.unit) ? 0.001 : 1;
        const canSplit = Boolean(
          source &&
            item &&
            item.tracking !== "Kuantitas" &&
            !l.extra &&
            round(l.expected * l.factor) >= 2 * minStep &&
            round(l.accepted * l.factor) >= minStep &&
            l.accepted <= l.delivered &&
            l.accepted <= l.expected,
        );
        return (
          <LineCard
            key={l.id}
            number={i + 1}
            caption={l.extra ? "Barang di luar surat jalan" : undefined}
            onRemove={
              (l.extra ||
                !form.poId ||
                form.lines.some((other) => other.id !== l.id && other.shipmentLineId === l.shipmentLineId)) &&
              form.lines.length > 1
                ? () => patch({ lines: form.lines.filter((_, index) => index !== i) })
                : undefined
            }
          >
            <div className="form-grid cols-3">
              <ItemPicker
                items={itemsAt(db, session.orgId, form.locationId)}
                value={l.itemId}
                disabled={!!form.poId && !l.extra}
                onChange={(item) =>
                  update(i, { itemId: item.id, unit: item.unit, factor: 1, lotCode: "", expiry: "" })
                }
              />
              <UnitPicker
                item={item}
                value={l.unit}
                disabled={false}
                shipmentUnit={source ? { unit: source.unit, factor: source.factor } : undefined}
                onChange={(unit, factor) => {
                  const [expected, delivered, accepted] = [l.expected, l.delivered, l.accepted].map((q) =>
                    round((q * l.factor) / factor),
                  );
                  if (
                    [expected, delivered, accepted].some(
                      (q, index) =>
                        round(q * factor) !== round([l.expected, l.delivered, l.accepted][index] * l.factor),
                    )
                  ) {
                    setError("Gunakan satuan dasar agar jumlah setiap lot tetap presisi.");
                    return;
                  }
                  setError("");
                  update(i, { unit, factor, expected, delivered, accepted });
                }}
              />
              <Field label="Jumlah seharusnya" required>
                <NumberInput
                  value={l.expected}
                  readOnly={l.extra}
                  onChange={(n) => update(i, { expected: n ?? 0 })}
                />
              </Field>
              <Field label="Jumlah dikirim fisik" required>
                <NumberInput value={l.delivered} onChange={(n) => update(i, { delivered: n ?? 0 })} />
              </Field>
              <Field label="Jumlah diterima layak" required>
                <NumberInput
                  value={l.accepted}
                  readOnly={l.extra}
                  onChange={(n) => update(i, { accepted: n ?? 0 })}
                />
              </Field>
              <div className="qc-totals">
                <span>
                  Ditolak <b>{quantity(Math.max(0, l.delivered - l.accepted), l.unit)}</b>
                </span>
                <span>
                  Kurang <b>{quantity(Math.max(0, l.expected - l.delivered), l.unit)}</b>
                </span>
              </div>
              {item?.tracking !== "Kuantitas" && (
                <>
                  <Field label="Lot / batch">
                    <input value={l.lotCode} onChange={(e) => update(i, { lotCode: e.target.value })} />
                  </Field>
                  <Field label="Kedaluwarsa">
                    <input
                      type="date"
                      value={l.expiry}
                      onChange={(e) => update(i, { expiry: e.target.value })}
                    />
                  </Field>
                </>
              )}
              {(l.delivered !== l.expected || l.accepted !== l.delivered) && (
                <>
                  <Field label="Alasan selisih / penolakan" required className="span-full">
                    <input
                      value={l.reason}
                      onChange={(e) => update(i, { reason: e.target.value })}
                      placeholder="Contoh: kemasan rusak"
                    />
                  </Field>
                  {l.delivered > l.accepted && (
                    <Field label="Penanganan barang ditolak" className="span-full">
                      <select
                        value={l.returnResolved ? "yes" : "no"}
                        onChange={(e) => update(i, { returnResolved: e.target.value === "yes" })}
                      >
                        <option value="yes">Dikembalikan langsung ke supplier</option>
                        <option value="no">Retur fisik masih tertunda</option>
                      </select>
                    </Field>
                  )}
                </>
              )}
            </div>
            <div className="inspection-line-footer">
              {l.extra ? (
                <Badge status="Di luar surat jalan" tone="warning" />
              ) : (
                <QtyConversion qty={l.accepted} factor={l.factor} unit={item?.unit ?? l.unit} />
              )}
              {canSplit && (
                <Button variant="ghost" onClick={() => splitLot(i)}>
                  Pecah lot
                </Button>
              )}
            </div>
          </LineCard>
        );
      })}
      {!form.poId && (
        <AddLine onClick={() => patch({ lines: [...form.lines, asReceiptLine(form.locationId)] })} />
      )}
      {form.poId && <AddLine label="Catat barang tambahan" onClick={addExtra} />}
      <div className="form-divider">Bukti pendukung</div>
      <Attachments values={form.attachments} onChange={(attachments) => patch({ attachments })} />
      {error && (
        <AlertBox tone="danger" title="Periksa input">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
