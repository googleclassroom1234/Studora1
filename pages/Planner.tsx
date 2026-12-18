import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Sparkles, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { usePlan } from "../lib/usePlan";
import { LIMITS } from "../lib/plans";
import { askJSON } from "../lib/ai";

type Task = { id: string; title: string; subject: string | null; due_date: string | null; priority: "low" | "medium" | "high"; completed: boolean; completed_at: string | null };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dot = { high: "bg-red-400", medium: "bg-amber-400", low: "bg-accent2" };

export default function Planner() {
  const { session } = useAuth();
  const { plan } = usePlan();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [title, setTitle] = useState(""); const [subject, setSubject] = useState(""); const [due, setDue] = useState(""); const [prio, setPrio] = useState("medium");
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [day, setDay] = useState<string | null>(null);
  const [goal, setGoal] = useState(() => +(localStorage.getItem("dailyGoal") ?? 3));
  const [aiOpen, setAiOpen] = useState(false); const [aiTopics, setAiTopics] = useState(""); const [aiExam, setAiExam] = useState(""); const [aiHours, setAiHours] = useState(2);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const today = iso(new Date());

  const load = () => supabase.from("study_tasks").select("id,title,subject,due_date,priority,completed,completed_at").order("due_date", { nullsFirst: false })
    .then(({ data, error }) => { if (error) setError("Couldn't load tasks. Make sure the database schema has been installed."); setTasks((data as Task[]) ?? []); });
  useEffect(() => { load(); }, []);

  const open = (tasks ?? []).filter((t) => !t.completed);
  const atLimit = open.length >= LIMITS.openTasks[plan];
  const doneToday = (tasks ?? []).filter((t) => t.completed_at && iso(new Date(t.completed_at)) === today).length;
  const shown = (tasks ?? []).filter((t) => (day ? t.due_date === day : true));
  const upcoming = open.filter((t) => t.due_date && t.due_date >= today).slice(0, 4);

  async function add(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("study_tasks").insert({ user_id: session!.user.id, title: title.trim(), subject: subject.trim() || null, due_date: due || null, priority: prio });
    if (error) return setError("Couldn't add the task."); setTitle(""); setSubject(""); setDue(""); load();
  }
  const toggle = async (t: Task) => { await supabase.from("study_tasks").update({ completed: !t.completed, completed_at: t.completed ? null : new Date().toISOString() }).eq("id", t.id); load(); };
  const remove = async (t: Task) => { await supabase.from("study_tasks").delete().eq("id", t.id); load(); };

  async function schedule() {
    setBusy(true); setError("");
    try {
      const rows = await askJSON<{ title: string; subject?: string; date: string; priority?: string }[]>(`Today is ${today}. Build a study schedule for these subjects/topics: ${aiTopics}. ${aiExam ? `The exam is on ${aiExam}.` : ""} The student can study about ${aiHours} hours per day. Respond ONLY with a JSON array of up to 20 tasks: {"title":"...","subject":"...","date":"YYYY-MM-DD","priority":"low"|"medium"|"high"}. Dates must be today or later.`);
      const valid = rows.filter((r) => r.title && /^\d{4}-\d{2}-\d{2}$/.test(r.date));
      const { error } = await supabase.from("study_tasks").insert(valid.map((r) => ({ user_id: session!.user.id, title: r.title, subject: r.subject ?? null, due_date: r.date, priority: ["low", "medium", "high"].includes(r.priority ?? "") ? r.priority : "medium" })));
      if (error) throw error; setAiOpen(false); setAiTopics(""); load();
    } catch { setError("Couldn't build a schedule. Add more detail about what you're studying and try again."); }
    setBusy(false);
  }

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
    const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => iso(new Date(month.getFullYear(), month.getMonth(), i + 1)))] as (string | null)[];
  }, [month]);

  return (
    <div className="mx-auto grid max-w-5xl gap-6 p-5 md:p-8 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        {atLimit ? <p className="rounded-2xl bg-surface p-4 text-sm">The Free plan holds {LIMITS.openTasks.free} open tasks. <Link className="text-accent2 underline" to="/pricing">Upgrade for the full planner.</Link></p> : (
          <form onSubmit={add} className="grid gap-3 rounded-2xl bg-surface p-4 sm:grid-cols-2">
            <input className="input sm:col-span-2" placeholder="What do you need to study?" value={title} onChange={(e) => setTitle(e.target.value)} required aria-label="Task" />
            <input className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject" />
            <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
            <select className="input" value={prio} onChange={(e) => setPrio(e.target.value)} aria-label="Priority">{["low", "medium", "high"].map((p) => <option key={p} value={p}>{p} priority</option>)}</select>
            <button className="btn-primary">Add task</button>
          </form>
        )}
        <div className="flex items-center justify-between"><h2 className="font-semibold">{day ? `Tasks for ${day}` : "All tasks"}</h2>
          <div className="flex gap-2">{day && <button className="btn-ghost" onClick={() => setDay(null)}>Show all</button>}
            <button className="btn-ghost border border-line" onClick={() => setAiOpen(!aiOpen)}><Sparkles size={15} />AI schedule</button></div></div>
        {aiOpen && (plan === "free" ? <p className="rounded-2xl bg-surface p-4 text-sm">AI schedules are on Plus and Pro. <Link className="text-accent2 underline" to="/pricing">See plans</Link></p> : (
          <div className="space-y-3 rounded-2xl bg-surface p-4">
            <textarea className="input min-h-[80px]" placeholder="What are you studying? e.g. Chemistry chapters 4–6, Calculus limits" value={aiTopics} onChange={(e) => setAiTopics(e.target.value)} aria-label="Topics" />
            <div className="flex flex-wrap items-center gap-3"><input className="input !w-auto" type="date" value={aiExam} onChange={(e) => setAiExam(e.target.value)} aria-label="Exam date" />
              <label className="flex items-center gap-2 text-sm text-muted">Hours per day <input className="input !w-16" type="number" min={1} max={12} value={aiHours} onChange={(e) => setAiHours(+e.target.value)} /></label>
              <button className="btn-primary ml-auto" disabled={busy || aiTopics.trim().length < 3} onClick={schedule}>{busy ? "Planning…" : "Create schedule"}</button></div></div>))}
        {tasks === null ? <div className="h-24 animate-pulse rounded-2xl bg-surface" /> : shown.length === 0 ? (
          <p className="rounded-2xl bg-surface p-8 text-center text-sm text-muted">{day ? "Nothing due this day." : "No tasks yet. Add one above."}</p>
        ) : (
          <ul className="space-y-2">{shown.map((t) => (
            <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-surface p-3.5">
              <input type="checkbox" checked={t.completed} onChange={() => toggle(t)} aria-label={`Mark "${t.title}" complete`} className="h-4 w-4 accent-[rgb(var(--accent))]" />
              <div className="min-w-0 flex-1"><p className={`truncate text-sm ${t.completed ? "text-muted line-through" : ""}`}>{t.title}</p>
                <p className="text-xs text-muted">{[t.subject, t.due_date && (t.due_date < today && !t.completed ? `Overdue · ${t.due_date}` : t.due_date)].filter(Boolean).join(" · ") || "No due date"}</p></div>
              <span className={`h-2 w-2 rounded-full ${dot[t.priority]}`} title={`${t.priority} priority`} />
              <button className="btn-ghost !p-1.5" onClick={() => remove(t)} aria-label={`Delete "${t.title}"`}><Trash2 size={15} /></button></li>))}</ul>
        )}
      </div>
      <aside className="space-y-5">
        <div className="rounded-2xl bg-surface p-4">
          <div className="flex items-center justify-between"><p className="text-sm font-medium">Today's goal</p>
            <label className="flex items-center gap-1.5 text-xs text-muted">Tasks <input className="input !w-14 !py-1" type="number" min={1} max={20} value={goal} onChange={(e) => { setGoal(+e.target.value); localStorage.setItem("dailyGoal", e.target.value); }} aria-label="Daily goal" /></label></div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, (doneToday / Math.max(goal, 1)) * 100)}%` }} /></div>
          <p className="mt-2 text-xs text-muted">{doneToday} of {goal} tasks completed today</p>
        </div>
        <div className="rounded-2xl bg-surface p-4">
          <div className="mb-2 flex items-center justify-between"><button className="btn-ghost !p-1.5" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={16} /></button>
            <p className="text-sm font-medium">{month.toLocaleDateString([], { month: "long", year: "numeric" })}</p>
            <button className="btn-ghost !p-1.5" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={16} /></button></div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">{cells.map((c, i) => c ? (
            <button key={i} onClick={() => setDay(day === c ? null : c)} aria-label={c} className={`relative aspect-square rounded-lg text-xs transition ${day === c ? "bg-accent text-bg" : c === today ? "bg-elevated" : "hover:bg-elevated"}`}>
              {+c.slice(8)}{(tasks ?? []).some((t) => t.due_date === c && !t.completed) && <span className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent2" />}</button>) : <span key={i} />)}</div>
        </div>
        <div className="rounded-2xl bg-surface p-4"><p className="mb-2 text-sm font-medium">Upcoming deadlines</p>
          {upcoming.length === 0 ? <p className="text-xs text-muted">Nothing due soon.</p> : upcoming.map((t) => <p key={t.id} className="flex justify-between gap-2 py-1 text-sm"><span className="truncate">{t.title}</span><span className="shrink-0 text-xs text-muted">{t.due_date}</span></p>)}</div>
      </aside>
    </div>
  );
}
