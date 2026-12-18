// Best-effort: reads a video's public captions. Videos without captions, or changes on YouTube's side, will fail.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  if (!(await userClient.auth.getUser()).data.user) return json({ error: "Please sign in first." }, 401);
  try {
    const { url } = await req.json();
    const id = String(url).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/)?.[1];
    if (!id) return json({ error: "That doesn't look like a YouTube link." }, 400);
    const page = await (await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: { "Accept-Language": "en-US,en;q=0.9" } })).text();
    const tracks = page.match(/"captionTracks":(\[.*?\])/)?.[1];
    if (!tracks) return json({ error: "This video has no captions Studora can read." }, 422);
    const list = JSON.parse(tracks) as { baseUrl: string; languageCode: string }[];
    const track = list.find((t) => t.languageCode.startsWith("en")) ?? list[0];
    const xml = await (await fetch(track.baseUrl)).text();
    const text = [...xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) => decode(m[1])).join(" ").replace(/\s+/g, " ").trim();
    if (!text) return json({ error: "The captions were empty." }, 422);
    const title = decode(page.match(/<title>(.*?) - YouTube<\/title>/)?.[1] ?? "YouTube video");
    return json({ title, transcript: text.slice(0, 80000) });
  } catch { return json({ error: "Couldn't read that video. Try another link." }, 500); }
});
