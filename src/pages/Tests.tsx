import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ClipboardCheck, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { usePlan } from "../lib/usePlan";
import { LIMITS, monthStart } from "../lib/plans";
import { askJSON } from "../lib/ai";
import { generateTest } from "../lib/tests";

type Test = { id: string; subject: string; topic: string; difficulty: string; score: number | null; total: number; status: string; created_at: string };
type Q = { id: string; type: string; question: string; options: string[]; correct_answer: string; explanation: string | null; user_answer: string | null; is_correct: boolean | null };

export default function Tests() {
  const { session } = useAuth();
  const { plan } = usePlan();
  const [tests, setTests] = useState<Test[] | null>(null);
  const [subject, setSubject] = useState(""); const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("medium"); const [count, setCount] = useState(8);
  const [busy, setBusy] = useState(""); const [error, setError] = useState("");
  const [open, setOpen] = useState<{ test: Test; qs: Q[] } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const load = () => supabase.from("practice_tests").select("*").order("created_at", { ascending: false })
    .then(({ data, error }) => { if (error) setError("Couldn't load tests. Make sure the database schema has been installed."); setTests((data as Test[]) ?? []); });
  useEffect(() => { load(); }, []);

  const thisMonth = (tests ?? []).filter((t) => t.created_at >= monthStart()).length;
  const limit = LIMITS.tests[plan];
  const atLimit = thisMonth >= limit;
  const done = (tests ?? []).filter((t) => t.status === "submitted" && t.total);
  const avg = done.length ? Math.round(done.reduce((a, t) => a + ((t.score ?? 0) / t.total) * 100, 0) / done.length) : null;

  async function openTest(id: string) {
    const [t, q] = await Promise.all([supabase.from("practice_tests").select("*").eq("id", id).single(), supabase.from("practice_test_questions").select("id,type,question,options,correct_answer,explanation,user_answer,is_correct").eq("test_id", id).order("position")]);
    if (t.data) { setOpen({ test: t.data as Test, qs: (q.data as Q[]) ?? [] }); setAnswers({}); }
  }
  async function create(e: React.FormEvent) {
    e.preventDefault(); setBusy("Writing your test…"); setError("");
    try { const id = await generateTest({ userId: session!.user.id, subject: subject.trim(), topic: topic.trim(), difficulty, count }); await load(); await openTest(id); }
    catch (err) { setError(err instanceof Error ? err.message : "Couldn't create the test."); }
    setBusy("");
  }
  async function submit() {
    if (!open) return; setBusy("Grading…");
    const norm = (s: string) => s.trim().toLowerCase();
    const graded = open.qs.map((q) => ({ q, a: answers[q.id] ?? "", ok: q.type === "short_answer" ? false : norm(answers[q.id] ?? "") === norm(q.correct_answer) }));
    const shorts = graded.filter((g) => g.q.type === "short_answer" && g.a.trim());
    if (shorts.length) {
      try {
        const res = await askJSON<boolean[]>(`Grade each student answer against the expected answer. Accept correct answers that are worded differently. Respond ONLY with a JSON array of booleans in order.\n${JSON.stringify(shorts.map((g) => ({ question: g.q.question, expected: g.q.correct_answer, student: g.a })))}`);
        shorts.forEach((g, i) => (g.ok = !!res[i]));
      } catch { shorts.forEach((g) => (g.ok = norm(g.a) === norm(g.q.correct_answer))); }
    }
    const score = graded.filter((g) => g.ok).length;
    await Promise.all(graded.map((g) => supabase.from("practice_test_questions").update({ user_answer: g.a, is_correct: g.ok }).eq("id", g.q.id)));
    await supabase.from("practice_tests").update({ score, status: "submitted", submitted_at: new Date().toISOString() }).eq("id", open.test.id);
    await load(); await openTest(open.test.id); setBusy("");
  }

  if (open) {
    const { test, qs } = open; const submitted = test.status === "submitted";
    return (
      <div className="mx-auto max-w-3xl space-y-5 p-5 md:p-8">
        <button className="text-sm text-muted hover:text-ink" onClick={() => setOpen(null)}>Back to tests</button>
        <div><h2 className="text-xl font-semibold">{test.topic}</h2><p className="text-sm text-muted">{test.subject} · {test.difficulty}</p></div>
        {submitted && <div className="rounded-2xl bg-surface p-5"><p className="text-3xl font-semibold">{test.score}/{test.total}</p><p className="text-sm text-muted">{Math.round(((test.score ?? 0) / test.total) * 100)}% correct</p></div>}
        {qs.map((q, i) => (
          <fieldset key={q.id} className="space-y-3 rounded-2xl bg-surface p-5">
            <legend className="sr-only">Question {i + 1}</legend>
            <p className="font-medium">{i + 1}. {q.question}</p>
            {q.type === "short_answer" ? (
              <textarea className="input" disabled={submitted} value={submitted ? q.user_answer ?? "" : answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} aria-label={`Answer ${i + 1}`} placeholder="Type your answer" />
            ) : (q.type === "true_false" ? ["True", "False"] : q.options).map((o) => {
              const chosen = (submitted ? q.user_answer : answers[q.id]) === o;
              return (
                <label key={o} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${chosen ? "border-accent bg-accent/10" : "border-line hover:bg-elevated"}`}>
                  <input type="radio" name={q.id} checked={chosen} disabled={submitted} onChange={() => setAnswers({ ...answers, [q.id]: o })} />{o}</label>
              );
            })}
            {submitted && (
              <div className={`rounded-xl p-3 text-sm ${q.is_correct ? "bg-accent/10 text-accent2" : "bg-red-500/10 text-red-300"}`}>
                <p className="flex items-center gap-1.5 font-medium">{q.is_correct ? <><Check size={15} />Correct</> : <><X size={15} />Not quite</>}</p>
                {!q.is_correct && <><p className="mt-1">Correct answer: {q.correct_answer}</p>{q.explanation && <p className="mt-1 text-muted">{q.explanation}</p>}</>}
              </div>
            )}
          </fieldset>
        ))}
        {!submitted && <button className="btn-primary" disabled={!!busy} onClick={submit}>{busy || "Submit test"}</button>}
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-5 md:p-8">
      <div><h2 className="text-xl font-semibold">Practice tests</h2><p className="text-sm text-muted">Answers stay hidden until you submit.</p></div>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
      {atLimit ? (
        <div className="rounded-2xl bg-surface p-5 text-sm"><p className="font-medium">You've created {thisMonth} of {limit} tests this month.</p><Link className="btn-primary mt-3" to="/pricing">See plans</Link></div>
      ) : (
        <form onSubmit={create} className="grid gap-3 rounded-2xl bg-surface p-5 sm:grid-cols-2">
          <input className="input" placeholder="Subject, e.g. Biology" value={subject} onChange={(e) => setSubject(e.target.value)} required aria-label="Subject" />
          <input className="input" placeholder="Topic, e.g. Cell division" value={topic} onChange={(e) => setTopic(e.target.value)} required aria-label="Topic" />
          <select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">{["easy", "medium", "hard"].map((d) => <option key={d}>{d}</option>)}</select>
          <select className="input" value={count} onChange={(e) => setCount(+e.target.value)} aria-label="Number of questions">{[5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n} questions</option>)}</select>
          <button className="btn-primary sm:col-span-2" disabled={!!busy}>{busy || "Generate test"}</button>
        </form>
      )}
      {avg !== null && <p className="text-sm text-muted">{done.length} tests completed · {avg}% average score</p>}
      {tests === null ? <div className="h-20 animate-pulse rounded-2xl bg-surface" /> : tests.length === 0 ? (
        <div className="rounded-2xl bg-surface p-10 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-elevated text-accent"><ClipboardCheck size={20} /></div><p className="mt-3 text-sm text-muted">No tests yet. Generate your first one above.</p></div>
      ) : (
        <ul className="divide-y divide-line rounded-2xl bg-surface">
          {tests.map((t) => (
            <li key={t.id}><button className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-elevated" onClick={() => openTest(t.id)}>
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{t.topic}</span><span className="text-xs text-muted">{t.subject} · {new Date(t.created_at).toLocaleDateString()}</span></span>
              <span className="ml-3 shrink-0 text-sm">{t.status === "submitted" ? `${t.score}/${t.total}` : <span className="text-muted">Not submitted</span>}</span></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
