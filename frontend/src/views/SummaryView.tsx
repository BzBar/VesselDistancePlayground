import { ChartColumn, ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";

import type { Distances, Results, RouteResult } from "../lib/api";
import { fixed } from "../lib/format";
import { formatTime } from "../lib/health";
import Placeholder from "./Placeholder";

const FLAGS: Record<string, string> = { signal_gap: "Signal gap > 2 h", single_visit: "Single visit" };
const NUMBER = "px-3 py-1.5 text-right font-mono tabular-nums";

function Deviation({ value, results }: { value: Distances; results: Results }) {
  const pct = value.deviation_pct;
  const colour = pct === null ? "" : pct > results.alert_pct ? "bg-alert/15 text-red-700" : pct > results.warn_pct ? "bg-warn/15 text-amber-700" : "";
  return (
    <>
      <td className={NUMBER}>{fixed(value.actual_nm, 3)}</td>
      <td className={NUMBER}>{fixed(value.segmental_nm, 3)}</td>
      <td className={NUMBER}>{fixed(value.deviation_nm, 3)}</td>
      <td className={NUMBER}>
        <span className={`rounded px-1 ${colour}`}>{pct === null ? "N/A" : `${fixed(pct, 2)}%`}</span>
      </td>
    </>
  );
}

function RouteRows({ route, results }: { route: RouteResult; results: Results }) {
  const [open, setOpen] = useState(false);
  return (
    <Fragment>
      <tr>
        <td className="px-3 py-1.5">
          <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-1 text-left font-medium">
            {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
            {route.unique_fk}
          </button>
          {route.flags.map((flag) => (
            <span key={flag} className="mr-1 rounded-full bg-warn/15 px-2 text-xs text-amber-700">{FLAGS[flag] ?? flag}</span>
          ))}
        </td>
        <td className="px-3 py-1.5 font-mono text-xs tabular-nums">
          {formatTime(route.start_ts)} → {formatTime(route.end_ts)}
        </td>
        <Deviation value={route} results={results} />
      </tr>
      {open &&
        route.legs.map((leg) => (
          <tr key={leg.start_ts} className="bg-slate-50 text-xs">
            <td className="py-1 pr-3 pl-9">{leg.from} → {leg.to}</td>
            <td className="px-3 py-1 font-mono tabular-nums">
              {formatTime(leg.start_ts)} → {formatTime(leg.end_ts)}
            </td>
            <Deviation value={leg} results={results} />
          </tr>
        ))}
    </Fragment>
  );
}

export default function SummaryView({ results, routes }: { results: Results | null; routes: RouteResult[] }) {
  if (!results) {
    return <Placeholder icon={ChartColumn} title="No results yet" text="Import telemetry and calculate distances to see KPIs, charts and the results table." />;
  }
  return (
    <div className="absolute inset-0 space-y-3 overflow-auto bg-panel p-4 text-sm">
      <h2 className="font-semibold">
        {results.mode} results <span className="font-normal text-slate-500">(Nm, times in UTC+7)</span>
      </h2>
      {results.warnings.length > 0 && (
        <ul aria-label="Calculation warnings" className="rounded-xl border border-warn bg-amber-50 p-3 text-xs text-amber-800">
          {results.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left">
          <thead className="bg-slate-100 text-xs">
            <tr>
              <th className="px-3 py-2">Route</th>
              <th className="px-3 py-2">Start → End</th>
              {["Actual", "Segmental", "Deviation", "Deviation %"].map((name) => (
                <th key={name} className="px-3 py-2 text-right">{name}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {routes.map((route) => (
              <RouteRows key={route.unique_fk} route={route} results={results} />
            ))}
          </tbody>
        </table>
        {routes.length === 0 && <p className="p-4 text-center text-slate-500">No routes to show.</p>}
      </div>
    </div>
  );
}
