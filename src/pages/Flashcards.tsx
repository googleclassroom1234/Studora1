import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Layers, Plus, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import Confirm from "../components/Confirm";

type Deck = { id: string; title: string; description: string | null };
type Stat = { total: number; known: number };

export default function Flashcards() {
  const { session } = useAuth();
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [stats, setStats] = useState<Record<string, Stat>>({});
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<Deck | null>(null);

  async function load() {
    const [d, c] = await Promise.all([
      supabase.from("flashcard_decks").select("id,title,description").order("updated_at", { ascending: false }),
      supabase.from("flashcards").select("deck_id,status"),
    ]);
    if (d.error) { setError("Couldn't load decks. Check that the flashcard tables exist in your database."); setDecks([]); return; }
    const s: Record<string, Stat> = {};
    (c.data ?? []).forEach((r: { deck_id: string; status: string }) => {
      s[r.deck_id] ??= { total: 0, known: 0 }; s[r.deck_id].total++; if (r.status === "known") s[r.deck_id].known++;
    });
    setStats(s); setDecks((d.data as Deck[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  async function create(e: FormEvent) {
    e.preventDefault(); setError("");
    const { error } = await supabase.from("flashcard_decks").insert({ user_id: session!.user.id, title: title.trim(), description: desc.trim() || null });
    if (error) return setError("Couldn't create the deck. Try again.");
    setTitle(""); setDesc(""); setCreating(false); load();
  }
  async function remove() {
    if (!toDelete) return;
    const { error } = await supabase.from("flashcard_decks").delete().eq("id", toDelete.id);
    setToDelete(null); error ? setError("Couldn't delete the deck.") : load();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-5 md:p-8">
      <div className="flex items-center justify-between">
        <div><h2 className="text-xl font-semibold">Flashcard decks</h2><p className="text-sm text-muted">Build decks by hand or generate them with AI.</p></div>
        <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} />New deck</button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
      {creating && (
        <form onSubmit={create} className="space-y-3 rounded-2xl bg-surface p-4">
          <input className="input" placeholder="Deck title, e.g. Biology: Cell structure" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus aria-label="Deck title" />
          <input className="input" placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} aria-label="Description" />
          <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setCreating(false)}>Cancel</button><button className="btn-primary">Create deck</button></div>
        </form>
      )}
      {decks === null ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-surface" />)}</div>
      ) : decks.length === 0 && !creating ? (
        <div className="rounded-2xl bg-surface p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-elevated text-accent"><Layers size={20} /></div>
          <h3 className="mt-4 font-semibold">No decks yet</h3>
          <p className="mt-1 text-sm text-muted">Create your first deck, then add cards or let AI write them.</p>
          <button className="btn-primary mt-4" onClick={() => setCreating(true)}>Create a deck</button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((d) => {
            const s = stats[d.id] ?? { total: 0, known: 0 };
            const pct = s.total ? Math.round((s.known / s.total) * 100) : 0;
            return (
              <div key={d.id} className="group relative rounded-2xl bg-surface transition hover:bg-elevated">
                <Link to={`/flashcards/${d.id}`} className="block p-4">
                  <h3 className="truncate pr-8 font-medium">{d.title}</h3>
                  <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm text-muted">{d.description || "No description"}</p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} /></div>
                  <p className="mt-2 text-xs text-muted">{s.total} {s.total === 1 ? "card" : "cards"} · {pct}% known</p>
                </Link>
                <button className="btn-ghost absolute right-2 top-2 !p-1.5" aria-label={`Delete ${d.title}`} onClick={() => setToDelete(d)}><Trash2 size={15} /></button>
              </div>
            );
          })}
        </div>
      )}
      {toDelete && <Confirm title="Delete this deck?" body={`"${toDelete.title}" and all its cards will be permanently deleted.`} action="Delete deck" onConfirm={remove} onCancel={() => setToDelete(null)} />}
    </div>
  );
}
