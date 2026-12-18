import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { PlanKey } from "./plans";

export type Sub = { plan: PlanKey; status: string; periodEnd: string | null; cancelAtEnd: boolean };

// UI hint only. The backend must re-check the plan before doing anything that costs money.
export function usePlan() {
  const [sub, setSub] = useState<Sub>({ plan: "free", status: "none", periodEnd: null, cancelAtEnd: false });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase.from("subscriptions").select("plan,status,current_period_end,cancel_at_period_end")
      .order("created_at", { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => {
        if (data && ["active", "trialing", "past_due"].includes(data.status) && ["plus", "pro"].includes(data.plan)) {
          setSub({ plan: data.plan as PlanKey, status: data.status, periodEnd: data.current_period_end, cancelAtEnd: !!data.cancel_at_period_end });
        }
        setLoading(false);
      });
  }, []);
  return { ...sub, loading };
}
