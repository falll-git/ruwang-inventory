"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import {
  type DB,
  type Session,
  type PageKey,
  type Tone,
  defaultSession,
  sanitizeSession,
  scopedLocations,
  sessionsFor,
} from "./domain";
import { createDemo } from "./seed";
import { applyTransaction } from "./core";
import { Button, Field, IconButton, Modal } from "./ui";

const STORAGE = "ruwang-inventory-demo-v1";
type Snapshot = { db: DB; session: Session; loggedIn: boolean };
type Result<T> = { ok: true; value: T } | { ok: false; error: string };
type Toast = { id: number; tone: Tone; title: string; message?: string };
type Confirm = {
  title: string;
  description: string;
  tone?: Tone;
  label: string;
  reason?: boolean;
  run: (reason: string) => boolean | void;
};
const pages: PageKey[] = [
  "dashboard",
  "stock",
  "catalog",
  "receipts",
  "issues",
  "transfers",
  "opname",
  "alarms",
  "suppliers",
  "orders",
  "reports",
  "settings",
  "shipments",
  "offers",
  "relationships",
  "organizations",
  "invitations",
];
const parseRoute = () => {
  const [p, target] = window.location.hash.replace(/^#\/?/, "").split("/");
  const page = pages.includes(p as PageKey) ? (p as PageKey) : "dashboard";
  try {
    return { page, target: target ? decodeURIComponent(target) : "" };
  } catch {
    return { page, target: "" };
  }
};
type ContextValue = {
  db: DB;
  session: Session;
  ready: boolean;
  loggedIn: boolean;
  page: PageKey;
  target: string;
  navigate: (page: PageKey, target?: string) => void;
  switchSession: (next: Session) => void;
  switchOrg: (id: string) => void;
  switchLocation: (id: string) => void;
  logout: () => void;
  login: (s: Session) => void;
  run: <T>(fn: (db: DB, s: Session) => T, success?: string) => Result<T>;
  confirm: (spec: Confirm) => void;
  toast: (title: string, tone?: Tone, message?: string) => void;
  reset: () => void;
};
const AppContext = createContext<ContextValue | null>(null);
export const useApp = () => {
  const c = useContext(AppContext);
  if (!c) throw new Error("Inventory provider missing");
  return c;
};
function initial(): Snapshot {
  const db = createDemo();
  return { db, session: defaultSession(db), loggedIn: true };
}
export function AppProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot>(initial);
  const ref = useRef(snapshot);
  const [ready, setReady] = useState(false);
  const [route, setRoute] = useState<{ page: PageKey; target: string }>({ page: "dashboard", target: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const [confirmation, setConfirmation] = useState<Confirm | null>(null);
  const [reason, setReason] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const confirming = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE);
      if (raw) {
        const saved: Snapshot = JSON.parse(raw);
        if (saved.db?.schema === 1 && Array.isArray(saved.db.items) && Array.isArray(saved.db.movements)) {
          saved.session = sanitizeSession(saved.db, saved.session);
          ref.current = saved;
          setSnapshot(saved);
        }
      }
    } catch {
      /* A damaged browser snapshot can be safely replaced by the seed. */
    }
    setRoute(parseRoute());
    setReady(true);
    const listener = () => setRoute(parseRoute());
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  function toast(title: string, tone: Tone = "success", message?: string) {
    const key = ++toastId.current;
    setToasts([{ id: key, title, tone, message }]);
    window.setTimeout(() => setToasts((v) => v.filter((t) => t.id !== key)), tone === "danger" ? 8500 : 4500);
  }
  function persist(next: Snapshot) {
    ref.current = next;
    setSnapshot(next);
    try {
      localStorage.setItem(STORAGE, JSON.stringify(next));
    } catch {
      toast("Penyimpanan browser penuh atau diblokir", "warning", "Perubahan masih tersedia pada sesi ini.");
    }
  }
  function navigate(page: PageKey, target = "") {
    const hash = "#/" + page + (target ? "/" + encodeURIComponent(target) : "");
    if (window.location.hash !== hash) window.location.hash = hash;
    setRoute({ page, target });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function switchSession(next: Session) {
    const current = ref.current;
    const adjusted = sanitizeSession(current.db, next);
    setToasts([]);
    persist({ ...current, session: adjusted, loggedIn: true });
    navigate("dashboard");
  }
  function switchOrg(orgId: string) {
    const current = ref.current;
    const options = sessionsFor(current.db, orgId);
    const selected =
      options.find((m) => m.role === "admin" || m.role === "supplier" || m.role === "adminRuwang") ??
      options[0];
    if (!selected) {
      toast(
        "Workspace belum memiliki pengguna aktif",
        "warning",
        "Aktifkan undangan pengguna terlebih dahulu.",
      );
      return;
    }
    switchSession({ ...selected, locationId: scopedLocations(current.db, selected)[0]?.id ?? "" });
  }
  function switchLocation(id: string) {
    const current = ref.current;
    if (id && !scopedLocations(current.db, current.session).some((l) => l.id === id)) {
      toast("Akses lokasi tidak tersedia", "danger");
      return;
    }
    persist({ ...current, session: { ...current.session, locationId: id } });
    if (route.target) navigate(route.page);
  }
  function run<T>(fn: (db: DB, s: Session) => T, success = "Perubahan berhasil disimpan"): Result<T> {
    if (running.current) return { ok: false, error: "Tindakan sedang diproses." };
    running.current = true;
    try {
      const current = ref.current;
      const { draft, value } = applyTransaction(current.db, current.session, fn);
      const session = sanitizeSession(draft, current.session);
      persist({ ...current, db: draft, session });
      if (success) toast(success, "success");
      return { ok: true, value };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      toast("Tindakan belum dapat diproses", "danger", error);
      setConfirmError(error);
      return { ok: false, error };
    } finally {
      running.current = false;
    }
  }
  function confirm(spec: Confirm) {
    confirming.current = false;
    setReason("");
    setConfirmError("");
    setConfirmation(spec);
  }
  function reset() {
    try {
      const keys = Object.keys(sessionStorage).filter((key) => key.startsWith("ri-filter-"));
      for (const key of keys) sessionStorage.removeItem(key);
    } catch {}
    const next = initial();
    persist(next);
    navigate("dashboard");
    toast("Data demo berhasil dikembalikan", "success");
  }
  function logout() {
    setToasts([]);
    persist({ ...ref.current, loggedIn: false });
    navigate("dashboard");
  }
  const value: ContextValue = {
    ...snapshot,
    ready,
    ...route,
    navigate,
    switchSession,
    switchOrg,
    switchLocation,
    logout,
    login: switchSession,
    run,
    confirm,
    toast,
    reset,
  };
  return (
    <AppContext.Provider value={value}>
      {children}
      {confirmation && (
        <Modal
          title={confirmation.title}
          onClose={() => !busy && setConfirmation(null)}
          footer={
            <>
              <Button onClick={() => setConfirmation(null)} disabled={busy}>
                Batal
              </Button>
              <Button
                variant={confirmation.tone === "danger" ? "danger" : "primary"}
                disabled={busy}
                onClick={() => {
                  if (confirming.current) return;
                  if (confirmation.reason && !reason.trim()) {
                    setConfirmError("Alasan wajib diisi.");
                    return;
                  }
                  confirming.current = true;
                  setConfirmError("");
                  setBusy(true);
                  try {
                    if (confirmation.run(reason.trim()) !== false) setConfirmation(null);
                    else confirming.current = false;
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Memproses…" : confirmation.label}
              </Button>
            </>
          }
        >
          <div className={"confirmation-intro tone-" + (confirmation.tone ?? "info")}>
            <span>
              {confirmation.tone === "danger" ? (
                <AlertCircle size={27} />
              ) : confirmation.tone === "warning" ? (
                <AlertTriangle size={27} />
              ) : (
                <Info size={27} />
              )}
            </span>
            <p>{confirmation.description}</p>
          </div>
          {confirmation.reason && (
            <Field label="Alasan" required>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setConfirmError("");
                }}
                placeholder="Tuliskan alasan yang jelas"
              />
            </Field>
          )}
          {confirmError && (
            <p role="alert" className="form-error">
              {confirmError}
            </p>
          )}
        </Modal>
      )}
      <div className="toast-stack" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} role={t.tone === "danger" ? "alert" : "status"} className={"toast toast-" + t.tone}>
            <div className="toast-icon">
              {t.tone === "danger" ? (
                <AlertCircle />
              ) : t.tone === "warning" ? (
                <AlertTriangle />
              ) : t.tone === "info" ? (
                <Info />
              ) : (
                <CheckCircle2 />
              )}
            </div>
            <div>
              <strong>{t.title}</strong>
              {t.message && <p>{t.message}</p>}
            </div>
            <IconButton
              icon={X}
              label="Tutup notifikasi"
              onClick={() => setToasts((all) => all.filter((v) => v.id !== t.id))}
            />
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
