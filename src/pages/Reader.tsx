import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { ArrowLeft, FileText, Highlighter, Layers, ClipboardCheck, Trash2, Upload } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { usePlan } from "../lib/usePlan";
import { LIMITS, monthStart } from "../lib/plans";
import { askAI, askJSON, clip } from "../lib/ai";
import { extractText } from "../lib/extract";
import { generateTest } from "../lib/tests";
import Confirm from "../components/Confirm";

type Doc = { id: string; title: string; size_bytes: number | null; created_at: string; content_text?: string; highlights?: string[]; storage_path?: string | null };

export function ReaderList() {
  const { session } = useAuth(); const { plan } = usePlan(); const nav = useNavigate(); const input = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null); const [busy, setBusy] = useState(""); const [error, setError] = useState("");
  useEffect(() => { supabase.from("documents").select("id,title,size_bytes,created_at").order("created_at", { ascending: false })
    .then(({ data, error }) => { if (error) setError("Couldn't load documents. Make sure the database schema has been installed."); setDocs((data as Doc[]) ?? []); }); }, []);
  const used = (docs ?? []).filter((d) => d.created_at >= monthStart()).length; const limit = LIMITS.docs[plan];

  async function upload(f?: File) {
    if (!f || !session) return;
    if (used >= limit) return setError(`You've used ${used} of ${limit} uploads this month.`);
    if (f.size > 20 * 1024 * 1024) return setError("Files can be up to 20 MB.");
    setBusy("Reading document…"); setError("");
    try {
      const text = await extractText(f);
      const path = `${session.user.id}/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]/g, "_")}`;
      const up = await supabase.storage.from("documents").upload(path, f); if (up.error) throw new Error("Couldn't store the file. Check that the documents bucket exists.");
      const { data, error } = await supabase.from("documents").insert({ user_id: session.user.id, title: f.name.replace(/\.[^.]+$/, ""), storage_path: path, content_text: text, size_bytes: f.size }).select("id").single();
      if (error || !data) throw new Error("Couldn't save the document."); nav(`/reader/${data.id}`);
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed."); }
    setBusy(""); if (input.current) input.current.value = "";
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-5 md:p-8">
      <div className="flex items-center justify-between"><div><h2 className="text-xl font-semibold">Document reader</h2><p className="text-sm text-muted">{used} of {limit} uploads used this month</p></div>
        <input ref={input} hidden type="file" accept=".pdf,.txt,.docx" onChange={(e) => upload(e.target.files?.[0])} />
        <button className="btn-primary" disabled={!!busy} onClick={() => input.current?.click()}><Upload size={16} />{busy || "Upload document"}</button></div>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error} {used >= limit && <Link className="underline" to="/pricing">See plans</Link>}</p>}
      {docs === null ? <div className="h-20 animate-pulse rounded-2xl bg-surface" /> : docs.length === 0 ? (
        <div className="rounded-2xl bg-surface p-10 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-elevated text-accent"><FileText size={20} /></div>
          <h3 className="mt-3 font-semibold">No documents yet</h3><p className="mt-1 text-sm text-muted">Upload a PDF, TXT or DOCX to summarize it, ask questions, and make study material.</p></div>
      ) : <ul className="divide-y divide-line rounded-2xl bg-surface">{docs.map((d) => (
        <li key={d.id}><Link to={`/reader/${d.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-elevated"><span className="truncate text-sm font-medium">{d.title}</span><span className="ml-3 shrink-0 text-xs text-muted">{new Date(d.created_at).toLocaleDateString()}</span></Link></li>))}</ul>}
    </div>
  );
}

export default function Reader() {
  const { id } = useParams(); const nav = useNavigate(); const { session } = useAuth();
  const [doc, setDoc] = useState<Doc | null>(null); const [out, setOut] = useState<{ title: string; text: string } | null>(null);
  const [sel, setSel] = useState(""); const [q, setQ] = useState(""); const [busy, setBusy] = useState(""); const [error, setError] = useState(""); const [del, setDel] = useState(false);
  useEffect(() => { supabase.from("documents").select("id,title,size_bytes,created_at,content_text,highlights,storage_path").eq("id", id!).maybeSingle().then(({ data }) => data ? setDoc(data as Doc) : nav("/reader", { replace: true })); }, [id]);
  const ctx = clip(doc?.content_text ?? "");

  async function run(label: string, prompt: string) {
    setBusy(label); setError("");
    try { setOut({ title: label, text: await askAI([{ role: "user", content: prompt }], ctx) }); } catch (e) { setError(e instanceof Error ? e.message : "AI request failed."); }
    setBusy("");
  }
  async function highlight() {
    if (!doc || !sel.trim()) return; const h = [...(doc.highlights ?? []), sel.trim()];
    setDoc({ ...doc, highlights: h }); setSel(""); await supabase.from("documents").update({ highlights: h }).eq("id", doc.id);
  }
  async function flashcards() {
    setBusy("Making flashcards…"); setError("");
    try {
      const cards = await askJSON<{ front: string; back: string }[]>('Create 12 flashcards covering the key ideas of this document. Respond ONLY with a JSON array of {"front":"...","back":"..."}.', "[", ctx);
      const { data: d, error } = await supabase.from("flashcard_decks").insert({ user_id: session!.user.id, title: doc!.title }).select("id").single();
      if (error || !d) throw new Error();
      await supabase.from("flashcards").insert(cards.filter((c) => c.front && c.back).map((c) => ({ deck_id: d.id, user_id: session!.user.id, front: c.front, back: c.back, status: "new" })));
      nav(`/flashcards/${d.id}`);
    } catch { setError("Couldn't make flashcards. Try again."); setBusy(""); }
  }
  async function quiz() {
    setBusy("Writing a quiz…"); setError("");
    try { await generateTest({ userId: session!.user.id, subject: "Document", topic: doc!.title, difficulty: "medium", count: 8, context: ctx }); nav("/tests"); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't make a quiz."); setBusy(""); }
  }
  async function remove() {
    if (doc?.storage_path) await supabase.storage.from("documents").remove([doc.storage_path]);
    await supabase.from("documents").delete().eq("id", id!); nav("/reader");
  }
  const parts = useMemo(() => {
    const hs = (doc?.highlights ?? []).filter(Boolean); const text = doc?.content_text ?? "";
    if (!hs.length) return [text];
    return text.split(new RegExp(`(${hs.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g"));
  }, [doc]);
  if (!doc) return <div className="p-8"><div className="h-40 animate-pulse rounded-2xl bg-surface" /></div>;
  const b = "btn-ghost border border-line !py-1.5";
  return (
    <div className="mx-auto grid max-w-6xl gap-5 p-4 md:p-6 lg:grid-cols-[1fr_380px]">
      <div className="min-w-0 space-y-3">
        <div className="flex items-center gap-2"><Link to="/reader" className="btn-ghost !p-2" aria-label="Back to documents"><ArrowLeft size={16} /></Link><h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{doc.title}</h2>
          <button className="btn-ghost !p-2" onClick={() => setDel(true)} aria-label="Delete document"><Trash2 size={16} /></button></div>
        <div onMouseUp={() => setSel(window.getSelection()?.toString() ?? "")} className="max-h-[70vh] overflow-y-auto whitespace-pre-wrap rounded-2xl bg-surface p-5 text-sm leading-relaxed">
          {parts.map((p, i) => (doc.highlights ?? []).includes(p) ? <mark key={i} className="rounded bg-accent/30 px-0.5 text-ink">{p}</mark> : <span key={i}>{p}</span>)}</div>
        <p className="text-xs text-muted">Select text to highlight it or ask for an explanation.</p>
      </div>
      <aside className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <button className={b} disabled={!!busy} onClick={() => run("Summary", "Summarize this document with the main ideas as bullet points.")}>Summarize</button>
          <button className={b} disabled={!!busy || !sel} onClick={() => run("Explanation", `Explain this passage from the document in simple terms:\n\n${sel}`)}>Explain selection</button>
          <button className={b} disabled={!sel} onClick={highlight}><Highlighter size={14} />Highlight</button>
          <button className={b} disabled={!!busy} onClick={flashcards}><Layers size={14} />Flashcards</button>
          <button className={b} disabled={!!busy} onClick={quiz}><ClipboardCheck size={14} />Quiz</button></div>
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) { run("Answer", q.trim()); setQ(""); } }} className="flex gap-2">
          <input className="input" placeholder="Ask a question about this document" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Question" /><button className="btn-primary" disabled={!!busy}>Ask</button></form>
        {busy && <p className="text-sm text-muted">{busy}</p>}
        {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        {out && <div className="rounded-2xl bg-elevated p-4"><p className="mb-1 text-sm font-medium">{out.title}</p><div className="prose-s text-sm"><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{out.text}</ReactMarkdown></div></div>}
      </aside>
      {del && <Confirm title="Delete this document?" body="The file and its highlights will be permanently deleted." action="Delete document" onConfirm={remove} onCancel={() => setDel(false)} />}
    </div>
  );
}
