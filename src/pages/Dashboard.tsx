import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck, FileText, Layers, Sparkles, StickyNote } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";

const actions = [
  { to: "/tutor", label: "Ask Studora", icon: Sparkles },
  { to: "/flashcards", label: "Create flashcards", icon: Layers },
  { to: "/notes", label: "Make notes", icon: StickyNote },
  { to: "/tests", label: "Generate a practice test", icon: ClipboardCheck },
  { to: "/reader", label: "Upload a document", icon: FileText },
];
type Convo = { id: string; title: string | null; updated_at: string };

export default function Dashboard() {
  const { session } = useAuth();
  const [convos, setConvos] = useState<Convo[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number | null> | null>(null);
  const name = (session?.user.user_metadata?.full_name as string) || session?.user.email?.split("@")[0] || "there";

  useEffect(() => {
    supabase.from("conversations").select("id,title,updated_at").order("updated_at", { ascending: false }).limit(5)
      .then(({ data }) => setConvos((data as Convo[]) ?? []));
    const tables = ["flashcard_decks", "practice_tests", "documents", "notes"];
    Promise.all(tables.map((t) => supabase.from(t).select("id", { count: "exact", head: true }).then(({ count, error }) => [t, error ? null : count ?? 0] as const)))
      .then((rows) => setCounts(Object.fromEntries(rows)));
  }, []);

  const stat = (label: string, key: string) => (
    <div className="rounded-2xl bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      {counts === null ? <div className="mt-2 h-7 w-10 animate-pulse rounded bg-elevated" /> : <p className="mt-1 text-2xl font-semibold">{counts[key] ?? "–"}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-5 md:p-8">
      <section>
        <h2 className="text-2xl font-semibold">Hi {name}, what are we studying today?</h2>
        <p className="mt-1 text-muted">Ask a question, build study material, or pick up where you left off.</p>
      </section>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {actions.map((a) => (
          <Link key={a.to} to={a.to} className="group rounded-2xl bg-surface p-4 transition hover:bg-elevated">
            <a.icon size={20} className="text-accent transition group-hover:scale-110" />
            <p className="mt-3 text-sm font-medium">{a.label}</p>
          </Link>
        ))}
      </section>
      <section>
        <h3 className="mb-3 font-semibold">Continue learning</h3>
        {convos === null ? <div className="h-20 animate-pulse rounded-2xl bg-surface" /> :
          convos.length === 0 ? (
            <div className="rounded-2xl bg-surface p-6 text-center text-sm text-muted">No conversations yet. <Link className="text-accent2 underline" to="/tutor">Ask Studora your first question.</Link></div>
          ) : (
            <ul className="divide-y divide-line rounded-2xl bg-surface">
              {convos.map((c) => (
                <li key={c.id}><Link to={`/tutor/${c.id}`} className="flex items-center justify-between px-4 py-3 text-sm hover:bg-elevated">
                  <span className="truncate">{c.title || "Untitled"}</span>
                  <span className="ml-3 shrink-0 text-xs text-muted">{new Date(c.updated_at).toLocaleDateString()}</span>
                </Link></li>
              ))}
            </ul>
          )}
      </section>
      <section>
        <h3 className="mb-3 font-semibold">Your study material</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {stat("Flashcard decks", "flashcard_decks")}{stat("Practice tests", "practice_tests")}{stat("Documents", "documents")}{stat("Notes", "notes")}
        </div>
        {counts && Object.values(counts).some((v) => v === null) && <p className="mt-2 text-xs text-muted">A dash means that table isn't in your database yet.</p>}
      </section>
    </div>
  );
}
