import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export interface PanelProps {
  open: boolean;
  onToggle: () => void;
}

/** The collapsible 360px column beside the map. */
export default function SidePanel({ open, onToggle, label, children }: PanelProps & { label: string; children: ReactNode }) {
  return (
    <div className="relative z-[1100] flex shrink-0">
      {open && (
        <aside aria-label={label} className="w-[360px] space-y-3 overflow-y-auto border-r border-slate-200 bg-panel p-3">
          {children}
        </aside>
      )}
      <button
        onClick={onToggle}
        aria-label={open ? "Collapse panel" : "Expand panel"}
        aria-expanded={open}
        className="glass absolute top-3 left-full z-[1100] ml-2 grid size-8 place-items-center"
      >
        {open ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
      </button>
    </div>
  );
}
