import { X } from "lucide-react";
import { useEffect, useRef } from "react";

import type { Dataset } from "../lib/api";
import { formatTime, healthLevel, LEVEL_STYLE } from "../lib/health";
import SpatialMatch from "./SpatialMatch";

function Check({ label, count, detail }: { label: string; count: number; detail?: string }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <span>
        {label}
        {detail && <span className="block text-xs text-slate-500">{detail}</span>}
      </span>
      <span className={`rounded-full px-2 font-mono text-xs font-semibold tabular-nums ${LEVEL_STYLE[count ? "warn" : "ok"].badge}`}>
        {count.toLocaleString("en-US")}
      </span>
    </li>
  );
}

interface Props {
  dataset: Dataset;
  excludeSpikes: boolean;
  onExcludeSpikes: (value: boolean) => void;
  onClose: () => void;
  changes: unknown; // re-run the spatial match when this changes
}

export default function QualityReport({ dataset: d, excludeSpikes, onExcludeSpikes, onClose, changes }: Props) {
  const close = useRef<HTMLButtonElement>(null);
  const level = LEVEL_STYLE[healthLevel(d)];
  useEffect(() => close.current?.focus(), [d.id]);

  return (
    <div
      role="dialog"
      aria-label="Data Quality Report"
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="glass absolute top-16 right-3 bottom-24 z-[1050] w-80 overflow-y-auto p-4 text-sm"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">Data Quality Report</h2>
          <p className="break-all">{d.vessel}</p>
          <p className="font-mono text-xs text-slate-500 tabular-nums">
            {formatTime(d.start_ts)} → {formatTime(d.end_ts)} (UTC+7)
          </p>
        </div>
        <button ref={close} aria-label="Close report" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <p className="mb-2 flex items-center justify-between">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${level.badge}`}>{level.label}</span>
        <span className="font-mono tabular-nums">
          {d.retained.toLocaleString("en-US")} of {d.rows_read.toLocaleString("en-US")} rows kept
        </span>
      </p>

      <ul className="divide-y divide-slate-200">
        <Check label="Duplicate timestamps removed" count={d.duplicates} detail={`${d.conflicts} had a different position`} />
        <Check label="Invalid (0,0) or out-of-bounds dropped" count={d.bad_coords} />
        {d.bad_time > 0 && <Check label="Unreadable Time dropped" count={d.bad_time} />}
        <Check
          label="Speed spikes / GPS jumps"
          count={d.spikes}
          detail={`${d.spikes_reported} reported over 50 kn, ${d.spikes_implied} impossible jumps`}
        />
        <Check
          label="Signal gaps over 2 hours"
          count={d.gaps}
          detail={d.gaps ? `Longest ${(d.longest_gap / 3600).toFixed(1)} h` : undefined}
        />
      </ul>

      <SpatialMatch key={d.id} datasetId={d.id} changes={changes} />

      <label className="mt-3 flex items-start gap-2 rounded-lg bg-white p-2">
        <input type="checkbox" checked={excludeSpikes} onChange={(event) => onExcludeSpikes(event.target.checked)} className="mt-1" />
        <span>
          Exclude flagged spikes from calculation
          <span className="block text-xs text-slate-500">Applies to all imported data.</span>
        </span>
      </label>
    </div>
  );
}
