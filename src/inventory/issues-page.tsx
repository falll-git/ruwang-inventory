"use client";
import { useState } from "react";
import { Plus, Send, CheckCircle2, PackageCheck, Edit3, Handshake } from "lucide-react";
import { useApp } from "./store";
import {
  type Issue,
  type IssueLine,
  type IssueType,
  type Condition,
  WAREHOUSE_ROLES,
  VALIDATORS,
  APPROVERS,
  issueVisible,
  hasLocation,
  stockBuckets,
  baseQty,
  round,
  quantity,
  itemName,
  itemUnit,
  locName,
  dateTime,
  scopedLocations,
  lockedBy,
  FINAL_RECEIPT,
} from "./domain";
import { saveIssue, prepareIssue, issueAction, type IssueInput } from "./operations-model";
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
const types: IssueType[] = ["Pemakaian", "Kerusakan", "Kedaluwarsa", "Retur supplier", "Kehilangan"];
export function IssuesPage() {
  const { db, session, target, navigate } = useApp();
  const rows = db.issues
    .filter((r) => issueVisible(db, session, r))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const canCreate = WAREHOUSE_ROLES.includes(session.role) || session.role === "operations";
  const selected = rows.find((r) => r.id === target);
  if (selected) return <IssueDetail key={target} issue={selected} />;
  return (
    <>
      <PageHeading
        title="Pengeluaran barang"
        subtitle="Kelola permintaan, picking, serah terima dan mutasi keluar."
        actions={
          canCreate ? (
            <Button icon={Plus} variant="primary" onClick={() => navigate("issues", "new")}>
              Buat pengeluaran
            </Button>
          ) : undefined
        }
      />
      <div className="mini-summary">
        <span>
          <b>{rows.filter((r) => ["Diajukan", "Menunggu stok"].includes(r.status)).length}</b> Menunggu
          penyiapan
        </span>
        <span>
          <b>{rows.filter((r) => r.status === "Disiapkan").length}</b> Siap serah terima
        </span>
        <span>
          <b>{rows.filter((r) => r.status === "Menunggu validasi").length}</b> Perlu validasi
        </span>
      </div>
      <Panel title="Daftar permintaan">
        <ListTable
          keyName={session.orgId + "-issues"}
          rows={rows}
          rowKey={(r) => r.id}
          searchText={(r) => r.number + " " + r.recipient + " " + r.type + " " + locName(db, r.locationId)}
          statusOf={(r) => r.status}
          statuses={[
            "Draft",
            "Diajukan",
            "Disiapkan",
            "Menunggu stok",
            "Menunggu validasi",
            "Sebagian",
            "Selesai",
            "Ditolak",
            "Dibatalkan",
          ]}
          columns={[
            {
              key: "num",
              label: "Nomor pengeluaran",
              sort: (r) => r.number,
              render: (r) => <TextLink onClick={() => navigate("issues", r.id)}>{r.number}</TextLink>,
            },
            { key: "to", label: "Tujuan / penerima", render: (r) => r.recipient },
            { key: "type", label: "Jenis", render: (r) => r.type },
            { key: "loc", label: "Lokasi asal", render: (r) => locName(db, r.locationId) },
            { key: "date", label: "Waktu", sort: (r) => r.updatedAt, render: (r) => dateTime(r.updatedAt) },
            { key: "status", label: "Status", render: (r) => <Badge status={r.status} /> },
          ]}
        />
      </Panel>
      {target === "new" && canCreate && <IssueForm onClose={() => navigate("issues")} />}
    </>
  );
}
function IssueDetail({ issue: d }: { issue: Issue }) {
  const { db, session, navigate, run, confirm } = useApp();
  const [edit, setEdit] = useState(false),
    [prepare, setPrepare] = useState(false);
  const canWarehouse = WAREHOUSE_ROLES.includes(session.role);
  const requestRole = canWarehouse || session.role === "operations";
  const validator = (d.type === "Kehilangan" ? APPROVERS : VALIDATORS).includes(session.role);
  const act = (action: Parameters<typeof issueAction>[3], reason = "") =>
    run(
      (draft, s) => issueAction(draft, s, d.id, action, reason),
      action === "finalize" ? "Pengeluaran berhasil diposting" : "Status pengeluaran diperbarui",
    ).ok;
  const open = !["Selesai", "Ditolak", "Dibatalkan"].includes(d.status),
    hasPosted = d.lines.some((l) => l.posted > 0);
  return (
    <>
      <DocumentHeading
        title="Pengeluaran"
        number={d.number}
        status={d.status}
        subtitle={d.recipient + " · " + d.type}
        back={() => navigate("issues")}
        actions={
          <>
            {hasPosted && (
              <PrintButton
                filename={d.number}
                headers={[
                  "Dokumen",
                  "Lokasi asal",
                  "Penerima",
                  "Barang",
                  "Jumlah keluar",
                  "Satuan dasar",
                  "Alasan",
                  "Status",
                ]}
                rows={d.lines.map((l) => [
                  d.number,
                  locName(db, d.locationId),
                  d.recipient,
                  itemName(db, l.itemId),
                  l.posted,
                  itemUnit(db, l.itemId),
                  d.reason,
                  d.status,
                ])}
              />
            )}
            {d.status === "Draft" && requestRole && (
              <>
                <Button icon={Edit3} onClick={() => setEdit(true)}>
                  Edit draft
                </Button>
                <Button icon={Send} variant="primary" onClick={() => act("submit")}>
                  Ajukan permintaan
                </Button>
              </>
            )}
            {["Diajukan", "Menunggu stok", "Sebagian"].includes(d.status) && canWarehouse && (
              <>
                <Button
                  onClick={() =>
                    confirm({
                      title: "Tunda hingga stok tersedia",
                      description: "Jumlah yang belum diserahkan tetap tercatat sebagai permintaan.",
                      tone: "warning",
                      reason: true,
                      label: "Menunggu stok",
                      run: (reason) => act("wait", reason),
                    })
                  }
                >
                  Menunggu stok
                </Button>
                <Button icon={PackageCheck} variant="primary" onClick={() => setPrepare(true)}>
                  Siapkan barang
                </Button>
              </>
            )}
            {d.status === "Disiapkan" && requestRole && (
              <Button
                icon={Handshake}
                variant="primary"
                onClick={() =>
                  confirm({
                    title: "Konfirmasi serah terima",
                    description:
                      "Penerima menyepakati jumlah yang diserahkan, termasuk pemenuhan sebagian jika ada.",
                    label: "Setujui serah terima",
                    tone: "info",
                    run: () => act("handover"),
                  })
                }
              >
                Konfirmasi serah terima
              </Button>
            )}
            {d.status === "Menunggu validasi" && validator && (
              <Button
                icon={CheckCircle2}
                variant="primary"
                onClick={() =>
                  confirm({
                    title: "Validasi pengeluaran barang?",
                    description:
                      locName(db, d.locationId) +
                      " mengeluarkan " +
                      d.lines
                        .filter((l) => l.planned > 0)
                        .map((l) => quantity(l.planned, l.unit) + " " + itemName(db, l.itemId))
                        .join(", ") +
                      ". Stok diperiksa ulang sebelum diposting.",
                    tone: "warning",
                    label: "Finalisasi pengeluaran",
                    run: () => act("finalize"),
                  })
                }
              >
                Validasi pengeluaran
              </Button>
            )}
            {open && hasPosted && VALIDATORS.includes(session.role) && (
              <Button
                onClick={() =>
                  confirm({
                    title: "Tutup sisa permintaan?",
                    description:
                      "Jumlah yang sudah diposting tetap tercatat. Sisa permintaan ditutup dengan alasan.",
                    tone: "danger",
                    reason: true,
                    label: "Tutup sisa",
                    run: (reason) => act("close", reason),
                  })
                }
              >
                Tutup sisa
              </Button>
            )}
            {open && !hasPosted && requestRole && (
              <Button
                variant="danger"
                onClick={() =>
                  confirm({
                    title: "Batalkan permintaan?",
                    description: "Permintaan dibatalkan tanpa mengurangi stok.",
                    tone: "danger",
                    reason: true,
                    label: "Batalkan permintaan",
                    run: (reason) => act("cancel", reason),
                  })
                }
              >
                Batalkan
              </Button>
            )}
            {open && !hasPosted && VALIDATORS.includes(session.role) && d.status !== "Draft" && (
              <Button
                variant="ghost"
                onClick={() =>
                  confirm({
                    title: "Tolak permintaan?",
                    description: "Catat alasan penolakan untuk pemohon.",
                    tone: "danger",
                    reason: true,
                    label: "Tolak",
                    run: (reason) => act("reject", reason),
                  })
                }
              >
                Tolak
              </Button>
            )}
          </>
        }
      />
      {lockedBy(db, d.locationId) && d.status === "Menunggu validasi" && (
        <AlertBox tone="warning" title="Lokasi terkunci">
          Selesaikan sesi stock opname untuk memfinalisasi pengeluaran.
        </AlertBox>
      )}
      {d.status === "Sebagian" && (
        <AlertBox tone="warning" title="Permintaan terpenuhi sebagian">
          Sisa dapat disiapkan lagi setelah stok tersedia, atau ditutup dengan alasan.
        </AlertBox>
      )}
      <div className="two-grid">
        <DocumentMeta db={db} doc={d}>
          <DetailPair label="Tujuan">{d.recipient}</DetailPair>
          <DetailPair label="Jenis pengeluaran">{d.type}</DetailPair>
          <DetailPair label="Alasan">{d.reason}</DetailPair>
          {d.receiptId && (
            <DetailPair label="Referensi penerimaan">
              <TextLink onClick={() => navigate("receipts", d.receiptId)}>
                {db.receipts.find((r) => r.id === d.receiptId)?.number}
              </TextLink>
            </DetailPair>
          )}
          {d.closedReason && <DetailPair label="Penutupan sisa">{d.closedReason}</DetailPair>}
        </DocumentMeta>
        <DocumentHistory db={db} doc={d} />
      </div>
      <Panel title="Rincian barang">
        <DataTable
          rows={d.lines}
          rowKey={(l) => l.id}
          pagination={false}
          columns={[
            { key: "item", label: "Barang", render: (l) => <strong>{itemName(db, l.itemId)}</strong> },
            { key: "req", label: "Diminta", render: (l) => quantity(l.qty, l.unit) },
            {
              key: "available",
              label: "Tersedia",
              render: (l) =>
                quantity(
                  stockBuckets(db, l.itemId, d.locationId)
                    .filter((b) => b.effective === l.condition)
                    .reduce((n, b) => n + b.qty, 0),
                  itemUnit(db, l.itemId),
                ),
            },
            { key: "plan", label: "Disiapkan", render: (l) => quantity(l.planned, l.unit) },
            {
              key: "posted",
              label: "Keluar aktual",
              render: (l) => (
                <strong className="text-success">{quantity(l.posted, itemUnit(db, l.itemId))}</strong>
              ),
            },
            {
              key: "left",
              label: "Sisa",
              render: (l) => quantity(Math.max(0, round(baseQty(l) - l.posted)), itemUnit(db, l.itemId)),
            },
            { key: "cond", label: "Kondisi", render: (l) => <Badge status={l.condition} /> },
          ]}
        />
      </Panel>
      {edit && <IssueForm issue={d} onClose={() => setEdit(false)} />}
      {prepare && <PrepareForm issue={d} onClose={() => setPrepare(false)} />}
    </>
  );
}
function IssueForm({ issue, onClose }: { issue?: Issue; onClose: () => void }) {
  const { db, session, run, navigate } = useApp();
  const loc = issue?.locationId ?? (session.locationId || scopedLocations(db, session)[0]?.id || "");
  const destinations = db.locations.filter(
    (l) =>
      l.orgId === session.orgId &&
      l.active &&
      !l.stock &&
      (session.role !== "operations" || hasLocation(db, session, l.id)),
  );
  const initialLine = (locId: string): IssueLine => ({
    ...newLine(db, session.orgId, locId),
    planned: 1,
    posted: 0,
    lotId: "",
    condition: "Layak",
  });
  const [form, setForm] = useState<IssueInput>(
    issue
      ? { ...issue, lines: issue.lines.map((l) => ({ ...l })) }
      : {
          locationId: loc,
          destinationId: destinations[0]?.id ?? "",
          recipient: destinations[0]?.name ?? "",
          type: "Pemakaian",
          receiptId: "",
          notes: "",
          reason: "",
          attachments: [],
          lines: [initialLine(loc)],
        },
  );
  const [error, setError] = useState("");
  const patch = (p: Partial<IssueInput>) => setForm((f) => ({ ...f, ...p }));
  const update = (i: number, p: Partial<IssueLine>) =>
    setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) }));
  const submit = (send: boolean) => {
    const r = run(
      (d, s) => saveIssue(d, s, form, send, issue?.id),
      send ? "Permintaan pengeluaran diajukan" : "Draft pengeluaran disimpan",
    );
    if (r.ok) {
      onClose();
      navigate("issues", r.value.id);
    } else setError(r.error);
  };
  const setType = (type: IssueType) =>
    patch({
      type,
      lines: form.lines.map((l) => ({
        ...l,
        condition: type === "Kerusakan" ? "Rusak" : type === "Kedaluwarsa" ? "Kedaluwarsa" : "Layak",
        lotId: "",
      })),
    });
  return (
    <Modal
      title={issue ? "Edit permintaan" : "Buat pengeluaran"}
      subtitle="Permintaan tidak mengurangi stok sampai serah terima divalidasi."
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button onClick={() => submit(false)}>Simpan draft</Button>
          <Button variant="primary" onClick={() => submit(true)}>
            Ajukan permintaan
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <LocationField
          db={db}
          session={session}
          value={form.locationId}
          label="Lokasi asal"
          onChange={(locId) => patch({ locationId: locId, lines: [initialLine(locId)] })}
        />
        <Field label="Jenis pengeluaran">
          <select value={form.type} onChange={(e) => setType(e.target.value as IssueType)}>
            {(session.role === "operations" ? ["Pemakaian"] : types).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        {form.type === "Pemakaian" && (
          <Field label="Tujuan pemakaian" required>
            <select
              value={form.destinationId}
              onChange={(e) =>
                patch({
                  destinationId: e.target.value,
                  recipient: destinations.find((d) => d.id === e.target.value)?.name ?? "",
                })
              }
            >
              <option value="">Pilih dapur / tujuan</option>
              {destinations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Nama penerima / tujuan" required>
          <input value={form.recipient} onChange={(e) => patch({ recipient: e.target.value })} />
        </Field>
        {form.type === "Retur supplier" && (
          <Field label="Penerimaan terkait">
            <select value={form.receiptId} onChange={(e) => patch({ receiptId: e.target.value })}>
              <option value="">Referensi belum tersedia</option>
              {db.receipts
                .filter(
                  (r) =>
                    r.orgId === session.orgId &&
                    r.locationId === form.locationId &&
                    FINAL_RECEIPT.includes(r.status),
                )
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.number}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <Field label="Alasan" required className="span-full">
          <input
            value={form.reason}
            onChange={(e) => patch({ reason: e.target.value })}
            placeholder="Contoh: kebutuhan operasional dapur"
          />
        </Field>
      </div>
      <div className="form-divider">Barang yang diminta</div>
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
                items={itemsAt(db, session.orgId, form.locationId)}
                value={l.itemId}
                onChange={(item) => update(i, { itemId: item.id, unit: item.unit, factor: 1, lotId: "" })}
              />
              <UnitPicker
                item={item}
                value={l.unit}
                onChange={(unit, factor) => update(i, { unit, factor })}
              />
              <Field label="Jumlah diminta" required>
                <NumberInput value={l.qty} onChange={(n) => update(i, { qty: n ?? 0 })} />
              </Field>
              {form.type !== "Pemakaian" && (
                <Field label="Kondisi stok">
                  <select
                    value={l.condition}
                    onChange={(e) => update(i, { condition: e.target.value as Condition, lotId: "" })}
                  >
                    {(form.type === "Kerusakan"
                      ? ["Rusak", "Karantina"]
                      : form.type === "Kedaluwarsa"
                        ? ["Kedaluwarsa"]
                        : ["Layak", "Karantina", "Rusak", "Kedaluwarsa"]
                    ).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Lot / batch">
                <select value={l.lotId} onChange={(e) => update(i, { lotId: e.target.value })}>
                  <option value="">Otomatis · FEFO</option>
                  {stockBuckets(db, l.itemId, form.locationId)
                    .filter((b) => b.effective === l.condition && b.lotId)
                    .map((b) => (
                      <option key={b.lotId} value={b.lotId}>
                        {b.code} · {quantity(b.qty, item?.unit)}
                        {b.expiry ? " · " + b.expiry : ""}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
            <div className="line-meta">
              <QtyConversion qty={l.qty} factor={l.factor} unit={item?.unit ?? l.unit} />
              <span>
                Stok tersedia:{" "}
                <b>
                  {quantity(
                    stockBuckets(db, l.itemId, form.locationId)
                      .filter((b) => b.effective === l.condition)
                      .reduce((n, b) => n + b.qty, 0),
                    item?.unit,
                  )}
                </b>
              </span>
            </div>
          </LineCard>
        );
      })}
      <AddLine onClick={() => patch({ lines: [...form.lines, initialLine(form.locationId)] })} />
      <div className="form-divider">Bukti / catatan</div>
      <Field label="Catatan">
        <textarea rows={2} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
      </Field>
      <Attachments values={form.attachments} onChange={(attachments) => patch({ attachments })} />
      {error && (
        <AlertBox tone="danger" title="Periksa permintaan">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
function PrepareForm({ issue: d, onClose }: { issue: Issue; onClose: () => void }) {
  const { db, run } = useApp();
  const [values, setValues] = useState<Record<string, { qty: number; lotId: string }>>(() =>
    Object.fromEntries(
      d.lines.map((l) => [l.id, { qty: round((baseQty(l) - l.posted) / l.factor), lotId: l.lotId }]),
    ),
  );
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    const r = run((db, s) => prepareIssue(db, s, d.id, values, reason), "Barang siap diserahkan");
    if (r.ok) onClose();
    else setError(r.error);
  };
  return (
    <Modal
      title="Siapkan barang"
      subtitle="Pilih jumlah sebenarnya yang dapat diserahkan dan lot yang digunakan."
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={submit}>
            Simpan penyiapan
          </Button>
        </>
      }
    >
      <AlertBox title="Periksa ketersediaan stok" tone="info">
        Jika stok kurang, masukkan jumlah sebagian dan catat alasan. Stok baru berkurang setelah validasi
        akhir.
      </AlertBox>
      {d.lines.map((l, i) => {
        const item = db.items.find((i) => i.id === l.itemId)!;
        const available = stockBuckets(db, l.itemId, d.locationId).filter((b) => b.effective === l.condition);
        return (
          <LineCard key={l.id} number={i + 1} caption={item.name}>
            <div className="form-grid">
              <DetailPair label="Sisa permintaan">
                {quantity(round(baseQty(l) - l.posted), item.unit)}
              </DetailPair>
              <DetailPair label="Stok tersedia">
                {quantity(
                  available.reduce((n, b) => n + b.qty, 0),
                  item.unit,
                )}
              </DetailPair>
              <Field label={"Jumlah serah terima (" + l.unit + ")"}>
                <NumberInput
                  value={values[l.id].qty}
                  onChange={(n) => setValues({ ...values, [l.id]: { ...values[l.id], qty: n ?? 0 } })}
                />
              </Field>
              <Field label="Lot">
                <select
                  value={values[l.id].lotId}
                  onChange={(e) =>
                    setValues({ ...values, [l.id]: { ...values[l.id], lotId: e.target.value } })
                  }
                >
                  <option value="">Otomatis · FEFO</option>
                  {available
                    .filter((b) => b.lotId)
                    .map((b) => (
                      <option key={b.lotId} value={b.lotId}>
                        {b.code} · {quantity(b.qty, item.unit)}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
          </LineCard>
        );
      })}
      <Field label="Alasan pemenuhan sebagian">
        <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {error && (
        <AlertBox title="Tidak dapat menyiapkan barang" tone="danger">
          {error}
        </AlertBox>
      )}
    </Modal>
  );
}
