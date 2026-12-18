import { Hammer } from "lucide-react";
export default function ComingSoon({ title, note }: { title: string; note: string }) {
  return (
    <div className="grid h-full place-items-center p-6 text-center">
      <div>
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-elevated text-accent"><Hammer size={20} /></div>
        <h2 className="mt-4 text-lg font-semibold">{title} isn't built yet</h2>
        <p className="mt-1 text-sm text-muted">{note}. This module is the next one to build.</p>
      </div>
    </div>
  );
}
