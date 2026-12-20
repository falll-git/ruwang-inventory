"use client";

import { ArrowRight, ArrowUpRight, Building2, ClipboardList, ShoppingCart, Truck } from "lucide-react";
import { CLOSED_ORDER, dateLabel, locName, orderVisible, orgName, shipmentRemaining } from "./domain";
import { useApp } from "./store";
import { Badge, Button, DataTable, Empty, PageHeading, TextLink } from "./ui";
import { WarehouseDesk } from "./warehouse-desk";

export function Dashboard() {
  const { session } = useApp();
  if (session.role === "supplier") return <SupplierDashboard />;
  if (session.role === "adminRuwang") return <PlatformDashboard />;
  return <WarehouseDesk />;
}

function PortalFigure({ label, value, onClick }: { label: string; value: number; onClick: () => void }) {
  return (
    <button className="desk-figure" type="button" onClick={onClick}>
      <strong>{value}</strong>
      <span>{label}</span>
    </button>
  );
}

function SupplierDashboard() {
  const { db, session, navigate } = useApp();
  const orders = db.orders.filter((p) => orderVisible(db, session, p));
  const active = orders.filter((p) => !CLOSED_ORDER.includes(p.status));
  const newOrders = active.filter((p) => p.status === "Menunggu supplier");
  const pendingChanges = active.filter((p) => p.status === "Revisi" || p.closure);
  const confirmation = active.filter((p) => ["Terkonfirmasi", "Diproses"].includes(p.status));
  const exceptions = active.filter((p) => p.status === "Selisih");
  const ships = db.shipments
    .filter((s) => s.supplierId === session.orgId)
    .map((ship) => ({ ship, active: ship.lines.some((l) => shipmentRemaining(db, ship, l) > 0) }))
    .sort((a, b) => Number(b.active) - Number(a.active) || b.ship.shippedAt.localeCompare(a.ship.shippedAt));
  const priority = [...newOrders, ...exceptions, ...pendingChanges, ...active];
  const queue = priority.filter(
    (p, index) => priority.findIndex((candidate) => candidate.id === p.id) === index,
  );
  return (
    <>
      <PageHeading
        title="Dashboard supplier"
        subtitle={orgName(db, session.orgId)}
        actions={
          <Button variant="primary" icon={ShoppingCart} onClick={() => navigate("orders")}>
            Lihat pesanan
          </Button>
        }
      />
      <div className="desk-workspace portal-workspace">
        <section className="desk-board">
          <div className="desk-figures portal-figures" aria-label="Ringkasan pesanan supplier">
            <PortalFigure
              value={newOrders.length}
              label="Menunggu tanggapan"
              onClick={() => navigate("orders")}
            />
            <PortalFigure
              value={confirmation.length}
              label="Siap diproses"
              onClick={() => navigate("orders")}
            />
            <PortalFigure
              value={pendingChanges.length}
              label="Perubahan & penutupan"
              onClick={() => navigate("orders")}
            />
            <PortalFigure
              value={exceptions.length}
              label="Selisih penerimaan"
              onClick={() => navigate("orders")}
            />
          </div>
          <div className="desk-section-head">
            <div>
              <h2>Antrean pesanan</h2>
              <p>Tanggapi PO, siapkan barang, atau periksa hasil QC toko.</p>
            </div>
            <TextLink onClick={() => navigate("orders")}>
              Seluruh PO <ArrowRight size={15} />
            </TextLink>
          </div>
          <DataTable
            rows={queue.slice(0, 7)}
            rowKey={(p) => p.id}
            pagination={false}
            mobile="cards"
            emptyTitle="Antrean pesanan kosong"
            columns={[
              {
                key: "po",
                label: "Pesanan",
                render: (p) => (
                  <div>
                    <TextLink onClick={() => navigate("orders", p.id)}>{p.number}</TextLink>
                    <div className="muted small">{orgName(db, p.orgId)}</div>
                  </div>
                ),
              },
              { key: "to", label: "Tujuan", render: (p) => locName(db, p.locationId) },
              { key: "eta", label: "Estimasi", render: (p) => dateLabel(p.expectedDate) },
              {
                key: "status",
                label: "Status",
                render: (p) => <Badge status={p.closure ? "Penutupan diajukan" : p.status} />,
              },
            ]}
          />
        </section>
        <aside className="desk-rail" aria-label="Pengiriman supplier">
          <button type="button" className="opname-ticket portal-ticket" onClick={() => navigate("shipments")}>
            <span className="ticket-label">
              <Truck size={19} /> Pengiriman aktif <ArrowUpRight size={17} />
            </span>
            <span className="ticket-date">
              <strong>{ships.filter((x) => x.active).length}</strong>
              <span>Menunggu pemeriksaan toko</span>
            </span>
            <span className="ticket-status">
              Lihat surat jalan <ArrowRight size={15} />
            </span>
          </button>
          <section className="desk-board desk-orders">
            <div className="desk-section-head">
              <div>
                <h2>Surat jalan terakhir</h2>
              </div>
              <TextLink onClick={() => navigate("shipments")}>
                Semua <ArrowUpRight size={15} />
              </TextLink>
            </div>
            {ships.length ? (
              <ul>
                {ships.slice(0, 4).map(({ ship, active }) => (
                  <li key={ship.id}>
                    <button type="button" onClick={() => navigate("shipments", ship.id)}>
                      <span>
                        <strong>{ship.deliveryRef}</strong>
                        <small>
                          {locName(db, ship.locationId)} · {dateLabel(ship.eta)}
                        </small>
                      </span>
                      <Badge
                        status={active ? "Dikirim" : "Diperiksa"}
                        tone={active ? "info" : "success"}
                        compact
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Belum ada pengiriman" text="Surat jalan dibuat dari PO terkonfirmasi." />
            )}
          </section>
        </aside>
      </div>
      <section className="desk-board">
        <div className="desk-section-head">
          <div>
            <h2>Hubungan toko</h2>
          </div>
          <TextLink onClick={() => navigate("relationships")}>
            Kelola hubungan <ArrowUpRight size={15} />
          </TextLink>
        </div>
        <DataTable
          rows={db.relations.filter((r) => r.supplierId === session.orgId)}
          rowKey={(r) => r.id}
          pagination={false}
          mobile="cards"
          columns={[
            {
              key: "name",
              label: "Toko",
              render: (r) => (
                <TextLink onClick={() => navigate("relationships", r.id)}>{orgName(db, r.storeId)}</TextLink>
              ),
            },
            { key: "status", label: "Status", render: (r) => <Badge status={r.status} /> },
            { key: "date", label: "Dibuat", render: (r) => dateLabel(r.at) },
          ]}
        />
      </section>
    </>
  );
}

function PlatformDashboard() {
  const { db, navigate } = useApp();
  const organizations = db.organizations.filter((o) => !o.external);
  const invitationCount = db.members.filter((m) => m.status === "Diundang").length;
  return (
    <>
      <PageHeading
        title="Dashboard platform"
        subtitle="Onboarding dan hubungan organisasi"
        actions={
          <Button variant="primary" icon={Building2} onClick={() => navigate("organizations", "new")}>
            Daftarkan organisasi
          </Button>
        }
      />
      <div className="desk-workspace portal-workspace">
        <section className="desk-board">
          <div
            className="desk-figures portal-figures portal-platform-figures"
            aria-label="Ringkasan organisasi"
          >
            <PortalFigure
              value={organizations.filter((o) => o.kind === "store" && o.status === "Aktif").length}
              label="Bisnis aktif"
              onClick={() => navigate("organizations")}
            />
            <PortalFigure
              value={organizations.filter((o) => o.kind === "supplier" && o.status === "Aktif").length}
              label="Supplier portal"
              onClick={() => navigate("organizations")}
            />
            <PortalFigure
              value={db.relations.filter((r) => r.status === "Aktif").length}
              label="Hubungan aktif"
              onClick={() => navigate("relationships")}
            />
          </div>
          <div className="desk-section-head">
            <div>
              <h2>Organisasi terdaftar</h2>
            </div>
            <TextLink onClick={() => navigate("organizations")}>
              Kelola organisasi <ArrowRight size={15} />
            </TextLink>
          </div>
          <DataTable
            rows={organizations.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))}
            rowKey={(o) => o.id}
            mobile="cards"
            columns={[
              {
                key: "name",
                label: "Organisasi",
                render: (o) => <TextLink onClick={() => navigate("organizations", o.id)}>{o.name}</TextLink>,
              },
              {
                key: "kind",
                label: "Jenis",
                render: (o) => (o.kind === "store" ? "Toko / restoran" : "Supplier"),
              },
              { key: "city", label: "Kota", render: (o) => o.city },
              { key: "status", label: "Status", render: (o) => <Badge status={o.status} /> },
            ]}
          />
        </section>
        <aside className="desk-rail" aria-label="Undangan dan hubungan">
          <button
            type="button"
            className="opname-ticket portal-ticket"
            onClick={() => navigate("invitations")}
          >
            <span className="ticket-label">
              <ClipboardList size={19} /> Undangan pengguna <ArrowUpRight size={17} />
            </span>
            <span className="ticket-date">
              <strong>{invitationCount}</strong>
              <span>Menunggu aktivasi</span>
            </span>
            <span className="ticket-status">
              Kelola undangan <ArrowRight size={15} />
            </span>
          </button>
          <section className="desk-board desk-orders">
            <div className="desk-section-head">
              <div>
                <h2>Hubungan usaha</h2>
              </div>
              <TextLink onClick={() => navigate("relationships")}>
                Semua <ArrowUpRight size={15} />
              </TextLink>
            </div>
            <ul>
              {[...db.relations]
                .sort((a, b) => b.at.localeCompare(a.at))
                .slice(0, 3)
                .map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => navigate("relationships", r.id)}>
                      <span>
                        <strong>{orgName(db, r.storeId)}</strong>
                        <small>{orgName(db, r.supplierId)}</small>
                      </span>
                      <Badge status={r.status} compact />
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
