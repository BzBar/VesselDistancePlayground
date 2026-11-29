import { ChartColumn, ChevronDown, ChevronRight, Download } from "lucide-react";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";

import DistanceChart from "../components/DistanceChart";
import type { Distances, Results, RouteResult } from "../lib/api";
import { fixed } from "../lib/format";
import { formatTime } from "../lib/health";
import { byVessel, legsCsv, routesCsv, totals } from "../lib/summary";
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

function Card({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div role="group" aria-label={label} className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-mono text-2xl font-semibold tabular-nums">
        {value} {unit && <span className="text-sm font-normal text-slate-500">{unit}</span>}
      </p>
    </div>
  );
}

/** A real link, so the browser treats the download as the user's own action. */
function CsvLink({ label, filename, text }: { label: string; filename: string; text: string | null }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (text === null) {
      setUrl(undefined);
      return;
    }
    const next = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [text]);
  return (
    <a href={url} download={filename} aria-disabled={!url} className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 aria-disabled:opacity-50">
      <Download size={14} aria-hidden /> {label}
    </a>
  );
}

interface Props {
  results: Results | null;
  routes: RouteResult[]; // after filtering
  filters?: ReactNode;
  calculating: boolean;
  onRecalculate: () => void;
}

export default function SummaryView({ results, routes, filters, calculating, onRecalculate }: Props) {
  // Memoised so the charts are not rebuilt on every unrelated render.
  const key = routes.map((r) => r.unique_fk).join();
  const perRoute = useMemo(() => routes.map((r) => ({ name: r.unique_fk, actual: r.actual_nm, segmental: r.segmental_nm })), [results, key]);
  const perVessel = useMemo(() => byVessel(routes), [results, key]);

  if (!results) {
    return <Placeholder icon={ChartColumn} title="No results yet" text="Import telemetry and calculate distances to see KPIs, charts and the results table." />;
  }
  const sum = totals(routes);

  return (
    <div className="absolute inset-0 flex bg-panel text-sm">
      {filters && <aside aria-label="Result filters" className="w-64 shrink-0 overflow-y-auto border-r border-slate-200 p-3">{filters}</aside>}
      <div className="min-w-0 flex-1 space-y-3 overflow-auto p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-semibold">
            {results.mode} results <span className="font-normal text-slate-500">(Nm, times in UTC+7)</span>
          </h2>
          {(
            [
              ["Routes CSV", "routes", routesCsv],
              ["Legs CSV", "legs", legsCsv],
            ] as const
          ).map(([label, name, build]) => (
            <CsvLink key={name} label={label} filename={`${name}_${results.mode}.csv`} text={routes.length ? build(routes) : null} />
          ))}
        </div>

        {results.stale && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-warn bg-amber-50 p-3 text-amber-900">
            <span className="rounded-full bg-warn px-2 text-xs font-bold text-white">Stale</span>
            <span className="mr-auto">Data, locations or settings changed after this calculation.</span>
            <button onClick={onRecalculate} disabled={calculating} className="rounded-lg bg-action px-3 py-1 font-semibold text-white disabled:opacity-50">
              {calculating ? "Calculating..." : "Calculate again"}
            </button>
          </div>
        )}
        {results.warnings.length > 0 && (
          <ul aria-label="Calculation warnings" className="rounded-xl border border-warn bg-amber-50 p-3 text-xs text-amber-800">
            {results.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Card label="Routes" value={sum.routes.toLocaleString("en-US")} />
          <Card label="Total actual" value={fixed(sum.actual, 2)} unit="Nm" />
          <Card label="Total segmental" value={fixed(sum.segmental, 2)} unit="Nm" />
          <Card label="Total deviation" value={fixed(sum.deviation, 2)} unit="Nm" />
          <Card label="Average deviation" value={sum.averagePct === null ? "N/A" : `${fixed(sum.averagePct, 2)}%`} />
        </div>

        {routes.length > 0 && (
          <div className="grid gap-3 xl:grid-cols-2">
            <DistanceChart title="Actual vs segmental per route" items={perRoute} />
            <DistanceChart title="Actual vs segmental per vessel" items={perVessel} />
          </div>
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
    </div>
  );
}
