import { ChartColumn, ChevronDown, ChevronRight, Download } from "lucide-react";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";

import DistanceChart from "../components/DistanceChart";
import type { Distances, Results, RouteResult } from "../lib/api";
import { fixed } from "../lib/format";
import { formatTime } from "../lib/health";
import { dayOf } from "../lib/playback";
import { byDate, DIVISORS, legsCsv, longEnough, routesCsv, totals, vesselAverages, vesselsCsv, type Divisor } from "../lib/summary";
import Placeholder from "./Placeholder";

const FLAGS: Record<string, string> = { signal_gap: "Signal gap > 2 h", single_visit: "Single visit" };
// Day mode gives thousands of routes; a taller chart than this exceeds the browser's canvas limit.
const CHART_ROUTES = 100;
// Rows drawn until asked for all of them.
const TABLE_ROWS = 100;
const NUMBER = "px-3 py-1.5 text-right font-mono tabular-nums";
const BOX = "overflow-x-auto rounded-xl border border-slate-200 bg-white";
const HEADING = "text-xs font-semibold tracking-wide text-slate-500 uppercase";

const HINTS = {
  routes: "Count of routes after the filters.",
  actual: "Actual (Nm) = geodesic sum from position to position along the route. Total = sum over the routes.",
  segmental: "Segmental (Nm) = geodesic sum between the centroids of consecutively visited locations. Total = sum over the routes.",
  deviation: "Deviation (Nm) = Actual - Segmental. Total = Total actual - Total segmental.",
  routePct: "Deviation % = Diff / Segmental x 100 per route. This is the mean of the routes' percentages; routes with Segmental 0 are left out.",
  days: "Days of the chosen divisor for this vessel. Days with a route = TODATE - FROMDATE + 1, the UTC+7 dates of the route's first and last position.",
  avgActual: "Total actual / Days (Nm/day). Across all vessels, Days is the sum of each vessel's Days.",
  avgSegmental: "Total segmental / Days (Nm/day). Across all vessels, Days is the sum of each vessel's Days.",
  avgDeviation: "Avg actual - Avg segmental (Nm/day).",
  avgPct: "Deviation % = Diff / Segmental x 100. With Days with a route: the mean of the routes' percentages. With other divisors: the mean of each counted day's percentage; a day without a route is 0%.",
  vessel: "VesselName of the imported telemetry.",
  route: "unique_fk of the route. Click to see its legs.",
  period: "Time of the first and last position of the route (UTC+7).",
};

const number = (value: number | null, decimals: number) => (value === null ? "N/A" : fixed(value, decimals));
const percent = (value: number | null) => (value === null ? "N/A" : `${fixed(value, 2)}%`);

function Deviation({ value, results }: { value: Distances; results: Results }) {
  const pct = value.deviation_pct;
  const colour = pct === null ? "" : pct > results.alert_pct ? "bg-alert/15 text-red-700" : pct > results.warn_pct ? "bg-warn/15 text-amber-700" : "";
  return (
    <>
      <td className={NUMBER}>{fixed(value.actual_nm, 3)}</td>
      <td className={NUMBER}>{fixed(value.segmental_nm, 3)}</td>
      <td className={NUMBER}>{fixed(value.deviation_nm, 3)}</td>
      <td className={NUMBER}>
        <span className={`rounded px-1 ${colour}`}>{percent(pct)}</span>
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
        route.legs.map((leg, i) => (
          <tr key={i} className="bg-slate-50 text-xs">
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

function Card({ label, value, unit, hint }: { label: string; value: string; unit?: string; hint: string }) {
  return (
    <div role="group" aria-label={label} title={hint} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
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
  colors: Map<string, string>; // per vessel
  divisor: Divisor;
  onDivisor: (divisor: Divisor) => void;
  minRouteNm: string; // used with the route-days divisor
  onMinRouteNm: (value: string) => void;
  calculating: boolean;
  onRecalculate: () => void;
}

export default function SummaryView({ results, routes: filtered, filters, colors, divisor, onDivisor, minRouteNm, onMinRouteNm, calculating, onRecalculate }: Props) {
  const [allRows, setAllRows] = useState(false);
  // Memoised: the charts are not rebuilt, nor thousands of CSV rows rewritten, on unrelated renders.
  // Everything below, charts and CSV included, sees only these.
  const routes = longEnough(filtered, divisor, Number(minRouteNm));
  const dropped = filtered.length - routes.length;
  const key = routes.map((r) => r.unique_fk).join();
  // Labelled by start date; grouped and coloured by vessel. `routes` holds only the ticked vessels and routes.
  const perRoute = useMemo(
    () =>
      [...routes]
        .sort((a, b) => a.vessel.localeCompare(b.vessel) || a.start_ts - b.start_ts)
        .slice(0, CHART_ROUTES)
        .map((r) => ({ name: r.day ?? dayOf(r.start_ts), actual: r.actual_nm, segmental: r.segmental_nm, color: colors.get(r.vessel) })),
    [results, key, [...colors].join()],
  );
  const averages = useMemo(() => vesselAverages(routes, divisor, results ?? {}), [results, key, divisor]);
  const perDate = useMemo(() => (results?.mode === "Day" || results?.mode === "Custom" ? byDate(routes) : []), [results, key]);
  const routeFiles = useMemo(() => (routes.length ? { routes: routesCsv(routes), legs: legsCsv(routes) } : null), [results, key]);

  if (!results) {
    return <Placeholder icon={ChartColumn} title="No results yet" text="Import telemetry and calculate distances to see KPIs, charts and the results table." />;
  }
  const sum = totals(routes);
  const { rows, all } = averages;

  return (
    <div className="absolute inset-0 flex bg-panel text-sm">
      {filters && <aside aria-label="Result filters" className="flex w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200 p-3">{filters}</aside>}
      <div className="min-w-0 flex-1 overflow-auto">
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
          <div className="mr-auto">
            <h2 className="text-base font-semibold">{results.mode} results</h2>
            <p className="text-xs text-slate-500">Distances in Nm, times in UTC+7</p>
          </div>
          {(
            [
              ["Vessels CSV", "vessels", routes.length ? vesselsCsv(averages, divisor) : null],
              ["Routes CSV", "routes", routeFiles?.routes ?? null],
              ["Legs CSV", "legs", routeFiles?.legs ?? null],
            ] as const
          ).map(([label, name, text]) => (
            <CsvLink key={name} label={label} filename={`${name}_${results.mode}.csv`} text={text} />
          ))}
        </div>

        <div className="space-y-5 p-4">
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
            <ul aria-label="Calculation warnings" className="max-h-24 overflow-y-auto rounded-xl border border-warn bg-amber-50 p-3 text-xs text-amber-800">
              {results.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}

          <section aria-label="Totals" className="space-y-2">
            <h3 className={HEADING}>Totals</h3>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Card label="Routes" value={sum.routes.toLocaleString("en-US")} hint={HINTS.routes} />
              <Card label="Total actual" value={fixed(sum.actual, 2)} unit="Nm" hint={HINTS.actual} />
              <Card label="Total segmental" value={fixed(sum.segmental, 2)} unit="Nm" hint={HINTS.segmental} />
              <Card label="Total deviation" value={fixed(sum.deviation, 2)} unit="Nm" hint={HINTS.deviation} />
              <Card label="Mean route deviation" value={percent(sum.averagePct)} hint={HINTS.routePct} />
            </div>
          </section>

          <section aria-label="Daily averages" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={HEADING}>Daily averages, per vessel-day</h3>
              {divisor === "route" && (
                <label className="ml-auto flex items-center gap-2 text-xs text-slate-600">
                  Minimum route distance (Nm)
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={minRouteNm}
                    onChange={(e) => onMinRouteNm(e.target.value)}
                    className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1"
                  />
                </label>
              )}
              <label className="flex items-center gap-2 text-xs text-slate-600">
                Per day divisor
                <select value={divisor} onChange={(e) => onDivisor(e.target.value as Divisor)} className="rounded-md border border-slate-300 bg-white px-2 py-1">
                  {Object.entries(DIVISORS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
            </div>
            {dropped > 0 && <p className="text-xs text-amber-700">{dropped.toLocaleString("en-US")} route(s) under {minRouteNm} Nm left out.</p>}
            {divisor === "data" && !results.data_days && <p className="text-xs text-amber-700">These results have no data dates. Calculate again to use this divisor.</p>}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Card label="Average actual" value={number(all.avgActual, 2)} unit="Nm/day" hint={HINTS.avgActual} />
              <Card label="Average segmental" value={number(all.avgSegmental, 2)} unit="Nm/day" hint={HINTS.avgSegmental} />
              <Card label="Average deviation" value={number(all.avgDeviation, 2)} unit="Nm/day" hint={HINTS.avgDeviation} />
              <Card label="Average deviation %" value={percent(all.avgPct)} hint={HINTS.avgPct} />
            </div>
          </section>

          {routes.length > 0 && (
            <>
              <div className={BOX}>
                <table aria-label="Vessel averages" className="w-full text-left">
                  <thead className="bg-slate-100 text-xs">
                    <tr>
                      <th title={HINTS.vessel} className="px-3 py-2">Vessel</th>
                      {([["Routes", "routes"], ["Days", "days"], ["Total actual", "actual"], ["Total segmental", "segmental"], ["Total deviation", "deviation"], ["Avg actual / day", "avgActual"], ["Avg segmental / day", "avgSegmental"], ["Avg deviation / day", "avgDeviation"], ["Avg deviation %", "avgPct"]] as const).map(([name, hint]) => (
                        <th key={name} title={HINTS[hint]} className="px-3 py-2 text-right">{name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => (
                      <tr key={row.name}>
                        <td className="px-3 py-1.5 font-medium">{row.name}</td>
                        <td className={NUMBER}>{row.routes}</td>
                        <td className={NUMBER}>{row.days ?? "N/A"}</td>
                        {[row.actual, row.segmental, row.deviation, row.avgActual, row.avgSegmental, row.avgDeviation].map((value, i) => (
                          <td key={i} className={NUMBER}>{number(value, 3)}</td>
                        ))}
                        <td className={NUMBER}>{percent(row.avgPct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {perDate.length > 0 && <DistanceChart title="Actual vs segmental by date" items={perDate} dates />}
              <div className="grid gap-3 xl:grid-cols-2">
                <div>
                <ul aria-label="Vessel colours" className="mb-1 flex flex-wrap gap-3 text-xs">
                  {[...new Set(routes.map((r) => r.vessel))].map((v) => (
                    <li key={v} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: colors.get(v) }} aria-hidden />{v}</li>
                  ))}
                </ul>
                <DistanceChart
                  title={`Actual vs segmental per route${routes.length > CHART_ROUTES ? `, first ${CHART_ROUTES} of ${routes.length.toLocaleString("en-US")}` : ""}`}
                  items={perRoute}
                  sortable
                />
                </div>
                <DistanceChart title="Actual vs segmental per vessel" items={rows} sortable />
              </div>
            </>
          )}

          <div className={BOX}>
            <table aria-label="Route results" className="w-full text-left">
              <thead className="bg-slate-100 text-xs">
                <tr>
                  <th title={HINTS.route} className="px-3 py-2">Route</th>
                  <th title={HINTS.period} className="px-3 py-2">Start → End</th>
                  {([["Actual", "actual"], ["Segmental", "segmental"], ["Deviation", "deviation"], ["Deviation %", "routePct"]] as const).map(([name, hint]) => (
                    <th key={name} title={HINTS[hint]} className="px-3 py-2 text-right">{name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(allRows ? routes : routes.slice(0, TABLE_ROWS)).map((route) => (
                  <RouteRows key={route.unique_fk} route={route} results={results} />
                ))}
              </tbody>
            </table>
            {routes.length === 0 && <p className="p-4 text-center text-slate-500">No routes to show.</p>}
            {routes.length > TABLE_ROWS && (
              <button onClick={() => setAllRows(!allRows)} className="w-full border-t border-slate-200 p-2 text-xs font-medium text-action">
                {allRows ? `Show first ${TABLE_ROWS} rows` : `Show all ${routes.length.toLocaleString("en-US")} rows`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
