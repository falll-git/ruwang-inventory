"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  Package,
  Boxes,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  ClipboardCheck,
  Bell,
  Truck,
  ShoppingCart,
  ChartNoAxesCombined,
  Settings,
  Building2,
  Handshake,
  Tag,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  LogOut,
  MapPin,
  CircleHelp,
  RotateCcw,
  X,
  Warehouse,
  Mail,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "./store";
import {
  type PageKey,
  type Role,
  ROLE_LABEL,
  READ_STOCK,
  REPORT_ROLES,
  STORE_ROLES,
  memberName,
  scopedLocations,
  sessionsFor,
  visibleNotices,
  hasLocation,
} from "./domain";
import { Button, Field, IconButton } from "./ui";
import { NotificationInbox } from "./notification-inbox";

type NavItem = { key: PageKey; label: string; icon: LucideIcon; roles?: Role[]; group: string };
const storeNav: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Workspace" },
  { key: "stock", label: "Persediaan", icon: Boxes, group: "Persediaan", roles: READ_STOCK },
  {
    key: "catalog",
    label: "Katalog barang",
    icon: Package,
    group: "Persediaan",
    roles: ["owner", "admin", "head", "warehouse"],
  },
  {
    key: "receipts",
    label: "Penerimaan",
    icon: ArrowDownToLine,
    group: "Transaksi",
    roles: ["owner", "admin", "head", "warehouse", "finance"],
  },
  {
    key: "issues",
    label: "Pengeluaran",
    icon: ArrowUpFromLine,
    group: "Transaksi",
    roles: ["owner", "admin", "head", "warehouse", "operations", "finance"],
  },
  {
    key: "transfers",
    label: "Transfer",
    icon: ArrowLeftRight,
    group: "Transaksi",
    roles: ["owner", "admin", "head", "warehouse", "finance"],
  },
  {
    key: "opname",
    label: "Stock opname",
    icon: ClipboardCheck,
    group: "Transaksi",
    roles: ["owner", "admin", "head", "warehouse", "finance"],
  },
  {
    key: "alarms",
    label: "Alarm",
    icon: Bell,
    group: "Pengadaan",
    roles: ["owner", "admin", "head", "finance"],
  },
  {
    key: "suppliers",
    label: "Supplier",
    icon: Truck,
    group: "Pengadaan",
    roles: ["owner", "admin", "head", "finance"],
  },
  {
    key: "orders",
    label: "Pesanan pembelian",
    icon: ShoppingCart,
    group: "Pengadaan",
    roles: ["owner", "admin", "head", "finance"],
  },
  { key: "reports", label: "Laporan", icon: ChartNoAxesCombined, group: "Manajemen", roles: REPORT_ROLES },
  {
    key: "settings",
    label: "Pengaturan",
    icon: Settings,
    group: "Manajemen",
    roles: ["owner", "admin", "head"],
  },
];
const supplierNav: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Workspace" },
  { key: "orders", label: "Pesanan pembelian", icon: ShoppingCart, group: "Operasional" },
  { key: "shipments", label: "Pengiriman", icon: Truck, group: "Operasional" },
  { key: "offers", label: "Penawaran barang", icon: Tag, group: "Manajemen" },
  { key: "relationships", label: "Hubungan toko", icon: Handshake, group: "Manajemen" },
  { key: "settings", label: "Profil & pengaturan", icon: Settings, group: "Manajemen" },
];
const platformNav: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Platform" },
  { key: "organizations", label: "Organisasi", icon: Building2, group: "Onboarding" },
  { key: "relationships", label: "Hubungan usaha", icon: Handshake, group: "Onboarding" },
  { key: "invitations", label: "Undangan pengguna", icon: Mail, group: "Onboarding" },
];
export function navigation(role: Role) {
  return (role === "supplier" ? supplierNav : role === "adminRuwang" ? platformNav : storeNav).filter(
    (n) => !n.roles || n.roles.includes(role),
  );
}
function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-mark">
        <i />
        <i />
        <i />
      </span>
      {!compact && (
        <span className="brand-name">
          <b>ruwang</b>
          <span>inventory</span>
        </span>
      )}
    </div>
  );
}
function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
}
export function Login() {
  const { db, login } = useApp();
  const [org, setOrg] = useState("nori");
  const options = sessionsFor(db, org);
  const [selected, setSelected] = useState("");
  const chosen =
    options.find((s) => s.userId === selected) ??
    options.find((s) => ["admin", "supplier", "adminRuwang"].includes(s.role)) ??
    options[0];
  const locations = chosen ? scopedLocations(db, chosen) : [];
  const [loc, setLoc] = useState("");
  return (
    <main className="login-page">
      <section className="login-brand">
        <Brand />
        <div>
          <span className="login-icon">
            <Warehouse size={36} />
          </span>
          <h1>
            Persediaan terkendali.
            <br />
            Operasional lebih tenang.
          </h1>
          <p>Satu workspace untuk toko, gudang, dan supplier.</p>
        </div>
        <span>Ruwang Inventory · Demo interaktif</span>
      </section>
      <section className="login-form">
        <div className="login-card">
          <Brand />
          <h1>Masuk ke workspace</h1>
          <p>Pilih akun simulasi untuk menjelajahi aplikasi.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (chosen) login({ ...chosen, locationId: loc || locations[0]?.id || "" });
            }}
          >
            <Field label="Organisasi" required>
              <select
                value={org}
                onChange={(e) => {
                  setOrg(e.target.value);
                  setSelected("");
                  setLoc("");
                }}
              >
                {db.organizations
                  .filter((o) => o.status === "Aktif" && !o.external)
                  .map((o) => (
                    <option value={o.id} key={o.id}>
                      {o.name}
                    </option>
                  ))}
                <option value="ruwang">Ruwang Platform</option>
              </select>
            </Field>
            <Field label="Akun / peran" required>
              <select
                value={chosen?.userId ?? ""}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setLoc("");
                }}
              >
                {options.map((s) => (
                  <option key={s.userId} value={s.userId}>
                    {memberName(db, s.userId)} — {ROLE_LABEL[s.role]}
                  </option>
                ))}
              </select>
            </Field>
            {locations.length > 0 && (
              <Field label="Lokasi aktif">
                <select value={loc || locations[0].id} onChange={(e) => setLoc(e.target.value)}>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Button type="submit" variant="primary" className="full-width" disabled={!chosen}>
              Masuk demo <ChevronRight size={17} />
            </Button>
          </form>
          <div className="login-note">
            <CircleHelp size={16} /> Akun demo menggunakan data lokal untuk presentasi.
          </div>
        </div>
      </section>
    </main>
  );
}
export function Shell({ children }: { children: ReactNode }) {
  const {
    db,
    session,
    page,
    navigate,
    switchOrg,
    switchSession,
    switchLocation,
    run,
    confirm,
    logout,
    reset,
    ready,
  } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const mobileClose = useRef<HTMLButtonElement>(null);
  const nav = navigation(session.role);
  const user = memberName(db, session.userId);
  const notices = visibleNotices(db, session);
  const unreadNotices = notices.filter((n) => !n.readBy.includes(session.userId));
  const unread = unreadNotices.length;
  const activeAlarms = db.alarms.filter(
    (a) =>
      a.orgId === session.orgId &&
      a.status !== "Selesai" &&
      hasLocation(db, session, a.locationId) &&
      (!session.locationId || a.locationId === session.locationId),
  );
  const alarmCount = activeAlarms.length;
  const alarmCritical = activeAlarms.some((a) => a.severity === "Habis");
  const locations = scopedLocations(db, session);
  const hasStore = STORE_ROLES.includes(session.role);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("ri-sidebar") === "true");
    } catch {}
  }, []);
  useEffect(() => {
    setDrawer(false);
    setUserMenu(false);
  }, [page, session.orgId, session.role]);
  useEffect(() => {
    if (!drawer) return;
    const previous = document.activeElement;
    mobileClose.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [drawer]);
  const go = (key: PageKey) => {
    navigate(key);
    setDrawer(false);
  };
  const mark = (id: string) =>
    run((draft, s) => {
      const n = visibleNotices(draft, s).find((n) => n.id === id);
      if (n && !n.readBy.includes(s.userId)) n.readBy.push(s.userId);
    }, "");
  const markAll = () =>
    run((draft, s) => {
      for (const n of visibleNotices(draft, s)) if (!n.readBy.includes(s.userId)) n.readBy.push(s.userId);
    }, "");
  const resetAsk = () => {
    setDrawer(false);
    setUserMenu(false);
    confirm({
      title: "Reset seluruh data demo?",
      description:
        "Semua transaksi, perubahan master, dan notifikasi simulasi di browser ini akan kembali ke data awal. Tindakan ini tidak dapat dibatalkan.",
      label: "Reset data",
      tone: "danger",
      run: () => {
        reset();
        return true;
      },
    });
  };
  return (
    <div className={"app-shell" + (collapsed ? " shell-collapsed" : "") + (drawer ? " drawer-open" : "")}>
      <button className="drawer-overlay" aria-label="Tutup navigasi" onClick={() => setDrawer(false)} />
      <aside className="sidebar" aria-label="Navigasi utama">
        <div className="sidebar-brand">
          <button
            type="button"
            className="brand-button"
            onClick={() => go("dashboard")}
            aria-label="Beranda Ruwang Inventory"
          >
            <Brand />
          </button>
          <button
            ref={mobileClose}
            className="sidebar-mobile-close"
            aria-label="Tutup menu"
            onClick={() => setDrawer(false)}
          >
            <X size={22} />
          </button>
        </div>
        <nav>
          {nav.map((item, index) => {
            const newGroup = index === 0 || nav[index - 1].group !== item.group;
            return (
              <div key={item.key}>
                {newGroup && <div className="nav-group-label">{item.group}</div>}
                <button
                  type="button"
                  aria-current={page === item.key ? "page" : undefined}
                  className={"nav-link " + (page === item.key ? "nav-active" : "")}
                  onClick={() => go(item.key)}
                  title={item.label}
                >
                  <item.icon size={20} strokeWidth={1.8} />
                  <span>{item.label}</span>
                  {item.key === "alarms" && alarmCount > 0 && (
                    <b className={"nav-count" + (alarmCritical ? "" : " nav-count-warning")}>{alarmCount}</b>
                  )}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="sidebar-logout"
            onClick={() => {
              setDrawer(false);
              logout();
            }}
          >
            <LogOut size={17} />
            <span>Keluar akun</span>
          </button>
          <button className="sidebar-reset" onClick={resetAsk} title="Reset data demo">
            <RotateCcw size={17} />
            <span>Reset demo</span>
          </button>
          <button
            className="sidebar-collapse"
            onClick={() => {
              setCollapsed((v) => {
                try {
                  localStorage.setItem("ri-sidebar", String(!v));
                } catch {}
                return !v;
              });
            }}
            aria-label={collapsed ? "Perluas sidebar" : "Perkecil sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span>Perkecil menu</span>
          </button>
          <div className="sidebar-footer">
            <div className="live-dot" />
            <span>Mode demo</span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="top-main">
            <IconButton
              icon={Menu}
              label="Buka menu"
              className="mobile-menu"
              onClick={() => setDrawer(true)}
            />
            <div className="workspace-select workspace-home">
              <Building2 size={18} />
              <select
                aria-label="Pilih workspace"
                value={session.orgId}
                onChange={(e) => switchOrg(e.target.value)}
              >
                {db.organizations
                  .filter((o) => o.status === "Aktif" && !o.external && sessionsFor(db, o.id).length > 0)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                <option value="ruwang">Ruwang Platform</option>
              </select>
              <ChevronDown size={14} />
            </div>
            {hasStore && (
              <>
                <span className="top-divider" />
                <div className="workspace-select location-select">
                  <MapPin size={18} />
                  <select
                    aria-label="Pilih lokasi"
                    value={session.locationId}
                    onChange={(e) => switchLocation(e.target.value)}
                  >
                    <option value="">Semua lokasi</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
              </>
            )}
          </div>
          <div className="top-end">
            <span className="demo-label">
              <span /> Demo
            </span>
            <button
              className="bell-button"
              type="button"
              aria-label={"Notifikasi" + (unread ? " (" + unread + ")" : "")}
              onClick={() => setNoticesOpen(true)}
            >
              <Bell size={21} strokeWidth={1.8} />
              {unread > 0 && (
                <span
                  className={
                    "notification-count" +
                    (unreadNotices.some((n) => n.tone === "danger") ? "" : " notification-count-info")
                  }
                >
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </button>
            <span className="top-divider" />
            <div className="role-select">
              <span className="avatar">{initials(user)}</span>
              <div className="role-label">
                <select
                  value={session.userId}
                  aria-label="Ganti peran demo"
                  onChange={(e) => {
                    const m = sessionsFor(db, session.orgId).find((m) => m.userId === e.target.value);
                    if (m) switchSession({ ...m, locationId: session.locationId });
                  }}
                >
                  {sessionsFor(db, session.orgId).map((s) => (
                    <option key={s.userId} value={s.userId}>
                      {ROLE_LABEL[s.role]}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} />
                <span>{user}</span>
              </div>
            </div>
            <div className="profile-menu-wrap">
              <IconButton icon={MoreHorizontal} label="Menu akun" onClick={() => setUserMenu((v) => !v)} />
              {userMenu && (
                <div className="popover profile-menu">
                  <strong>{user}</strong>
                  <p>{ROLE_LABEL[session.role]}</p>
                  <button
                    onClick={() => {
                      setUserMenu(false);
                      resetAsk();
                    }}
                  >
                    <RotateCcw size={16} /> Reset data demo
                  </button>
                  <button
                    onClick={() => {
                      setUserMenu(false);
                      logout();
                    }}
                  >
                    <LogOut size={16} /> Keluar akun
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="main-content" aria-busy={!ready}>
          {children}
        </main>
        <nav className="bottom-nav" aria-label="Navigasi cepat ponsel">
          {nav
            .filter((n) =>
              ["dashboard", "stock", "receipts", "orders", "organizations", "issues"].includes(n.key),
            )
            .slice(0, 4)
            .map((n) => (
              <button key={n.key} className={page === n.key ? "active" : ""} onClick={() => go(n.key)}>
                <n.icon size={21} />
                <span>{n.key === "orders" ? "PO" : n.key === "dashboard" ? "Beranda" : n.label}</span>
              </button>
            ))}
          <button onClick={() => setDrawer(true)}>
            <Menu size={21} />
            <span>Menu</span>
          </button>
        </nav>
      </div>
      {noticesOpen && (
        <NotificationInbox
          notices={notices}
          userId={session.userId}
          onClose={() => setNoticesOpen(false)}
          onMarkAll={markAll}
          canOpen={(n) => nav.some((v) => v.key === n.page)}
          needsAttention={(n) =>
            n.page !== "alarms" || db.alarms.some((a) => a.id === n.entityId && a.status !== "Selesai")
          }
          onOpen={(n) => {
            mark(n.id);
            if (!nav.some((v) => v.key === n.page)) return;
            setNoticesOpen(false);
            if (
              n.locationId &&
              hasLocation(db, session, n.locationId) &&
              session.locationId &&
              session.locationId !== n.locationId
            )
              switchLocation(n.locationId);
            navigate(n.page, n.entityId);
          }}
        />
      )}
    </div>
  );
}
