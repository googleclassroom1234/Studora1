import { askJSON } from "./ai";
import { supabase } from "./supabase";

type Q = { type: "multiple_choice" | "true_false" | "short_answer"; question: string; options?: string[]; answer: string; explanation?: string };

export async function generateTest(o: { userId: string; subject: string; topic: string; difficulty: string; count: number; context?: string }) {
  const prompt = `Create a ${o.difficulty} practice test on "${o.topic}" (subject: ${o.subject}) with exactly ${o.count} questions, mixing multiple_choice (4 options), true_false and short_answer. Respond ONLY with a JSON array of objects: {"type":"multiple_choice"|"true_false"|"short_answer","question":"...","options":["..."],"answer":"...","explanation":"..."}. For true_false the answer is "True" or "False". For multiple_choice the answer is the exact text of the correct option. Use [] for options on short_answer.${o.context ? " Base the questions on the provided material." : ""}`;
  const qs = (await askJSON<Q[]>(prompt, "[", o.context)).filter((q) => q.question && q.answer);
  if (!qs.length) throw new Error("No questions came back.");
  const { data: t, error } = await supabase.from("practice_tests").insert({ user_id: o.userId, subject: o.subject, topic: o.topic, difficulty: o.difficulty, total: qs.length, status: "in_progress" }).select("id").single();
  if (error || !t) throw new Error("Couldn't save the test.");
  const { error: e2 } = await supabase.from("practice_test_questions").insert(qs.map((q, i) => ({
    test_id: t.id, user_id: o.userId, position: i, type: q.type, question: q.question,
    options: q.type === "multiple_choice" ? q.options ?? [] : [], correct_answer: q.answer, explanation: q.explanation ?? null })));
  if (e2) throw new Error("Couldn't save the questions.");
  return t.id as string;
}
