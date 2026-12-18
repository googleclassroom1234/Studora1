import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Bold, FolderPlus, Heading1, Heading2, Italic, List, ListChecks, ListOrdered, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { usePlan } from "../lib/usePlan";
import { askAI } from "../lib/ai";
import { htmlToText } from "../lib/extract";
import Confirm from "../components/Confirm";

type Note = { id: string; title: string; content: string; folder_id: string | null; updated_at: string };
type Folder = { id: string; name: string };
const AI = { Summarize: "Summarize this note in clear bullet points.", Rewrite: "Rewrite this text to be clearer and better organized. Keep the meaning.", Explain: "Explain this in simple language with an example.", "Study questions": "Write 8 study questions (with short answers) based on this text." } as const;

export default function Notes() {
  const { session } = useAuth();
  const { plan } = usePlan();
  const ed = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [folder, setFolder] = useState<string>("all");
  const [q, setQ] = useState("");
  const [active, setActive] = useState<Note | null>(null);
  const [saved, setSaved] = useState("");
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [ai, setAi] = useState<{ label: string; text: string } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [n, f] = await Promise.all([supabase.from("notes").select("id,title,content,folder_id,updated_at").order("updated_at", { ascending: false }), supabase.from("note_folders").select("id,name").order("name")]);
    if (n.error) setError("Couldn't load notes. Make sure the database schema has been installed.");
    setNotes((n.data as Note[]) ?? []); setFolders((f.data as Folder[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (ed.current && active) ed.current.innerHTML = active.content; }, [active?.id]);

  function persist(patch: Partial<Note>) {
    if (!active) return; setSaved("Saving…");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      const { error } = await supabase.from("notes").update(patch).eq("id", active.id);
      setSaved(error ? "Couldn't save" : "Saved");
    }, 700);
  }
  const onInput = () => { const c = ed.current!.innerHTML; setActive((a) => a && { ...a, content: c }); persist({ content: c }); };
  const cmd = (c: string, v?: string) => { ed.current?.focus(); document.execCommand(c, false, v); onInput(); };

  async function create() {
    const { data, error } = await supabase.from("notes").insert({ user_id: session!.user.id, title: "Untitled", content: "", folder_id: folder !== "all" ? folder : null }).select("id,title,content,folder_id,updated_at").single();
    if (error) return setError("Couldn't create the note."); await load(); setActive(data as Note); setSaved("");
  }
  async function addFolder() {
    const name = newFolder?.trim(); setNewFolder(null); if (!name) return;
    await supabase.from("note_folders").insert({ user_id: session!.user.id, name }); load();
  }
  async function removeNote() {
    await supabase.from("notes").delete().eq("id", active!.id); setDel(false); setActive(null); load();
  }
  async function runAI(label: keyof typeof AI) {
    const sel = window.getSelection()?.toString().trim();
    const text = sel || ed.current?.innerText.trim() || "";
    if (text.length < 10) return setError("Write a little more in the note first.");
    setAiBusy(true); setError("");
    try { setAi({ label, text: await askAI([{ role: "user", content: `${AI[label]}\n\n${text}` }]) }); }
    catch (e) { setError(e instanceof Error ? e.message : "AI request failed."); }
    setAiBusy(false);
  }
  function insertAI() {
    if (!ai || !ed.current) return;
    const esc = ai.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");
    ed.current.innerHTML += `<h2>${ai.label}</h2><p>${esc}</p>`; setAi(null); onInput();
  }

  const list = (notes ?? []).filter((n) => (folder === "all" || n.folder_id === folder) && (!q || (n.title + " " + htmlToText(n.content)).toLowerCase().includes(q.toLowerCase())));
  const btn = "btn-ghost !p-2";
  return (
    <div className="flex h-full">
      <aside className={`${active ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col gap-3 border-r border-line p-4 md:w-72`}>
        <div className="flex gap-2">
          <div className="relative flex-1"><Search size={15} className="absolute left-3 top-3 text-muted" /><input className="input !pl-9" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search notes" /></div>
          <button className="btn-primary !px-3" onClick={create} aria-label="New note"><Plus size={16} /></button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[{ id: "all", name: "All" }, ...folders].map((f) => (
            <button key={f.id} onClick={() => setFolder(f.id)} className={`rounded-full px-3 py-1 text-xs transition ${folder === f.id ? "bg-accent text-bg" : "bg-surface text-muted hover:text-ink"}`}>{f.name}</button>
          ))}
          {newFolder === null ? <button className="rounded-full bg-surface px-2.5 py-1 text-muted hover:text-ink" onClick={() => setNewFolder("")} aria-label="New folder"><FolderPlus size={13} /></button>
            : <input autoFocus className="input !w-28 !py-1 text-xs" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} onBlur={addFolder} onKeyDown={(e) => e.key === "Enter" && addFolder()} placeholder="Folder name" aria-label="Folder name" />}
        </div>
        {error && <p role="alert" className="rounded-xl bg-red-500/10 p-2.5 text-xs text-red-300">{error}</p>}
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {notes === null ? [0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-surface" />) :
            list.length === 0 ? <p className="p-4 text-center text-sm text-muted">{notes.length ? "No notes match." : "No notes yet. Create your first one."}</p> :
            list.map((n) => (
              <button key={n.id} onClick={() => { setActive(n); setSaved(""); }} className={`block w-full rounded-xl p-3 text-left transition ${active?.id === n.id ? "bg-elevated" : "hover:bg-surface"}`}>
                <p className="truncate text-sm font-medium">{n.title || "Untitled"}</p>
                <p className="truncate text-xs text-muted">{htmlToText(n.content).slice(0, 60) || "Empty note"}</p>
              </button>))}
        </div>
      </aside>
      <section className={`${active ? "flex" : "hidden md:grid"} min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4 md:p-6 md:place-items-center`}>
        {!active ? <p className="text-sm text-muted">Select a note or create a new one.</p> : (
          <div className="mx-auto w-full max-w-3xl space-y-3">
            <div className="flex items-center gap-2">
              <button className="btn-ghost !p-2 md:hidden" onClick={() => setActive(null)} aria-label="Back to notes"><ArrowLeft size={16} /></button>
              <input className="min-w-0 flex-1 bg-transparent text-xl font-semibold focus:outline-none" value={active.title} aria-label="Note title"
                onChange={(e) => { setActive({ ...active, title: e.target.value }); persist({ title: e.target.value }); }} />
              <span className="text-xs text-muted" aria-live="polite">{saved}</span>
              <select className="input !w-32 !py-1.5" value={active.folder_id ?? ""} aria-label="Folder" onChange={(e) => { const v = e.target.value || null; setActive({ ...active, folder_id: v }); supabase.from("notes").update({ folder_id: v }).eq("id", active.id).then(load); }}>
                <option value="">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
              <button className={btn} onClick={() => setDel(true)} aria-label="Delete note"><Trash2 size={16} /></button>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl bg-surface p-1" role="toolbar" aria-label="Formatting">
              <button className={btn} onClick={() => cmd("formatBlock", "h1")} aria-label="Heading 1"><Heading1 size={16} /></button>
              <button className={btn} onClick={() => cmd("formatBlock", "h2")} aria-label="Heading 2"><Heading2 size={16} /></button>
              <button className={btn} onClick={() => cmd("bold")} aria-label="Bold"><Bold size={16} /></button>
              <button className={btn} onClick={() => cmd("italic")} aria-label="Italic"><Italic size={16} /></button>
              <button className={btn} onClick={() => cmd("insertUnorderedList")} aria-label="Bullet list"><List size={16} /></button>
              <button className={btn} onClick={() => cmd("insertOrderedList")} aria-label="Numbered list"><ListOrdered size={16} /></button>
              <button className={btn} onClick={() => cmd("insertHTML", '<ul data-check="1"><li><input type="checkbox">&nbsp;</li></ul>')} aria-label="Checklist"><ListChecks size={16} /></button>
            </div>
            <div ref={ed} className="editor" contentEditable suppressContentEditableWarning role="textbox" aria-multiline aria-label="Note body" onInput={onInput}
              onClick={(e) => { const t = e.target as HTMLInputElement; if (t.type === "checkbox") { t.checked ? t.setAttribute("checked", "") : t.removeAttribute("checked"); onInput(); } }} />
            {plan === "free" ? (
              <p className="rounded-xl bg-surface p-3 text-sm text-muted">AI summaries, rewrites and study questions are on Plus and Pro. <Link className="text-accent2 underline" to="/pricing">See plans</Link></p>
            ) : (
              <div className="flex flex-wrap items-center gap-2"><Sparkles size={15} className="text-accent" />
                {(Object.keys(AI) as (keyof typeof AI)[]).map((l) => <button key={l} className="btn-ghost border border-line !py-1.5" disabled={aiBusy} onClick={() => runAI(l)}>{l}</button>)}
                {aiBusy && <span className="text-xs text-muted">Thinking…</span>}<span className="w-full text-xs text-muted">Uses selected text, or the whole note.</span></div>
            )}
            {ai && (
              <div className="space-y-3 rounded-2xl bg-elevated p-4"><p className="text-sm font-medium">{ai.label}</p><p className="whitespace-pre-wrap text-sm">{ai.text}</p>
                <div className="flex gap-2"><button className="btn-primary" onClick={insertAI}>Insert into note</button><button className="btn-ghost" onClick={() => setAi(null)}>Dismiss</button></div></div>
            )}
          </div>
        )}
      </section>
      {del && <Confirm title="Delete this note?" body="This note will be permanently deleted." action="Delete note" onConfirm={removeNote} onCancel={() => setDel(false)} />}
    </div>
  );
}
