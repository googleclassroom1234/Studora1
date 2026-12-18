import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { usePlan } from "../lib/usePlan";
import { LIMITS, monthStart } from "../lib/plans";

const Card = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="space-y-3 rounded-2xl bg-surface p-5"><h3 className="font-semibold">{title}</h3>{children}</section>;

export default function Settings() {
  const { session } = useAuth(); const { plan } = usePlan();
  const [name, setName] = useState((session?.user.user_metadata?.full_name as string) ?? "");
  const [pw, setPw] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [light, setLight] = useState(document.documentElement.classList.contains("light"));
  const [use, setUse] = useState<{ ai: number; docs: number; tests: number } | null>(null);
  const [confirm, setConfirm] = useState(""); const [busy, setBusy] = useState(false);

  useEffect(() => {
    const lim = LIMITS.ai[plan]; const d = new Date(); if (lim.per === "day") d.setHours(0, 0, 0, 0); else { d.setDate(1); d.setHours(0, 0, 0, 0); }
    const c = (t: string, col = "created_at", since = monthStart()) => supabase.from(t).select("id", { count: "exact", head: true }).gte(col, since).then((r) => r.count ?? 0);
    Promise.all([supabase.from("usage_tracking").select("id", { count: "exact", head: true }).eq("kind", "ai_message").gte("created_at", d.toISOString()).then((r) => r.count ?? 0), c("documents"), c("practice_tests")]).then(([ai, docs, tests]) => setUse({ ai, docs, tests }));
  }, [plan]);

  async function saveProfile() {
    const { error } = await supabase.auth.updateUser({ data: { full_name: name.trim() } });
    if (!error) await supabase.from("profiles").upsert({ id: session!.user.id, full_name: name.trim() });
    setMsg(error ? { ok: false, t: "Couldn't save your profile." } : { ok: true, t: "Profile saved." });
  }
  async function savePw() {
    const { error } = await supabase.auth.updateUser({ password: pw });
    setMsg(error ? { ok: false, t: error.message } : { ok: true, t: "Password changed." }); if (!error) setPw("");
  }
  function theme(l: boolean) { setLight(l); document.documentElement.classList.toggle("light", l); localStorage.setItem("theme", l ? "light" : "dark"); }
  async function deleteAccount() {
    setBusy(true);
    const { error } = await supabase.functions.invoke("delete-account", { headers: { Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}` } });
    if (error) { setMsg({ ok: false, t: "Couldn't delete the account. Deploy the delete-account function and try again." }); setBusy(false); } else await supabase.auth.signOut();
  }
  const lim = LIMITS.ai[plan];
  const bar = (label: string, n: number, max: number) => (
    <div><div className="flex justify-between text-sm"><span>{label}</span><span className="text-muted">{n} / {Number.isFinite(max) ? max : "Unlimited"}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg"><div className="h-full rounded-full bg-accent" style={{ width: Number.isFinite(max) ? `${Math.min(100, (n / max) * 100)}%` : "0%" }} /></div></div>);
  return (
    <div className="mx-auto max-w-2xl space-y-5 p-5 md:p-8">
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-accent/10 text-accent2" : "bg-red-500/10 text-red-300"}`}>{msg.t}</p>}
      <Card title="Profile">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" />
        <input className="input opacity-60" value={session?.user.email ?? ""} disabled aria-label="Email" />
        <button className="btn-primary" onClick={saveProfile}>Save profile</button></Card>
      <Card title="Change password">
        <input className="input" type="password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+ characters)" aria-label="New password" />
        <button className="btn-primary" disabled={pw.length < 8} onClick={savePw}>Change password</button></Card>
      <Card title="Appearance">
        <div className="flex gap-2">{[false, true].map((l) => <button key={String(l)} onClick={() => theme(l)} aria-pressed={light === l} className={`btn border ${light === l ? "border-accent bg-accent/10" : "border-line text-muted"}`}>{l ? "Light" : "Dark"}</button>)}</div></Card>
      <Card title="Plan and usage">
        <p className="text-sm text-muted">You're on <span className="font-medium text-ink">{plan[0].toUpperCase() + plan.slice(1)}</span>. <Link className="text-accent2 underline" to="/pricing">Manage plan and billing</Link></p>
        {use === null ? <div className="h-16 animate-pulse rounded-xl bg-bg" /> : <div className="space-y-3">
          {bar(`AI messages this ${lim.per}`, use.ai, lim.n)}{bar("Document uploads this month", use.docs, LIMITS.docs[plan])}{bar("Practice tests this month", use.tests, LIMITS.tests[plan])}</div>}</Card>
      <Card title="Delete account">
        <p className="text-sm text-muted">This permanently deletes your account, conversations, notes, decks, tests, tasks and documents. Cancel any paid plan in billing first.</p>
        <input className="input" placeholder='Type DELETE to confirm' value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Type DELETE to confirm" />
        <button className="btn bg-red-500 text-white hover:bg-red-400" disabled={confirm !== "DELETE" || busy} onClick={deleteAccount}>{busy ? "Deleting…" : "Delete my account"}</button></Card>
    </div>
  );
}
