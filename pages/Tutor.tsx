import { KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Check, Copy, Pencil, RefreshCw, SendHorizonal, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { askAI } from "../lib/ai";

type Msg = { id?: string; role: "user" | "assistant"; content: string; created_at?: string };

export default function Tutor() {
  const { id } = useParams();
  const nav = useNavigate();
  const { session } = useAuth();
  const location = useLocation();
  const ctx = useRef("");
  const started = useRef("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [title, setTitle] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setError(""); setInput("");
    if (!id) { setMsgs([]); setTitle(""); return; }
    setLoading(true);
    Promise.all([
      supabase.from("messages").select("id,role,content,created_at").eq("conversation_id", id).order("created_at"),
      supabase.from("conversations").select("title,context").eq("id", id).maybeSingle(),
    ]).then(([m, c]) => { const hist = (m.data as Msg[]) ?? [];
      setMsgs(hist); setTitle(c.data?.title ?? ""); ctx.current = (c.data as any)?.context ?? ""; setLoading(false);
      if ((location.state as any)?.autostart && started.current !== id && hist.length && hist[hist.length - 1].role === "user") { started.current = id; ask(hist, id); }
    });
  }, [id]);
  useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), [msgs, busy]);

  const ask = useCallback(async (history: Msg[], convoId?: string) => {
    setBusy(true); setError("");
    try {
      const { data: { session: s } } = await supabase.auth.getSession();
      if (!s) throw new Error("Please sign in first.");
      const answer = await askAI(history.map(({ role, content }) => ({ role, content })), ctx.current);
      const { data: saved } = await supabase.from("messages")
        .insert({ conversation_id: convoId, user_id: s.user.id, role: "assistant", content: answer })
        .select("id,role,content,created_at").single();
      setMsgs((m) => [...m, (saved as Msg) ?? { role: "assistant", content: answer }]);
      await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convoId!);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    }
    setBusy(false);
  }, []);

  async function send() {
    const text = input.trim();
    if (!text || busy || !session) return;
    setInput("");
    let convoId = id;
    if (!convoId) {
      const { data, error } = await supabase.from("conversations")
        .insert({ user_id: session.user.id, title: text.slice(0, 60) }).select("id").single();
      if (error || !data) { setError("Couldn't start the conversation. Check that your database tables exist."); setInput(text); return; }
      convoId = data.id as string; setTitle(text.slice(0, 60));
    }
    const { data: saved } = await supabase.from("messages")
      .insert({ conversation_id: convoId, user_id: session.user.id, role: "user", content: text })
      .select("id,role,content,created_at").single();
    const history = [...msgs, (saved as Msg) ?? { role: "user" as const, content: text }];
    setMsgs(history);
    if (!id) window.history.replaceState(null, "", `/tutor/${convoId}`);
    await ask(history, convoId);
    if (!id) nav(`/tutor/${convoId}`, { replace: true });
  }

  async function regenerate() {
    if (busy || !id) return;
    const last = msgs[msgs.length - 1];
    if (last?.role !== "assistant") return;
    if (last.id) await supabase.from("messages").delete().eq("id", last.id);
    const history = msgs.slice(0, -1);
    setMsgs(history);
    await ask(history, id);
  }

  async function rename() {
    const t = prompt("Rename conversation", title)?.trim();
    if (t && id) { await supabase.from("conversations").update({ title: t }).eq("id", id); setTitle(t); }
  }
  async function remove() {
    if (id && confirm("Delete this conversation? This can't be undone.")) {
      await supabase.from("conversations").delete().eq("id", id); nav("/tutor");
    }
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  }

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col">
      {id && (
        <div className="flex items-center gap-2 px-4 pt-3">
          <p className="min-w-0 flex-1 truncate text-sm text-muted">{title || "Untitled"}</p>
          <button className="btn-ghost !p-2" onClick={rename} aria-label="Rename conversation"><Pencil size={16} /></button>
          <button className="btn-ghost !p-2" onClick={remove} aria-label="Delete conversation"><Trash2 size={16} /></button>
        </div>
      )}
      <div className="flex-1 space-y-5 overflow-y-auto p-4" aria-live="polite">
        {loading && <div className="h-16 animate-pulse rounded-2xl bg-surface" />}
        {!loading && msgs.length === 0 && (
          <div className="grid h-full place-items-center text-center">
            <div><h2 className="text-xl font-semibold">What do you want to understand?</h2>
              <p className="mt-1 text-sm text-muted">Ask about any subject, a tricky problem, or an exam topic.</p></div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={m.id ?? i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={m.role === "user" ? "max-w-[85%] rounded-2xl bg-accent/15 px-4 py-2.5" : "w-full"}>
              {m.role === "user" ? <p className="whitespace-pre-wrap text-sm">{m.content}</p> : (
                <div className="prose-s text-sm">
                  <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{m.content}</ReactMarkdown>
                </div>
              )}
              <div className="mt-1 flex items-center gap-1 text-xs text-muted">
                {m.created_at && <span>{new Date(m.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>}
                {m.role === "assistant" && <>
                  <button className="btn-ghost !p-1.5" aria-label="Copy response" onClick={() => { navigator.clipboard.writeText(m.content); setCopied(i); setTimeout(() => setCopied(null), 1500); }}>
                    {copied === i ? <Check size={14} /> : <Copy size={14} />}</button>
                  {i === msgs.length - 1 && <button className="btn-ghost !p-1.5" aria-label="Regenerate response" disabled={busy} onClick={regenerate}><RefreshCw size={14} /></button>}
                </>}
              </div>
            </div>
          </div>
        ))}
        {busy && <div className="flex gap-1 py-2" aria-label="Studora is typing">{[0, 1, 2].map((n) => <span key={n} className="h-2 w-2 animate-bounce rounded-full bg-accent" style={{ animationDelay: `${n * 120}ms` }} />)}</div>}
        {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        <div ref={bottom} />
      </div>
      <div className="p-4">
        <div className="rounded-2xl border border-line bg-surface p-2 transition focus-within:border-accent">
          <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} rows={2} placeholder="Ask Studora anything…" aria-label="Message"
            className="w-full resize-none bg-transparent px-2 py-1.5 text-sm placeholder:text-muted focus:outline-none" />
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-muted">Enter to send, Shift + Enter for a new line</span>
            <button className="btn-primary !px-3 !py-2" onClick={send} disabled={busy || !input.trim()} aria-label="Send"><SendHorizonal size={16} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
