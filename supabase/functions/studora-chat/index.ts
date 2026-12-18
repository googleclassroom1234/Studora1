// Deploy: supabase functions deploy studora-chat
// Secret:  supabase secrets set OPENAI_API_KEY=sk-...   (never put this key in frontend code)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const SYSTEM = "You are Studora, an intelligent personal AI tutor. Your purpose is to make learning easier, smarter, and more effective. Explain concepts clearly, adapt to the student's knowledge level, provide step-by-step guidance when useful, and encourage genuine understanding. Be friendly, patient, accurate, and concise by default. Never invent facts. If you are uncertain, say so. Use uploaded materials as the primary reference when answering questions about them.";
const LIMITS: Record<string, { per: "day" | "month"; n: number }> = { free: { per: "day", n: 10 }, plus: { per: "month", n: 500 }, pro: { per: "month", n: 1500 } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Please sign in first." }, 401);

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: sub } = await admin.from("subscriptions").select("plan").eq("user_id", user.id)
      .in("status", ["active", "trialing", "past_due"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const plan = sub?.plan === "plus" || sub?.plan === "pro" ? sub.plan : "free";
    const lim = LIMITS[plan];
    const since = new Date(); since.setUTCHours(0, 0, 0, 0); if (lim.per === "month") since.setUTCDate(1);
    const { count } = await admin.from("usage_tracking").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).eq("kind", "ai_message").gte("created_at", since.toISOString());
    if ((count ?? 0) >= lim.n) {
      return json({ error: plan === "free" ? "You've used your 10 free AI messages for today. Upgrade for more." : "You've used all your AI credits for this month." }, 429);
    }

    const body = await req.json();
    const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-30)
      .filter((m: any) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m: any) => ({ role: m.role, content: m.content.slice(0, 30000) }));
    if (!messages.length) return json({ error: "No message provided." }, 400);
    const context = typeof body.context === "string" ? body.context.slice(0, 60000) : "";
    const system = SYSTEM + (context ? `\n\nUploaded study materials (use as the primary reference):\n${context}` : "");

    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}` },
      body: JSON.stringify({ model: Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini", messages: [{ role: "system", content: system }, ...messages] }),
    });
    if (!r.ok) return json({ error: "The AI service returned an error. Try again shortly." }, 502);
    const answer = (await r.json()).choices?.[0]?.message?.content;
    if (!answer) return json({ error: "The AI returned an empty answer." }, 502);
    await admin.from("usage_tracking").insert({ user_id: user.id, kind: "ai_message" });
    return json({ answer });
  } catch { return json({ error: "Something went wrong. Try again." }, 500); }
});
