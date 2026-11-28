import type { LucideIcon } from "lucide-react";

export default function Placeholder({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-panel p-4">
      <div className="max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center">
        <Icon className="mx-auto mb-2 text-action" size={28} aria-hidden />
        <h2 className="mb-1 font-semibold">{title}</h2>
        <p className="text-sm text-slate-600">{text}</p>
      </div>
    </div>
  );
}
