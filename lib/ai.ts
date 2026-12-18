import { supabase } from "./supabase";

export type ChatMsg = { role: "user" | "assistant"; content: string };
export const clip = (s: string, n = 60000) => s.slice(0, n);

export async function askAI(messages: ChatMsg[], context?: string): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Please sign in first.");
  const { data, error } = await supabase.functions.invoke("studora-chat", {
    body: { messages, context },
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (error) {
    let m = "Studora couldn't answer right now. Try again.";
    try { const j = await (error as any).context.json(); if (j?.error) m = j.error; } catch { /* keep default */ }
    throw new Error(m);
  }
  const a = (data as { answer?: string })?.answer;
  if (!a) throw new Error("Studora didn't return an answer. Try again.");
  return a;
}

export function parseJSON<T>(raw: string, open: "[" | "{"): T {
  const clean = raw.replace(/```json|```/g, "");
  const close = open === "[" ? "]" : "}";
  return JSON.parse(clean.slice(clean.indexOf(open), clean.lastIndexOf(close) + 1)) as T;
}
export const askJSON = async <T,>(prompt: string, open: "[" | "{" = "[", context?: string) =>
  parseJSON<T>(await askAI([{ role: "user", content: prompt }], context), open);
