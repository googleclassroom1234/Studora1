import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CalendarCheck, ClipboardCheck, FileText, Home, Layers, CreditCard, LogOut, Menu, MessageSquarePlus, PanelLeftClose, PanelLeftOpen, Settings, Sparkles, StickyNote, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";

const nav = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/tutor", label: "AI Tutor", icon: Sparkles },
  { to: "/flashcards", label: "Flashcards", icon: Layers },
  { to: "/notes", label: "Notes", icon: StickyNote },
  { to: "/tests", label: "Practice Tests", icon: ClipboardCheck },
  { to: "/planner", label: "Study Planner", icon: CalendarCheck },
  { to: "/reader", label: "Document Reader", icon: FileText },
];
type Convo = { id: string; title: string | null };

export default function Layout() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [convos, setConvos] = useState<Convo[]>([]);
  const [plan, setPlan] = useState("Free");
  useEffect(() => {
    supabase.from("subscriptions").select("plan,status").order("created_at", { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => { if (data?.plan && data.status === "active") setPlan(String(data.plan)[0].toUpperCase() + String(data.plan).slice(1)); });
  }, []);
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    supabase.from("conversations").select("id,title").order("updated_at", { ascending: false }).limit(8)
      .then(({ data }) => setConvos((data as Convo[]) ?? []));
  }, [loc.pathname]);

  const email = session?.user.email ?? "";
  const name = (session?.user.user_metadata?.full_name as string) || email.split("@")[0];
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${isActive ? "bg-elevated text-ink" : "text-muted hover:bg-surface hover:text-ink hover:translate-x-0.5"}`;

  const sidebar = (
    <div className="flex h-full flex-col gap-1 p-3">
      <div className="mb-2 flex items-center justify-between px-2 py-1">
        {!collapsed && <span className="text-lg font-semibold text-accent">Studora</span>}
        <button className="btn-ghost hidden !p-1.5 md:inline-flex" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar">
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <button className="btn-ghost !p-1.5 md:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
      </div>
      <button className="btn-primary mb-2" onClick={() => navigate("/tutor")}><MessageSquarePlus size={16} />{!collapsed && "New Chat"}</button>
      {nav.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={link} title={n.label}><n.icon size={18} />{!collapsed && n.label}</NavLink>
      ))}
      {!collapsed && (
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
          <p className="px-3 pb-1 text-xs text-muted">Recent conversations</p>
          {convos.length === 0 && <p className="px-3 text-xs text-muted">No conversations yet.</p>}
          {convos.map((c) => <NavLink key={c.id} to={`/tutor/${c.id}`} className={link}><span className="truncate">{c.title || "Untitled"}</span></NavLink>)}
        </div>
      )}
      <div className="mt-auto space-y-1 border-t border-line pt-3">
        <NavLink to="/pricing" className={link}><CreditCard size={18} />{!collapsed && "Plans & billing"}</NavLink>
        <NavLink to="/settings" className={link}><Settings size={18} />{!collapsed && "Settings"}</NavLink>
        <div className="flex items-center gap-3 rounded-xl px-3 py-2">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent/20 text-sm font-medium text-accent2">{name[0]?.toUpperCase()}</div>
          {!collapsed && <div className="min-w-0 flex-1"><p className="truncate text-sm">{name}</p><p className="truncate text-xs text-muted">Plan: {plan}</p></div>}
          <button className="btn-ghost !p-1.5" aria-label="Log out" onClick={() => supabase.auth.signOut()}><LogOut size={16} /></button>
        </div>
      </div>
    </div>
  );

  const title = nav.find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)))?.label ?? (loc.pathname.startsWith("/settings") ? "Settings" : loc.pathname.startsWith("/pricing") ? "Plans & billing" : "Studora");
  return (
    <div className="flex h-full">
      <aside className={`hidden shrink-0 border-r border-line bg-bg2 transition-all md:block ${collapsed ? "w-[72px]" : "w-64"}`}>{sidebar}</aside>
      {open && <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-bg2 transition-transform md:hidden ${open ? "translate-x-0" : "-translate-x-full"}`}>{sidebar}</aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-3 border-b border-line px-4">
          <button className="btn-ghost !p-1.5 md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <h1 className="text-base font-semibold">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/pricing" className="hidden rounded-full bg-elevated px-3 py-1 text-xs text-accent2 transition hover:bg-line sm:inline">{plan} plan</Link>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto"><Outlet /></main>
      </div>
    </div>
  );
}
