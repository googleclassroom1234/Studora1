import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FileText, Link2, Paperclip, SendHorizonal, StickyNote, X, Youtube } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { clip } from "../lib/ai";
import { extractText, htmlToText } from "../lib/extract";

type Convo = { id: string; title: string | null; updated_at: string };
type Att = { kind: "file" | "youtube" | "note"; name: string; text: string };
type NoteRow = { id: string; title: string; content: string };

export default function Dashboard() {
  const { session } = useAuth();
  const nav = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const [convos, setConvos] = useState<Convo[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number | null> | null>(null);
  const [input, setInput] = useState("");
  const [atts, setAtts] = useState<Att[]>([]);
  const [yt, setYt] = useState<string | null>(null);
  const [notes, setNotes] = useState<NoteRow[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const name = (session?.user.user_metadata?.full_name as string) || session?.user.email?.split("@")[0] || "there";

  useEffect(() => {
    supabase.from("conversations").select("id,title,updated_at").order("updated_at", { ascending: false }).limit(5).then(({ data }) => setConvos((data as Convo[]) ?? []));
    const tables = ["flashcard_decks", "practice_tests", "documents", "notes"];
    Promise.all(tables.map((t) => supabase.from(t).select("id", { count: "exact", head: true }).then(({ count, error }) => [t, error ? null : count ?? 0] as const)))
      .then((rows) => setCounts(Object.fromEntries(rows)));
  }, []);

  async function onFile(f?: File) {
    if (!f) return; setBusy("Reading file…"); setError("");
    try { setAtts((a) => [...a, { kind: "file", name: f.name, text: clip(await extractText(f)) }]); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't read that file."); }
    setBusy(""); if (file.current) file.current.value = "";
  }
  async function addYoutube() {
    if (!yt?.trim()) return; setBusy("Fetching video captions…"); setError("");
    try {
      const { data: { session: s } } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("youtube-transcript", { body: { url: yt.trim() }, headers: { Authorization: `Bearer ${s?.access_token}` } });
      if (error) { let m = "Couldn't read that video."; try { m = (await (error as any).context.json()).error ?? m; } catch { /* default */ } throw new Error(m); }
      setAtts((a) => [...a, { kind: "youtube", name: (data as any).title, text: clip((data as any).transcript) }]); setYt(null);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't read that video."); }
    setBusy("");
  }
  async function openNotes() {
    if (notes) return setNotes(null);
    const { data } = await supabase.from("notes").select("id,title,content").order("updated_at", { ascending: false }).limit(30);
    setNotes((data as NoteRow[]) ?? []);
  }
  async function start() {
    const text = input.trim();
    if ((!text && !atts.length) || busy || !session) return;
    setBusy("Starting…"); setError("");
    const context = atts.map((a) => `### ${a.kind === "youtube" ? "YouTube video" : a.kind === "note" ? "Note" : "File"}: ${a.name}\n${a.text}`).join("\n\n");
    const prompt = text || "Summarize this material and tell me what to study first.";
    const { data, error } = await supabase.from("conversations").insert({ user_id: session.user.id, title: (text || atts[0].name).slice(0, 60), context: clip(context) || null }).select("id").single();
    if (error || !data) { setError("Couldn't start the conversation. Make sure the database schema has been installed."); setBusy(""); return; }
    await supabase.from("messages").insert({ conversation_id: data.id, user_id: session.user.id, role: "user", content: prompt });
    nav(`/tutor/${data.id}`, { state: { autostart: true } });
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); start(); } };

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-5 md:p-8">
      <section className="pt-4 text-center">
        <h2 className="text-2xl font-semibold">Hi {name}, what are we studying today?</h2>
        <p className="mt-1 text-muted">Ask a question, or attach a PDF, note, or YouTube video to learn from.</p>
      </section>
      <section className="rounded-2xl border border-line bg-surface p-2 transition focus-within:border-accent">
        {atts.length > 0 && (
          <div className="flex flex-wrap gap-2 p-2">
            {atts.map((a, i) => (
              <span key={i} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-elevated py-1 pl-3 pr-1.5 text-xs">
                {a.kind === "youtube" ? <Youtube size={13} /> : a.kind === "note" ? <StickyNote size={13} /> : <FileText size={13} />}
                <span className="truncate">{a.name}</span>
                <button className="rounded-full p-0.5 hover:bg-line" aria-label={`Remove ${a.name}`} onClick={() => setAtts(atts.filter((_, j) => j !== i))}><X size={12} /></button>
              </span>
            ))}
          </div>
        )}
        <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} rows={3} aria-label="Ask Studora" placeholder="Ask Studora anything, or attach material to study…"
          className="w-full resize-none bg-transparent px-2 py-1.5 text-sm placeholder:text-muted focus:outline-none" />
        {yt !== null && (
          <div className="flex gap-2 p-2">
            <input className="input" autoFocus placeholder="Paste a YouTube link" value={yt} onChange={(e) => setYt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addYoutube()} aria-label="YouTube link" />
            <button className="btn-primary" onClick={addYoutube} disabled={!!busy}>Add</button>
            <button className="btn-ghost" onClick={() => setYt(null)}>Cancel</button>
          </div>
        )}
        {notes && (
          <div className="m-2 max-h-40 overflow-y-auto rounded-xl bg-bg2">
            {notes.length === 0 ? <p className="p-3 text-sm text-muted">You have no notes yet.</p> : notes.map((n) => (
              <button key={n.id} className="block w-full truncate px-3 py-2 text-left text-sm hover:bg-elevated" onClick={() => { setAtts([...atts, { kind: "note", name: n.title, text: clip(htmlToText(n.content)) }]); setNotes(null); }}>{n.title}</button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-1 px-1 pt-1">
          <input ref={file} type="file" accept=".pdf,.txt,.md,.docx" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button className="btn-ghost !px-2.5 !py-2" onClick={() => file.current?.click()} aria-label="Attach a PDF, TXT or DOCX file" title="Attach a file"><Paperclip size={17} /></button>
          <button className="btn-ghost !px-2.5 !py-2" onClick={() => setYt(yt === null ? "" : null)} aria-label="Add a YouTube video" title="YouTube video"><Youtube size={17} /></button>
          <button className="btn-ghost !px-2.5 !py-2" onClick={openNotes} aria-label="Add one of your notes" title="Add a note"><StickyNote size={17} /></button>
          <span className="ml-2 text-xs text-muted">{busy}</span>
          <button className="btn-primary ml-auto !px-3 !py-2" onClick={start} disabled={!!busy || (!input.trim() && !atts.length)} aria-label="Send"><SendHorizonal size={16} /></button>
        </div>
      </section>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}

      <section>
        <h3 className="mb-3 font-semibold">Continue learning</h3>
        {convos === null ? <div className="h-20 animate-pulse rounded-2xl bg-surface" /> : convos.length === 0 ? (
          <p className="rounded-2xl bg-surface p-6 text-center text-sm text-muted">No conversations yet. Ask your first question above.</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {convos.map((c) => (
              <li key={c.id}><Link to={`/tutor/${c.id}`} className="flex items-center justify-between px-4 py-3 text-sm hover:bg-elevated">
                <span className="flex min-w-0 items-center gap-2"><Link2 size={14} className="shrink-0 text-muted" /><span className="truncate">{c.title || "Untitled"}</span></span>
                <span className="ml-3 shrink-0 text-xs text-muted">{new Date(c.updated_at).toLocaleDateString()}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="mb-3 font-semibold">Your study material</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {([["Flashcard decks", "flashcard_decks", "/flashcards"], ["Practice tests", "practice_tests", "/tests"], ["Documents", "documents", "/reader"], ["Notes", "notes", "/notes"]] as const).map(([l, k, to]) => (
            <Link key={k} to={to} className="rounded-2xl bg-surface p-4 transition hover:bg-elevated">
              <p className="text-sm text-muted">{l}</p>
              {counts === null ? <div className="mt-2 h-7 w-10 animate-pulse rounded bg-elevated" /> : <p className="mt-1 text-2xl font-semibold">{counts[k] ?? "–"}</p>}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
