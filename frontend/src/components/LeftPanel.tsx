import { Calculator, Play, Upload } from "lucide-react";
import type { ReactNode } from "react";

import type { Dataset, TimeWindow } from "../lib/api";
import { healthLevel, LEVEL_STYLE } from "../lib/health";
import { MODES, type Mode } from "../lib/useResults";
import SidePanel, { type PanelProps } from "./SidePanel";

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

interface Props extends PanelProps {
  datasets: Dataset[];
  importing: boolean;
  onFiles: (files: File[]) => void;
  onReport: (id: number) => void;
  children?: ReactNode; // filters, shown in step 2
  mode: Mode;
  onMode: (mode: Mode) => void;
  timeWindow: TimeWindow; // used by Custom mode
  onTimeWindow: (timeWindow: TimeWindow) => void;
  blocked: string; // why calculation is unavailable, or empty
  calculating: boolean;
  onCalculate: () => void;
  noPlay: string; // why playback is unavailable, or empty
  playing: boolean; // the playback dock is open
  onPlayback: () => void;
}

export default function LeftPanel({ open, onToggle, datasets, importing, onFiles, onReport, children, mode, onMode, timeWindow, onTimeWindow, blocked, calculating, onCalculate, noPlay, playing, onPlayback }: Props) {

  function take(list: FileList | null) {
    if (list?.length && !importing) onFiles([...list]);
  }

  return (
    <SidePanel open={open} onToggle={onToggle} label="Workflow">
          <Step number={1} title="Import Vessel Position">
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
                      <span className="min-w-0 flex-1 wrap-anywhere">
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
            <div role="radiogroup" aria-label="Calculation mode" className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              {MODES.map((name) => (
                <button
                  key={name}
                  role="radio"
                  aria-checked={mode === name}
                  onClick={() => onMode(name)}
                  className={`rounded-md py-1 text-xs font-medium ${mode === name ? "bg-white text-action shadow-sm" : "text-slate-500"}`}
                >
                  {name}
                </button>
              ))}
            </div>
            {mode === "Custom" && (
              <fieldset className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <legend className="mb-1 text-slate-500">Daily time window (UTC+7). An end not after the start runs overnight.</legend>
                {(
                  [
                    ["From date", "date", "from_date"],
                    ["To date", "date", "to_date"],
                    ["Start time", "time", "start_time"],
                    ["End time", "time", "end_time"],
                  ] as const
                ).map(([label, type, key]) => (
                  <label key={key} className="min-w-0">
                    {label}
                    <input
                      type={type}
                      value={timeWindow[key] ?? ""}
                      // An empty date means no limit.
                      onChange={(event) => onTimeWindow({ ...timeWindow, [key]: event.target.value || (type === "date" ? null : "") })}
                      className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1"
                    />
                  </label>
                ))}
                <p className="col-span-2 text-slate-500">Leave the dates empty to use all data.</p>
              </fieldset>
            )}
            {children ?? <p className="mt-2 text-xs text-slate-500">Vessel, route and date filters appear after data is imported.</p>}
          </Step>

          <Step number={3} title="Actions">
            <div className="space-y-2">
              {/* The title sits on a wrapper because disabled buttons do not show tooltips everywhere. */}
              <span className="block" title={blocked}>
                <button
                  onClick={onCalculate}
                  disabled={blocked !== "" || calculating}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-action py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  <Calculator size={16} aria-hidden /> {calculating ? "Calculating..." : "Calculate Distances"}
                </button>
              </span>
              {blocked && <p className="text-xs text-slate-500">{blocked}</p>}
              <span className="block" title={noPlay}>
                {/* Not `disabled`: a click explains why playback is unavailable. */}
                <button
                  onClick={onPlayback}
                  aria-disabled={noPlay !== ""}
                  aria-pressed={playing}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg border py-2 text-sm font-semibold aria-disabled:opacity-50 ${playing ? "border-action bg-action/10 text-action" : "border-slate-300"}`}
                >
                  <Play size={16} aria-hidden /> Playback Mode
                </button>
              </span>
            </div>
          </Step>
    </SidePanel>
  );
}
