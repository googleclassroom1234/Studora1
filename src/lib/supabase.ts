import { createClient } from "@supabase/supabase-js";

const url = import.olmlxqltwtredvgakksm.supabase.co as string | undefined;
const key = import.sb_publishable_i8nDZPcPCYih4lq4jYic1A_REZmlouD as string | undefined;

export const isConfigured = Boolean(url && key);
export const supabase = createClient(url ?? "https://missing.supabase.co", key ?? "missing");
