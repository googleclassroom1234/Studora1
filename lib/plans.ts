export type PlanKey = "free" | "plus" | "pro";
export type Plan = {
  key: PlanKey; name: string; tagline: string; monthly: number; yearly: number | null;
  badge?: string; features: string[];
};
// Prices and copy live here so they stay configurable. Stripe price IDs belong in your backend, not here.
export const PLANS: Plan[] = [
  { key: "free", name: "Free", tagline: "For students trying Studora.", monthly: 0, yearly: null, features: [
    "10 AI messages per day", "3 document uploads per month", "Basic AI Tutor", "Create flashcards",
    "Basic notes", "3 practice tests per month", "Limited study planner"] },
  { key: "plus", name: "Plus", tagline: "For everyday studying.", monthly: 7.99, yearly: 59.99, badge: "Most popular", features: [
    "500 AI credits per month", "30 document uploads per month", "Advanced AI Tutor", "AI-generated flashcards",
    "AI notes and summaries", "20 practice tests per month", "Full study planner", "Conversation history", "Larger document limits"] },
  { key: "pro", name: "Pro", tagline: "For students who rely on AI every day.", monthly: 12.99, yearly: 99.99, features: [
    "1,500 AI credits per month", "100 document uploads per month", "Everything in Plus", "Advanced document analysis",
    "Longer AI conversations", "Unlimited saved notes", "Unlimited flashcard decks",
    "Unlimited practice tests, subject to fair-use limits", "Priority access where available", "Advanced study insights"] },
];
export const rank: Record<PlanKey, number> = { free: 0, plus: 1, pro: 2 };

// Limits mirror the plan copy. The studora-chat function enforces the AI limits server-side; the rest are UI hints.
export const LIMITS = {
  ai: { free: { per: "day", n: 10 }, plus: { per: "month", n: 500 }, pro: { per: "month", n: 1500 } } as Record<PlanKey, { per: "day" | "month"; n: number }>,
  docs: { free: 3, plus: 30, pro: 100 } as Record<PlanKey, number>,
  tests: { free: 3, plus: 20, pro: Infinity } as Record<PlanKey, number>,
  openTasks: { free: 15, plus: Infinity, pro: Infinity } as Record<PlanKey, number>,
};
export const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString(); };
