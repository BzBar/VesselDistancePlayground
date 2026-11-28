import { Calculator, ChevronLeft, ChevronRight, Play, Upload } from "lucide-react";
import { useState, type ReactNode } from "react";

import type { Dataset } from "../lib/api";
import { healthLevel, LEVEL_STYLE } from "../lib/health";

const MODES = ["Month", "Port-Port", "LQ-LQ"] as const;

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className="grid size-6 place-items-center rounded-full bg-navy text-xs text-white tabular-nums">{number}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

interface Props {
  open: boolean;
  onToggle: () => void;
  datasets: Dataset[];
  importing: boolean;
  onFiles: (files: File[]) => void;
  onReport: (id: number) => void;
  children?: ReactNode; // filters, shown in step 2
}

export default function LeftPanel({ open, onToggle, datasets, importing, onFiles, onReport, children }: Props) {
  const [mode, setMode] = useState<(typeof MODES)[number]>("Month");

  function take(list: FileList | null) {
    if (list?.length && !importing) onFiles([...list]);
  }

  return (
    <div className="relative z-[1100] flex shrink-0">
      {open && (
        <aside aria-label="Workflow" className="w-[320px] space-y-3 overflow-y-auto border-r border-slate-200 bg-panel p-3">
          <Step number={1} title="Import Telemetry">
            <label
              onDrop={(event) => {
                event.preventDefault();
                take(event.dataTransfer.files);
              }}
              className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 focus-within:border-action hover:border-action"
            >
              <Upload size={20} aria-hidden />
              {importing ? "Importing..." : "Drop .csv or .txt files here"}
              <span className="text-xs">or click to choose. One vessel-month per file.</span>
              <input
                type="file"
                accept=".csv,.txt"
                multiple
                disabled={importing}
                className="sr-only"
                onChange={(event) => {
                  take(event.target.files);
                  event.target.value = ""; // allow choosing the same file again
                }}
              />
            </label>
            {datasets.length > 0 && (
              <ul aria-label="Imported data" className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs">
                {datasets.map((d) => (
                  <li key={d.id}>
                    <button
                      onClick={() => onReport(d.id)}
                      title="Show Data Quality Report"
                      className="flex w-full items-center gap-2 rounded-md bg-slate-100 px-2 py-1 text-left hover:bg-slate-200"
                    >
                      <span className="flex-1 truncate">
                        {d.vessel} <span className="font-mono tabular-nums">{d.month}</span>
                      </span>
                      <span className="shrink-0 font-mono tabular-nums">{d.retained.toLocaleString("en-US")} pts</span>
                      <span className={`shrink-0 rounded-full px-1.5 font-semibold ${LEVEL_STYLE[healthLevel(d)].badge}`}>
                        {LEVEL_STYLE[healthLevel(d)].label}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Step>

          <Step number={2} title="Calculation Mode & Filter">
            <div role="radiogroup" aria-label="Calculation mode" className="flex rounded-lg bg-slate-100 p-1">
              {MODES.map((name) => (
                <button
                  key={name}
                  role="radio"
                  aria-checked={mode === name}
                  onClick={() => setMode(name)}
                  className={`flex-1 rounded-md py-1 text-xs font-medium ${mode === name ? "bg-white text-action shadow-sm" : "text-slate-500"}`}
                >
                  {name}
                </button>
              ))}
            </div>
            {children ?? <p className="mt-2 text-xs text-slate-500">Vessel, route and date filters appear after data is imported.</p>}
          </Step>

          <Step number={3} title="Actions">
            <div className="space-y-2">
              {/* The title sits on a wrapper because disabled buttons do not show tooltips everywhere. */}
              <span className="block" title="Import telemetry data to calculate distances">
                <button disabled className="flex w-full items-center justify-center gap-2 rounded-lg bg-action py-2 text-sm font-semibold text-white opacity-50">
                  <Calculator size={16} aria-hidden /> Calculate Distances
                </button>
              </span>
              <span className="block" title="Import telemetry data to enable playback">
                <button disabled className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 py-2 text-sm font-semibold opacity-50">
                  <Play size={16} aria-hidden /> Playback Mode
                </button>
              </span>
            </div>
          </Step>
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
