import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Pencil, Play, Plus, Sparkles, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { usePlan } from "../lib/usePlan";
import Confirm from "../components/Confirm";
import Study from "../components/Study";

export type Card = { id: string; front: string; back: string; status: "new" | "known" | "difficult" };

export default function Deck() {
  const { deckId } = useParams();
  const nav = useNavigate();
  const { session } = useAuth();
  const { plan } = usePlan();
  const [title, setTitle] = useState("");
  const [cards, setCards] = useState<Card[] | null>(null);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [editing, setEditing] = useState<Card | null>(null);
  const [toDelete, setToDelete] = useState<Card | null>(null);
  const [studying, setStudying] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiText, setAiText] = useState("");
  const [aiCount, setAiCount] = useState(10);
  const [aiBusy, setAiBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  async function load() {
    const [d, c] = await Promise.all([
      supabase.from("flashcard_decks").select("title").eq("id", deckId!).maybeSingle(),
      supabase.from("flashcards").select("id,front,back,status").eq("deck_id", deckId!).order("created_at"),
    ]);
    if (!d.data) return nav("/flashcards", { replace: true });
    setTitle(d.data.title); setCards((c.data as Card[]) ?? []);
  }
  useEffect(() => { load(); }, [deckId]);

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    const f = front.trim(), b = back.trim();
    const { error } = editing
      ? await supabase.from("flashcards").update({ front: f, back: b }).eq("id", editing.id)
      : await supabase.from("flashcards").insert({ deck_id: deckId, user_id: session!.user.id, front: f, back: b, status: "new" });
    if (error) return setMsg({ kind: "error", text: "Couldn't save the card. Try again." });
    setFront(""); setBack(""); setEditing(null); load();
  }
  async function remove() {
    if (!toDelete) return;
    await supabase.from("flashcards").delete().eq("id", toDelete.id); setToDelete(null); load();
  }
  async function rename() {
    const t = prompt("Rename deck", title)?.trim();
    if (t) { await supabase.from("flashcard_decks").update({ title: t }).eq("id", deckId!); setTitle(t); }
  }

  async function generate() {
    setAiBusy(true); setMsg(null);
    try {
      const { data: { session: s } } = await supabase.auth.getSession();
      if (!s) throw new Error("Please sign in first.");
      const prompt = `Create ${aiCount} study flashcards from the topic or notes below. Respond with ONLY a JSON array of objects, each with a "front" string (question or term) and a "back" string (concise answer). No markdown, no commentary.\n\n${aiText}`;
      const { data, error } = await supabase.functions.invoke("studora-chat", {
        body: { messages: [{ role: "user", content: prompt }] },
        headers: { Authorization: `Bearer ${s.access_token}` },
      });
      if (error) throw error;
      const raw = String((data as { answer?: string }).answer ?? "").replace(/```json|```/g, "").trim();
      const start = raw.indexOf("["), end = raw.lastIndexOf("]");
      const parsed = JSON.parse(raw.slice(start, end + 1)) as { front: string; back: string }[];
      const rows = parsed.filter((c) => c.front && c.back).map((c) => ({ deck_id: deckId, user_id: s.user.id, front: String(c.front), back: String(c.back), status: "new" }));
      if (!rows.length) throw new Error("No cards came back.");
      const ins = await supabase.from("flashcards").insert(rows);
      if (ins.error) throw ins.error;
      setMsg({ kind: "ok", text: `Added ${rows.length} cards.` }); setAiText(""); setAiOpen(false); load();
    } catch {
      setMsg({ kind: "error", text: "Couldn't generate cards. Try a more specific topic or paste your notes, then try again." });
    }
    setAiBusy(false);
  }

  if (studying && cards) return <Study cards={cards} onClose={() => { setStudying(false); load(); }} />;
  const known = cards?.filter((c) => c.status === "known").length ?? 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-5 md:p-8">
      <Link to="/flashcards" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={14} />All decks</Link>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">{title || "…"}</h2>
        <button className="btn-ghost !p-2" onClick={rename} aria-label="Rename deck"><Pencil size={16} /></button>
        <button className="btn-ghost" onClick={() => setAiOpen(!aiOpen)}><Sparkles size={16} />Generate with AI</button>
        <button className="btn-primary" disabled={!cards?.length} onClick={() => setStudying(true)}><Play size={16} />Study</button>
      </div>
      {cards && cards.length > 0 && <p className="text-sm text-muted">{cards.length} cards · {known} known</p>}
      {msg && <p role={msg.kind === "error" ? "alert" : "status"} className={`rounded-xl p-3 text-sm ${msg.kind === "error" ? "bg-red-500/10 text-red-300" : "bg-accent/10 text-accent2"}`}>{msg.text}</p>}

      {aiOpen && (plan === "free" ? (
        <div className="rounded-2xl bg-surface p-4 text-sm">
          <p className="font-medium">AI-generated flashcards are on Plus and Pro.</p>
          <p className="mt-1 text-muted">You can still add cards by hand on the Free plan.</p>
          <Link to="/pricing" className="btn-primary mt-3">See plans</Link>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl bg-surface p-4">
          <textarea className="input min-h-[100px]" placeholder="Enter a topic, or paste notes to turn into cards" value={aiText} onChange={(e) => setAiText(e.target.value)} aria-label="Topic or notes" />
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-muted">Cards
              <select className="input !w-20 !py-1.5" value={aiCount} onChange={(e) => setAiCount(+e.target.value)}>{[5, 10, 15, 20].map((n) => <option key={n}>{n}</option>)}</select></label>
            <button className="btn-primary" disabled={aiBusy || aiText.trim().length < 3} onClick={generate}>{aiBusy ? "Generating…" : "Generate cards"}</button>
          </div>
        </div>
      ))}

      <form onSubmit={save} className="space-y-3 rounded-2xl bg-surface p-4">
        <p className="text-sm font-medium">{editing ? "Edit card" : "Add a card"}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <textarea className="input min-h-[80px]" placeholder="Front" value={front} onChange={(e) => setFront(e.target.value)} required aria-label="Front of card" />
          <textarea className="input min-h-[80px]" placeholder="Back" value={back} onChange={(e) => setBack(e.target.value)} required aria-label="Back of card" />
        </div>
        <div className="flex justify-end gap-2">
          {editing && <button type="button" className="btn-ghost" onClick={() => { setEditing(null); setFront(""); setBack(""); }}>Cancel</button>}
          <button className="btn-primary"><Plus size={16} />{editing ? "Save changes" : "Add card"}</button>
        </div>
      </form>

      {cards === null ? <div className="h-24 animate-pulse rounded-2xl bg-surface" /> : cards.length === 0 ? (
        <p className="rounded-2xl bg-surface p-8 text-center text-sm text-muted">This deck is empty. Add your first card above.</p>
      ) : (
        <ul className="space-y-2">
          {cards.map((c) => (
            <li key={c.id} className="flex items-start gap-3 rounded-2xl bg-surface p-4">
              <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2 sm:gap-4">
                <p className="whitespace-pre-wrap text-sm font-medium">{c.front}</p>
                <p className="whitespace-pre-wrap text-sm text-muted">{c.back}</p>
              </div>
              {c.status !== "new" && <span className={`rounded-full px-2 py-0.5 text-xs ${c.status === "known" ? "bg-accent/15 text-accent2" : "bg-amber-500/15 text-amber-300"}`}>{c.status === "known" ? "Known" : "Difficult"}</span>}
              <button className="btn-ghost !p-1.5" aria-label="Edit card" onClick={() => { setEditing(c); setFront(c.front); setBack(c.back); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Pencil size={15} /></button>
              <button className="btn-ghost !p-1.5" aria-label="Delete card" onClick={() => setToDelete(c)}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {toDelete && <Confirm title="Delete this card?" body="This card will be permanently deleted." action="Delete card" onConfirm={remove} onCancel={() => setToDelete(null)} />}
    </div>
  );
}
