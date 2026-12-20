"use client";
import { AppProvider, useApp } from "@/inventory/store";
import { Shell, Login, navigation } from "@/inventory/shell";
import { Dashboard } from "@/inventory/dashboard";
import { StockPage, CatalogPage, AlarmPage } from "@/inventory/stock-pages";
import { ReceiptsPage } from "@/inventory/receipts-page";
import { IssuesPage } from "@/inventory/issues-page";
import { TransfersPage } from "@/inventory/transfers-page";
import { OpnamePage } from "@/inventory/opname-page";
import { OrdersPage, ShipmentsPage } from "@/inventory/orders-page";
import {
  SuppliersPage,
  RelationshipsPage,
  OffersPage,
  OrganizationsPage,
  InvitationsPage,
} from "@/inventory/partner-pages";
import { SettingsPage } from "@/inventory/settings-page";
import { ReportsPage } from "@/inventory/reports-page";
import { Button, Empty, Panel } from "@/inventory/ui";
function Workspace() {
  const { loggedIn, page, session, navigate } = useApp();
  if (!loggedIn) return <Login />;
  const allowed = navigation(session.role).some((n) => n.key === page);
  const pages = {
    dashboard: Dashboard,
    stock: StockPage,
    catalog: CatalogPage,
    receipts: ReceiptsPage,
    issues: IssuesPage,
    transfers: TransfersPage,
    opname: OpnamePage,
    alarms: AlarmPage,
    suppliers: SuppliersPage,
    orders: OrdersPage,
    reports: ReportsPage,
    settings: SettingsPage,
    shipments: ShipmentsPage,
    offers: OffersPage,
    relationships: RelationshipsPage,
    organizations: OrganizationsPage,
    invitations: InvitationsPage,
  };
  const Page = pages[page];
  return (
    <Shell>
      {allowed ? (
        <Page key={session.orgId + "|" + session.role + "|" + page} />
      ) : (
        <Panel>
          <Empty
            title="Akses dibatasi"
            text="Peran aktif tidak memiliki izin membuka halaman ini."
            action={
              <Button variant="primary" onClick={() => navigate("dashboard")}>
                Kembali ke dashboard
              </Button>
            }
          />
        </Panel>
      )}
    </Shell>
  );
}
export default function Home() {
  return (
    <AppProvider>
      <Workspace />
    </AppProvider>
  );
}
