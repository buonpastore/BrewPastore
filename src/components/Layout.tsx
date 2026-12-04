import { Suspense } from "react";
import { UserAvatar } from "./UserAvatar";
import { FileViewer } from "./FileViewer";
import { adminBackup, backToAdmin } from "../impersonate";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  House, BookOpen, Beer, Wheat, Wallet, Wrench, MessageCircle, Settings, LogOut, Star, Coins,
  type LucideIcon,
  Calculator, ClipboardList, LayoutGrid, Milk, Sparkles, FlaskConical, Timer,
  Disc3, Warehouse, Gauge, TrendingUp, CircleGauge, CalendarDays,
} from "lucide-react";
import { supabase, FACE_IMG } from "../lib";
import { useAuth } from "../auth";
import { QuotePopup } from "./QuoteOfTheDay";
import { UpdateBanner } from "./UpdateBanner";
import { VERSION_LABEL } from "../version";

interface Tab { to: string; label: string; short?: string; icon: LucideIcon; color: string; also?: string[]; sub?: string }
/** Sottogruppi di una sezione (es. Utilità: strumenti e svago). */
const SUBS: Record<string, { key: string; label: string }[]> = {
  utilita: [{ key: "strumenti", label: "🧪 Strumenti" }, { key: "svago", label: "🎲 Svago" }],
};
interface Group { key: string; label: string; icon: LucideIcon; to: string; color: string; tabs?: Tab[] }

/** Pulsanti di sezione tutti su una riga, più piccoli (prova; false = due per riga). */
const ONE_ROW = true;
/** Ultima pagina aperta di ogni sezione (su questo telefono). */
const LAST_KEY = "pastorizia-ultima-pagina";

export const GROUPS: Group[] = [
  { key: "home", label: "Home", icon: House, to: "/", color: "var(--text)" },
  {
    key: "produzione", label: "Produzione", icon: Beer, to: "/ricette", color: "var(--gold)",
    tabs: [
      { to: "/ricette", label: "Ricette", icon: BookOpen, color: "var(--gold)" },
      { to: "/batch", label: "Batch", icon: Beer, color: "var(--teal)" },
      { to: "/degustazioni", label: "Degustazioni", icon: Star, color: "var(--magenta)" },
      { to: "/cantina", label: "Cantina", icon: Warehouse, color: "var(--violet)" },
    ],
  },
  {
    key: "conti", label: "Economia", icon: Coins, to: "/costi", color: "var(--teal)",
    tabs: [
      { to: "/costi", label: "Costi birre", short: "Costi", icon: Calculator, color: "var(--gold)" },
      { to: "/materie-prime", label: "Materie prime", short: "Materie", icon: Wheat, color: "var(--teal)", also: ["/acquisti"] },
      { to: "/ricavi", label: "Ricavi", short: "Ricavi", icon: TrendingUp, color: "var(--magenta)" },
      { to: "/impianto", label: "Preventivi impianto", short: "Preventivi", icon: Wrench, color: "var(--violet)" },
    ],
  },
  {
    key: "chat", label: "Attività", icon: MessageCircle, to: "/task", color: "var(--magenta)",
    tabs: [
      { to: "/task", label: "Task", short: "Task", icon: ClipboardList, color: "var(--gold)" },
      { to: "/spese", label: "Spese condivise", short: "Spese", icon: Wallet, color: "var(--teal)" },
      { to: "/chat", label: "Chat", icon: MessageCircle, color: "var(--magenta)" },
      { to: "/eventi", label: "Eventi", icon: CalendarDays, color: "var(--violet)" },
    ],
  },
  {
    key: "utilita", label: "Utilità", icon: LayoutGrid, to: "/utilita/carbonazione", color: "var(--violet)",
    tabs: [
      // strumenti: calcoli, conversioni e aggiustamenti
      { to: "/utilita/carbonazione", label: "Carbonazione", short: "CO₂", icon: Sparkles, color: "var(--gold)", sub: "strumenti" },
      { to: "/utilita/ph", label: "Correzione pH", short: "pH", icon: FlaskConical, color: "var(--teal)", sub: "strumenti" },
      { to: "/utilita/densita", label: "Correzione densità", short: "Densità", icon: Gauge, color: "var(--magenta)", sub: "strumenti" },
      { to: "/utilita/pressione", label: "Pressione bar/PSI", short: "Bar/PSI", icon: CircleGauge, color: "var(--violet)", sub: "strumenti" },
      { to: "/utilita/timer", label: "Timer luppoli", short: "Timer", icon: Timer, color: "var(--hop)", sub: "strumenti" },
      // svago
      { to: "/utilita/bottiglie", label: "Conta bottiglie", short: "Bottiglie", icon: Milk, color: "var(--gold)", sub: "svago" },
      { to: "/utilita/ruota", label: "La ruota", short: "Ruota", icon: Disc3, color: "var(--teal)", sub: "svago" },
    ],
  },
];

function groupOf(path: string): Group {
  if (path === "/") return GROUPS[0];
  if (path.startsWith("/impostazioni") || path.startsWith("/storico")) return { key: "impostazioni", label: "Impostazioni", icon: Settings, to: "/impostazioni", color: "var(--muted)" };
  return GROUPS.find((g) => g.key !== "home" && (path.startsWith(g.to) || g.tabs?.some((t) => tabActive(t, path)))) ?? GROUPS[0];
}

function tabActive(t: Tab, path: string) {
  return path.startsWith(t.to) || Boolean(t.also?.some((a) => path.startsWith(a)));
}

function initials(name?: string) {
  return (name ?? "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

export function Layout() {
  const { profile, isAdmin } = useAuth();
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  // telefono: mentre scrivi nascondo la barra in basso (su iPhone con la tastiera "galleggia" a metà schermo)
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "TEXTAREA" || t.tagName === "SELECT"
      || (t.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "file", "range", "color"].includes((t as HTMLInputElement).type)));
    let timer = 0;
    const onIn = (e: FocusEvent) => { if (isField(e.target)) { window.clearTimeout(timer); document.body.classList.add("typing"); } };
    const onOut = (e: FocusEvent) => {
      if (!isField(e.target)) return;
      timer = window.setTimeout(() => {
        if (isField(document.activeElement)) return;
        document.body.classList.remove("typing");
        window.scrollTo(window.scrollX, window.scrollY);   // riporta la barra al suo posto
      }, 150);
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => { document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); };
  }, []);
  const current = groupOf(loc.pathname);
  // ogni sezione ricorda l'ultima pagina aperta (es. Attività → Chat): tornandoci si riapre lì
  const [lastPath, setLastPath] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}"); } catch { return {}; } });
  useEffect(() => {
    if (current.key === "home") return;
    const here = loc.pathname + loc.search;
    setLastPath((m) => {
      if (m[current.key] === here) return m;
      const next = { ...m, [current.key]: here };
      try { localStorage.setItem(LAST_KEY, JSON.stringify(next)); } catch { /* niente */ }
      return next;
    });
  }, [loc.pathname, loc.search, current.key]);
  // toccando la sezione in cui si è già, si torna alla sua prima pagina
  const groupTo = (g: Group) => (current.key === g.key ? g.to : lastPath[g.key] ?? g.to);

  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img className="brand-logo" src={FACE_IMG} alt="" />
          <span className="brand-text">
            <span className="brand-name">Pastorizia</span>
            <span className="brand-tag">birre da pascolo <span className="brand-ver">{VERSION_LABEL}</span></span>
          </span>
        </NavLink>
        <div className="user">
          <span className="user-name">{profile?.display_name}</span>
          {isAdmin && <span className="badge admin">admin</span>}
          <NavLink to="/impostazioni" className="avatar" title="Impostazioni e profilo" aria-label="Impostazioni">
            <span className="avatar-in"><UserAvatar id={profile?.id} size={34} className="flat" /></span>
            <span className="avatar-gear"><Settings size={12} strokeWidth={2.5} /></span>
          </NavLink>
          <button className="icon-btn desktop-only" title="Esci" onClick={() => supabase.auth.signOut()}><LogOut size={18} /></button>
        </div>
      </header>

      <nav className="sidebar">
        {GROUPS.map((g) => {
          const Icon = g.icon;
          const active = current.key === g.key;
          return (
            <div key={g.key}>
              <NavLink to={groupTo(g)} end={g.to === "/"} className={active ? "active" : ""} style={{ ["--c" as string]: g.color }}>
                <Icon size={19} strokeWidth={2} /> <span>{g.label}</span>
              </NavLink>
              {g.tabs && active && (
                <div className="sub">
                  {g.tabs.map((t) => <NavLink key={t.to} to={t.to} style={{ ["--c" as string]: t.color }} className={tabActive(t, loc.pathname) ? "active" : ""}>{t.label}</NavLink>)}
                </div>
              )}
            </div>
          );
        })}
        <div className="sidebar-foot">
          <NavLink to="/impostazioni" className="sidebar-logout"><Settings size={17} /> Impostazioni</NavLink>
          <button className="sidebar-logout" onClick={() => supabase.auth.signOut()}><LogOut size={17} /> Esci</button>
          <NavLink to="/impostazioni#versioni" className="sidebar-ver">Pastorizia {VERSION_LABEL}</NavLink>
        </div>
      </nav>

      <main className="content">
        <UpdateBanner />
        <FileViewer />
        {adminBackup() && (
          <div className="impersonate-bar">
            👤 Stai usando l'app come <strong>{profile?.display_name}</strong>
            <button className="btn small" onClick={() => backToAdmin()}>Torna a {adminBackup()?.name}</button>
          </div>
        )}
        {current.tabs && (() => {
          // con i sottogruppi mostro solo i pulsanti del gruppo della pagina aperta
          const subs = SUBS[current.key];
          const activeTab = current.tabs.find((t) => tabActive(t, loc.pathname));
          const sub = subs ? (activeTab?.sub ?? subs[0].key) : null;
          const tabs = sub ? current.tabs.filter((t) => t.sub === sub) : current.tabs;
          return (
          <>
            <div className="section-title">{current.label}</div>
            {subs && (
              <div className="pv-views sub-switch">
                {subs.map((g) => (
                  <NavLink key={g.key} to={current.tabs!.find((t) => t.sub === g.key)!.to} className={"pv-view" + (sub === g.key ? " on" : "")}>{g.label}</NavLink>
                ))}
              </div>
            )}
            <nav className={"section-tabs" + (ONE_ROW ? " one-row" + (tabs.length >= 7 ? " many" : "") : (tabs.length >= 4 ? " two-cols" : "") + (tabs.length >= 4 && tabs.length % 2 ? " odd" : ""))}
              style={{ ["--n" as string]: ONE_ROW ? tabs.length : tabs.length >= 4 ? 2 : tabs.length }}>
              {tabs.map(({ to, label, short, icon: Icon, color }) => (
                <NavLink key={to} to={to} style={{ ["--c" as string]: color }} className={tabActive({ to, label, icon: Icon, color, also: current.tabs!.find((t) => t.to === to)?.also }, loc.pathname) ? "active" : ""}>
                  <Icon size={16} /> <span className="st-long">{label}</span><span className="st-short">{short ?? label}</span>
                </NavLink>
              ))}
            </nav>
          </>
          );
        })()}
        <Suspense fallback={<div className="page-loading" aria-busy="true">🍺</div>}><Outlet /></Suspense>
      </main>

      {/* navigazione stile app su telefono */}
      <nav className="bottom-nav">
        {GROUPS.map((g) => {
          const Icon = g.icon;
          const active = current.key === g.key;
          return (
            <NavLink key={g.key} to={groupTo(g)} end={g.to === "/"} className={active ? "active" : ""} style={{ ["--c" as string]: g.color }}>
              <Icon size={22} strokeWidth={active ? 2.4 : 1.8} />
              <span>{g.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <QuotePopup />
    </div>
  );
}

export function Tabs({ tabs, active, onChange, grid = false, full = false, wide = false }: { tabs: [string, string][]; active: string; onChange: (k: string) => void; grid?: boolean; full?: boolean; wide?: boolean }) {
  return (
    <div className={"tabs" + (grid ? " tabs-grid" : "") + (full ? " tabs-full" : "") + (wide ? " tabs-wide" : "")} role="tablist" style={full ? { ["--n" as string]: tabs.length } : undefined}>
      {tabs.map(([k, label]) => (
        <button key={k} role="tab" aria-selected={active === k} className={active === k ? "active" : ""} onClick={() => onChange(k)}>
          {label}
        </button>
      ))}
    </div>
  );
}
