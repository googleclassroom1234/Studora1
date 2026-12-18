import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Flag, Shuffle, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import type { Card } from "../pages/Deck";

type Filter = "all" | "unknown" | "difficult";
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export default function Study({ cards: initial, onClose }: { cards: Card[]; onClose: () => void }) {
  const [cards, setCards] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [order, setOrder] = useState<string[]>(() => initial.map((c) => c.id));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const queue = useMemo(() => {
    const byId = new Map(cards.map((c) => [c.id, c]));
    return order.map((id) => byId.get(id)!).filter((c) => c && (filter === "all" || (filter === "unknown" ? c.status !== "known" : c.status === "difficult")));
  }, [cards, order, filter]);
  const card = queue[Math.min(i, queue.length - 1)];
  const known = cards.filter((c) => c.status === "known").length;

  const go = useCallback((d: number) => { setFlipped(false); setI((x) => Math.max(0, Math.min(queue.length - 1, x + d))); }, [queue.length]);
  async function mark(status: "known" | "difficult") {
    if (!card) return;
    setCards((cs) => cs.map((c) => (c.id === card.id ? { ...c, status } : c)));
    await supabase.from("flashcards").update({ status }).eq("id", card.id);
    if (filter === "all") go(1);
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === " ") { e.preventDefault(); setFlipped((f) => !f); }
      else if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [go, onClose]);

  const face = "absolute inset-0 grid place-items-center overflow-y-auto rounded-3xl p-8 text-center text-lg [backface-visibility:hidden]";
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg">
      <div className="flex items-center gap-3 p-4">
        <button className="btn-ghost !p-2" onClick={onClose} aria-label="Exit study mode"><X size={18} /></button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${cards.length ? (known / cards.length) * 100 : 0}%` }} /></div>
        <span className="text-sm text-muted">{known}/{cards.length} known</span>
      </div>
      <div className="flex justify-center gap-2 px-4">
        {(["all", "unknown", "difficult"] as Filter[]).map((f) => (
          <button key={f} onClick={() => { setFilter(f); setI(0); setFlipped(false); }} className={`rounded-full px-3 py-1 text-sm transition ${filter === f ? "bg-accent text-bg" : "bg-surface text-muted hover:text-ink"}`}>
            {{ all: "All cards", unknown: "Not known yet", difficult: "Difficult" }[f]}</button>
        ))}
        <button className="btn-ghost !px-3 !py-1" onClick={() => { setOrder(shuffle(order)); setI(0); setFlipped(false); }}><Shuffle size={14} />Shuffle</button>
      </div>
      <div className="grid flex-1 place-items-center p-4">
        {!card ? <p className="text-muted">No cards match this filter.</p> : (
          <div className="w-full max-w-xl">
            <button onClick={() => setFlipped(!flipped)} aria-label={flipped ? "Show front" : "Show back"} className="relative block h-72 w-full [perspective:1200px] sm:h-80">
              <div className="absolute inset-0 transition-transform duration-500 [transform-style:preserve-3d]" style={{ transform: flipped ? "rotateY(180deg)" : "none" }}>
                <div className={`${face} bg-surface`}><p className="whitespace-pre-wrap">{card.front}</p></div>
                <div className={`${face} bg-elevated text-accent2`} style={{ transform: "rotateY(180deg)" }}><p className="whitespace-pre-wrap">{card.back}</p></div>
              </div>
            </button>
            <p className="mt-3 text-center text-sm text-muted">{Math.min(i, queue.length - 1) + 1} of {queue.length} · Space to flip</p>
          </div>
        )}
      </div>
      <div className="flex items-center justify-center gap-2 p-5">
        <button className="btn-ghost !p-3" onClick={() => go(-1)} disabled={i === 0} aria-label="Previous card"><ChevronLeft size={20} /></button>
        <button className="btn bg-amber-500/15 text-amber-300 hover:bg-amber-500/25" onClick={() => mark("difficult")} disabled={!card}><Flag size={16} />Difficult</button>
        <button className="btn-primary" onClick={() => mark("known")} disabled={!card}><Check size={16} />I know this</button>
        <button className="btn-ghost !p-3" onClick={() => go(1)} disabled={i >= queue.length - 1} aria-label="Next card"><ChevronRight size={20} /></button>
      </div>
    </div>
  );
}
