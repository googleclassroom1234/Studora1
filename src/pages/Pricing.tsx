import { useState } from "react";
import { Check } from "lucide-react";
import { supabase } from "../lib/supabase";
import { usePlan } from "../lib/usePlan";
import { PLANS, rank, PlanKey } from "../lib/plans";

const money = (n: number) => `$${n.toFixed(2)}`;

export default function Pricing() {
  const { plan, status, periodEnd, cancelAtEnd, loading } = usePlan();
  const [yearly, setYearly] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function go(fn: "create-checkout-session" | "create-portal-session", key?: PlanKey) {
    setBusy(key ?? "portal"); setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Please sign in first.");
      const { data, error } = await supabase.functions.invoke(fn, {
        body: { plan: key, interval: yearly ? "year" : "month", returnUrl: `${location.origin}/pricing` },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error || !(data as { url?: string })?.url) throw error ?? new Error("No URL");
      location.href = (data as { url: string }).url;
    } catch {
      setError("Billing isn't set up yet. Deploy the Stripe functions (create-checkout-session and create-portal-session) and try again.");
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-5 md:p-8">
      <div className="text-center">
        <h2 className="text-2xl font-semibold">Pick the plan that fits how you study</h2>
        <p className="mt-1 text-muted">Start free. Upgrade when you need more AI.</p>
        <div className="mx-auto mt-5 inline-flex rounded-full bg-surface p-1" role="group" aria-label="Billing period">
          {[false, true].map((y) => (
            <button key={String(y)} onClick={() => setYearly(y)} aria-pressed={yearly === y} className={`rounded-full px-4 py-1.5 text-sm transition ${yearly === y ? "bg-accent text-bg" : "text-muted hover:text-ink"}`}>{y ? "Yearly" : "Monthly"}</button>
          ))}
        </div>
      </div>

      {!loading && plan !== "free" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface p-4">
          <div>
            <p className="font-medium">You're on {plan === "plus" ? "Plus" : "Pro"}</p>
            <p className="text-sm text-muted">
              {status === "past_due" ? "Your last payment failed. Update your payment method to keep access." :
                periodEnd ? `${cancelAtEnd ? "Ends" : "Renews"} on ${new Date(periodEnd).toLocaleDateString()}` : "Active"}
            </p>
          </div>
          <button className="btn-ghost border border-line" disabled={busy === "portal"} onClick={() => go("create-portal-session")}>Manage billing, invoices and cancellation</button>
        </div>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}

      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => {
          const price = yearly && p.yearly ? p.yearly : p.monthly;
          const saving = p.yearly ? Math.round(100 - (p.yearly / (p.monthly * 12)) * 100) : 0;
          const current = p.key === plan;
          const downgrade = rank[p.key] < rank[plan];
          return (
            <div key={p.key} className={`flex flex-col rounded-3xl p-6 ${p.badge ? "border border-accent bg-elevated" : "bg-surface"}`}>
              <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">{p.name}</h3>{p.badge && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-bg">{p.badge}</span>}</div>
              <p className="mt-1 text-sm text-muted">{p.tagline}</p>
              <p className="mt-4"><span className="text-3xl font-semibold">{money(price)}</span><span className="text-sm text-muted"> / {yearly && p.yearly ? "year" : "month"}</span></p>
              <p className="h-5 text-xs text-accent2">{p.key === "free" ? "Free forever" : yearly && saving ? `Save ${saving}% compared with monthly` : ""}</p>
              <ul className="my-5 flex-1 space-y-2">
                {p.features.map((f) => <li key={f} className="flex gap-2 text-sm"><Check size={16} className="mt-0.5 shrink-0 text-accent" />{f}</li>)}
              </ul>
              {p.key === "free" ? (
                <button className="btn-ghost border border-line" disabled>{current ? "Current plan" : "Included for everyone"}</button>
              ) : current ? (
                <button className="btn-ghost border border-line" disabled>Current plan</button>
              ) : downgrade ? (
                <button className="btn-ghost border border-line" onClick={() => go("create-portal-session")}>Change in billing portal</button>
              ) : (
                <button className="btn-primary" disabled={busy === p.key} onClick={() => go("create-checkout-session", p.key)}>{busy === p.key ? "Redirecting…" : `Upgrade to ${p.name}`}</button>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-center text-xs text-muted">Payments are handled by Stripe. Your plan is confirmed by our servers, not by this page.</p>
    </div>
  );
}
