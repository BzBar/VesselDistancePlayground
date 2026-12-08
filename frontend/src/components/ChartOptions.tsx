import { Settings2 } from "lucide-react";
import { useState } from "react";

export interface Options {
  labels: boolean;
  avg: boolean;
  type: "line" | "bar";
  curve: "straight" | "smooth" | "step";
  thickness: "thin" | "normal" | "thick";
  barWidth: "thin" | "normal" | "wide";
}
export const DEFAULT_OPTIONS: Options = { labels: true, avg: true, type: "line", curve: "straight", thickness: "normal", barWidth: "normal" };

const SELECT = "rounded-md border border-slate-300 bg-white px-1 py-0.5";

/** A small icon button at the top right of a chart; it opens a popover with the options. */
export default function ChartOptions({ value, onChange }: { value: Options; onChange: (next: Options) => void }) {
  const [open, setOpen] = useState(false);
  const set = <K extends keyof Options>(key: K, v: Options[K]) => onChange({ ...value, [key]: v });
  const pick = <K extends "type" | "curve" | "thickness" | "barWidth">(key: K, label: string, choices: Options[K][]) => (
    <label className="flex items-center justify-between gap-2">
      {label}
      <select aria-label={label} value={value[key]} onChange={(e) => set(key, e.target.value as Options[K])} className={SELECT}>
        {choices.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  );
  return (
    <div className="absolute top-0 right-0 z-10">
      <button type="button" aria-label="Chart options" aria-expanded={open} onClick={() => setOpen(!open)} className="rounded-md border border-slate-300 bg-white p-1">
        <Settings2 className="size-4" aria-hidden />
      </button>
      {open && (
        <div role="group" aria-label="Chart options" className="absolute right-0 mt-1 w-48 space-y-1 rounded-lg border border-slate-200 bg-white p-2 text-xs shadow-lg">
          <label className="flex items-center gap-2"><input type="checkbox" checked={value.labels} onChange={(e) => set("labels", e.target.checked)} />Data labels</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={value.avg} onChange={(e) => set("avg", e.target.checked)} />Average line</label>
          {pick("type", "Chart type", ["line", "bar"])}
          {value.type === "line" ? (
            <>
              {pick("curve", "Line style", ["straight", "smooth", "step"])}
              {pick("thickness", "Thickness", ["thin", "normal", "thick"])}
            </>
          ) : pick("barWidth", "Bar width", ["thin", "normal", "wide"])}
        </div>
      )}
    </div>
  );
}
