import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL ?? "https://olmlxqltwtredvgakksm.supabase.co";
const key = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "sb_publishable_i8nDZPcPCYih4lq4jYic1A_REZmlouD";

export const isConfigured = Boolean(url && key);
export const supabase = createClient(url ?? "https://missing.supabase.co", key ?? "missing");
