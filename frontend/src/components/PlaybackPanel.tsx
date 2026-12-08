import { Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import type { Filters } from "../lib/filters";
import type { Halo } from "../lib/halo";
import { Step } from "./LeftPanel";
import SidePanel, { type PanelProps } from "./SidePanel";

interface Props extends PanelProps {
  filters: Filters;
  onFilters: (filters: Filters) => void;
  children?: ReactNode; // vessel list, shown in step 2
  hint: string; // why there is nothing to play, or empty
  halo: Halo;
  onHalo: (halo: Halo) => void;
}

const FIELD = "w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs";
const MAX_RANGES = 10;
type Row = { min: string; max: string; color: string };
const asRows = (halo: Halo): Row[] => halo.ranges.map((r) => ({ ...r, min: String(r.min), max: String(r.max) }));

/** The halo ranges, or null while a bound is empty, not a number or upside down. */
function asRanges(rows: Row[]): Halo["ranges"] | null {
  const number = (text: string) => (text.trim() === "" ? NaN : Number(text));
  const ranges = rows.map((r) => ({ min: number(r.min), max: number(r.max), color: r.color }));
  return ranges.every((r) => r.min >= 0 && r.max <= 1000 && r.min < r.max) ? ranges : null;
}

export default function PlaybackPanel({ open, onToggle, filters, onFilters, children, hint, halo, onHalo }: Props) {
  const [rows, setRows] = useState(() => asRows(halo));

  // Only a valid set of ranges is saved; until then the inputs are marked.
  function edit(next: Row[], enabled = halo.enabled) {
    setRows(next);
    const ranges = asRanges(next);
    if (ranges) onHalo({ enabled, ranges });
  }
  const change = (i: number, patch: Partial<Row>) => edit(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const valid = asRanges(rows) !== null;

  return (
    <SidePanel open={open} onToggle={onToggle} label="Playback">
      <Step number={1} title="Select date">
        <div className="grid grid-cols-2 gap-2 text-xs">
          <label className="min-w-0">
            From
            <input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => onFilters({ ...filters, from: e.target.value })} className={FIELD} />
          </label>
          <label className="min-w-0">
            To
            <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => onFilters({ ...filters, to: e.target.value })} className={FIELD} />
          </label>
          <p className="col-span-2 text-slate-500">UTC+7. Leave empty to use all data.</p>
        </div>
      </Step>

      <Step number={2} title="Select vessels">
        {children ?? <p className="text-xs text-slate-500">Import telemetry data to enable playback.</p>}
        {hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
      </Step>

      <Step number={3} title="Halo by speed (optional)">
        <label className="mb-2 flex items-center gap-2 text-xs font-medium">
          <input type="checkbox" checked={halo.enabled} onChange={(e) => edit(rows, e.target.checked)} />
          Show halo
        </label>
        <ul aria-label="Halo ranges" className="space-y-1 text-xs">
          {rows.map((row, i) => (
            <li key={i} className="flex items-center gap-1">
              <input type="color" aria-label={`Colour of range ${i + 1}`} value={row.color} onChange={(e) => change(i, { color: e.target.value })} className="size-7 shrink-0 rounded border border-slate-300 bg-white p-0.5" />
              <input type="number" min={0} step="any" aria-label={`Range ${i + 1} from`} aria-invalid={!valid} value={row.min} onChange={(e) => change(i, { min: e.target.value })} className={`${FIELD} font-mono tabular-nums`} />
              <span aria-hidden>to</span>
              <input type="number" min={0} step="any" aria-label={`Range ${i + 1} to`} aria-invalid={!valid} value={row.max} onChange={(e) => change(i, { max: e.target.value })} className={`${FIELD} font-mono tabular-nums`} />
              <span className="text-slate-500">kn</span>
              <button type="button" aria-label={`Remove range ${i + 1}`} onClick={() => edit(rows.filter((_, k) => k !== i))} className="grid size-6 shrink-0 place-items-center rounded-md border border-slate-300 bg-white">
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" disabled={rows.length >= MAX_RANGES} onClick={() => edit([...rows, { min: "0", max: "1", color: "#64748b" }])} className="mt-2 flex items-center gap-1 text-xs font-medium text-action disabled:opacity-50">
          <Plus size={12} aria-hidden /> Add range
        </button>
        <p className={`mt-1 text-xs ${valid ? "text-slate-500" : "text-alert"}`}>
          {valid
            ? "A range includes its lower bound; the highest range includes its upper bound. Speeds outside every range get no halo."
            : "Each range needs numbers with from below to. Changes are not saved until fixed."}
        </p>
      </Step>
    </SidePanel>
  );
}
