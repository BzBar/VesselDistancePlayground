import { Lightbulb } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import DistanceChart from "../components/DistanceChart";
import LineChart, { type Series } from "../components/LineChart";
import ScatterChart from "../components/ScatterChart";
import { fetchInsight } from "../lib/api";
import { average, avgDaily, extremes, MONTHS, monthly, pickYears, rowsOf, scatterPoints, topN, years, type Field, type Row } from "../lib/insight";
import Placeholder from "./Placeholder";

const YEAR_COLORS = ["#0284c7", "#ea580c", "#16a34a", "#7c3aed", "#db2777", "#ca8a04"];
const BOX = "space-y-2 rounded-xl border border-slate-200 bg-white p-3";
const HEADING = "text-sm font-semibold";
const CELL = "px-3 py-1 text-right font-mono tabular-nums";

const fixed2 = (value: number | null, unit: string) => (value === null ? "No data" : `${value.toFixed(2)}${unit === "%" ? "%" : ""}`);

/** Lines over Jan to Dec, a dashed average line for each, and the values below. */
function MonthChart({ title, note, unit, series }: { title: string; note: string; unit: string; series: Series[] }) {
  return (
    <section className={BOX} aria-label={title}>
      <h3 className={HEADING}>{title} ({unit})</h3>
      <p className="text-xs text-slate-500">{note}</p>
      {series.length === 0 ? (
        <p className="p-4 text-center text-slate-500">No data for this selection.</p>
      ) : (
        <>
          <LineChart title={title} unit={unit} series={series} />
          <div className="overflow-x-auto">
            <table aria-label={`${title} values`} className="w-full text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="px-3 py-1 text-left">Month</th>
                  {series.map((s) => <th key={s.name} className="px-3 py-1 text-right">{s.name}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MONTHS.map((month, i) => (
                  <tr key={month}>
                    <td className="px-3 py-1">{month}</td>
                    {series.map((s) => <td key={s.name} className={CELL}>{fixed2(s.values[i], unit)}</td>)}
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="px-3 py-1">Average</td>
                  {series.map((s) => <td key={s.name} className={CELL}>{fixed2(average(s.values), unit)}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

interface Props {
  colors: Map<string, string>;
  refresh: unknown; // a new value whenever data or polygons were reloaded
}

export default function InsightView({ colors, refresh }: Props) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState(false);
  const [off, setOff] = useState<Set<string>>(new Set()); // unticked vessels
  const [year, setYear] = useState<number>();
  const [offMonths, setOffMonths] = useState<Set<number>>(new Set()); // unticked months, like the sidebar filter
  const [pickedYears, setPickedYears] = useState<number[]>();
  const [topCount, setTopCount] = useState<number | null>(5);
  const [mode, setMode] = useState<"max" | "min">("max");

  useEffect(() => {
    let stale = false;
    setError(false);
    fetchInsight().then(
      (routes) => !stale && setRows(rowsOf(routes)),
      () => !stale && (setRows(null), setError(true)),
    );
    return () => {
      stale = true;
    };
  }, [refresh]);

  const vessels = useMemo(() => [...new Set((rows ?? []).map((r) => r.vessel))].sort(), [rows]);
  const available = useMemo(() => years(rows ?? []), [rows]);
  const current = year !== undefined && available.includes(year) ? year : available.at(-1);
  const ticked = (rows ?? []).filter((r) => !off.has(r.vessel));
  const inMonths = ticked.filter((r) => !offMonths.has(r.month));
  const inYear = inMonths.filter((r) => r.year === current);
  const inYearAllMonths = ticked.filter((r) => r.year === current); // the month charts show every month
  const compared = (pickedYears ?? available.slice(-2)).filter((y) => available.includes(y));

  if (error) return <Placeholder icon={Lightbulb} title="Insight is not available" text="The monthly rows could not be calculated. Check that locations do not overlap in Admin, then try again." />;
  if (rows === null) return <Placeholder icon={Lightbulb} title="Loading insight" text="Calculating monthly rows..." />;
  if (rows.length === 0) return <Placeholder icon={Lightbulb} title="No monthly data yet" text="Import telemetry and add location polygons to see monthly insight." />;

  const perVessel = (field: Field, source: Row[] = inYearAllMonths): Series[] =>
    vessels.flatMap((v) => {
      const values = monthly(source.filter((r) => r.vessel === v), field);
      return values.some((x) => x !== null) ? [{ name: v, color: colors.get(v) ?? "#0284c7", values }] : [];
    });
  const perYear: Series[] = available.flatMap((y, i) => {
    if (!compared.includes(y)) return [];
    const values = monthly(ticked.filter((r) => r.year === y), "dailyDiff");
    return values.some((x) => x !== null) ? [{ name: String(y), color: YEAR_COLORS[i % YEAR_COLORS.length], values }] : [];
  });
  const perYearPct: Series[] = perYear.map((s) => ({ ...s, values: monthly(ticked.filter((r) => r.year === Number(s.name)), "pct") }));
  const top = extremes(inYearAllMonths, mode);
  const daily = avgDaily(inYear).map((v) => ({ ...v, color: colors.get(v.name) }));
  const { good, worst } = topN(inYear, topCount);
  const points = scatterPoints(inYear).map((p) => ({ ...p, color: colors.get(p.vessel) ?? "#0284c7" }));
  const label = mode === "max" ? "Maximum" : "Minimum";

  return (
    <div className="absolute inset-0 overflow-auto bg-panel p-4 text-sm">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className={`${BOX} flex flex-wrap items-start gap-x-6 gap-y-2`}>
          <fieldset className="min-w-0 flex-1">
            <legend className="mb-1 text-xs font-semibold text-slate-500 uppercase">Vessels</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {vessels.map((v) => (
                <label key={v} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={!off.has(v)}
                    onChange={(e) => setOff((o) => { const next = new Set(o); if (e.target.checked) next.delete(v); else next.add(v); return next; })}
                  />
                  <span className="size-2 rounded-full" style={{ background: colors.get(v) }} aria-hidden />
                  {v}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-xs">
            Year
            <select value={current} onChange={(e) => setYear(Number(e.target.value))} className="rounded-md border border-slate-300 bg-white px-2 py-1">
              {available.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <fieldset className="flex flex-wrap items-center gap-x-3 text-xs">
            <legend className="mb-1 text-xs font-semibold text-slate-500 uppercase">Compare years (max 2)</legend>
            {available.map((y) => (
              <label key={y} className="flex items-center gap-1">
                <input type="checkbox" checked={compared.includes(y)} disabled={!compared.includes(y) && compared.length >= 2} onChange={(e) => setPickedYears(pickYears(compared, y, e.target.checked))} />
                {y}
              </label>
            ))}
          </fieldset>
          <p className="basis-full text-xs text-slate-500">
            One row per vessel per month (Month mode). Days = TODATE - FROMDATE + 1. Daily value = value / Days. Deviation % = Diff / Segmental x 100. Several rows are averaged as a PivotTable Average does.
          </p>
        </div>

        <section className={BOX} aria-label="Average daily distance by vessel">
          <h3 className={HEADING}>Average daily distance by vessel ({current})</h3>
          <fieldset className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            <legend className="sr-only">Months</legend>
            <label className="flex items-center gap-1 font-medium">
              <input type="checkbox" aria-label="All months" checked={offMonths.size === 0} onChange={(e) => setOffMonths(e.target.checked ? new Set() : new Set(MONTHS.map((_, i) => i + 1)))} />
              All
            </label>
            {MONTHS.map((m, i) => (
              <label key={m} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={!offMonths.has(i + 1)}
                  onChange={(e) => setOffMonths((p) => { const next = new Set(p); if (e.target.checked) next.delete(i + 1); else next.add(i + 1); return next; })}
                />
                {m}
              </label>
            ))}
          </fieldset>
          {daily.length === 0 ? <p className="p-4 text-center text-slate-500">No data for this selection.</p> : <DistanceChart title="Avg daily actual vs segmental" unit="Nm/day" items={daily} vertical sortable />}
        </section>

        <MonthChart title={`Daily difference by month, absolute, ${current}`} unit="Nm/day" note="Daily_Diff_Nm = (Actual - Segmental) / Days. One line per ticked vessel; dashed = the vessel's average over its months." series={perVessel("dailyDiff")} />
        <MonthChart title={`Daily difference by month, relative, ${current}`} unit="%" note="Diff % = (Actual - Segmental) / Segmental x 100. Dashed = the vessel's average over its months." series={perVessel("pct")} />
        <MonthChart title="Year comparison, absolute" unit="Nm/day" note="Mean of the ticked vessels' Daily_Diff_Nm per month, one line per year with data; dashed = the year's average." series={perYear} />
        <MonthChart title="Year comparison, relative" unit="%" note="Mean of the ticked vessels' Diff % per month, one line per year with data; dashed = the year's average." series={perYearPct} />

        <section className={BOX} aria-label="Top vessels">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className={`${HEADING} mr-auto`}>Top vessels by average Diff % ({current})</h3>
            <label className="flex items-center gap-2 text-xs">
              Top N
              <select value={topCount ?? "all"} onChange={(e) => setTopCount(e.target.value === "all" ? null : Number(e.target.value))} className="rounded-md border border-slate-300 bg-white px-2 py-1">
                {[3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                <option value="all">All</option>
              </select>
            </label>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {([["Good Performance", good], ["Need to Improve", worst]] as const).map(([name, list]) => (
              <div key={name} className="overflow-x-auto">
                <table aria-label={name} className="w-full text-xs">
                  <caption className="mb-1 text-left font-semibold">{name}</caption>
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="px-3 py-1 text-left">Rank</th>
                      <th className="px-3 py-1 text-left">Vessel</th>
                      <th className="px-3 py-1 text-right">Avg Diff %</th>
                      <th className="px-3 py-1 text-right">Total Actual Nm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {list.length === 0 && <tr><td colSpan={4} className="p-3 text-center text-slate-500">No data for this selection.</td></tr>}
                    {list.map((e, i) => (
                      <tr key={e.vessel}>
                        <td className="px-3 py-1">{i + 1}</td>
                        <td className="px-3 py-1"><span className="mr-1 inline-block size-2 rounded-full" style={{ background: colors.get(e.vessel) }} aria-hidden />{e.vessel}</td>
                        <td className={CELL}>{e.avgPct.toFixed(2)}%</td>
                        <td className={CELL}>{e.totalActual.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </section>

        <section className={BOX} aria-label="Normalize view">
          <h3 className={HEADING}>Normalize view: total actual distance against average Diff % ({current})</h3>
          <p className="text-xs text-slate-500">One point per ticked vessel, in the ticked months. The Top vessels tables list the same values.</p>
          {points.length === 0 ? <p className="p-4 text-center text-slate-500">No data for this selection.</p> : <ScatterChart title="Normalize view" points={points} />}
        </section>

        <section className={BOX} aria-label="Maximum and minimum analysis">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className={`${HEADING} mr-auto`}>Max/Min analysis of monthly average deviation ({current})</h3>
            <div role="group" aria-label="Mode" className="flex overflow-hidden rounded-lg border border-slate-300 text-xs">
              {(["max", "min"] as const).map((m) => (
                <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`px-3 py-1 ${mode === m ? "bg-action text-white" : "bg-white"}`}>
                  {m === "max" ? "Maximum" : "Minimum"}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-slate-500">Each ticked vessel is a line of its monthly Diff %; dashed = its average. The table shows the {label.toLowerCase()} per month and its vessel.</p>
          {perVessel("pct").length === 0 ? (
            <p className="p-4 text-center text-slate-500">No data for this selection.</p>
          ) : (
            <>
              <LineChart
                title="Monthly deviation by vessel"
                unit="%"
                series={perVessel("pct")}
              />
              <div className="overflow-x-auto">
                <table aria-label={`${label} by month`} className="w-full text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="px-3 py-1 text-left">Item</th>
                      {MONTHS.map((m) => <th key={m} className="px-2 py-1 text-right">{m}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="px-3 py-1 font-medium">{mode === "max" ? "Max" : "Min"} of Diff %</td>
                      {top.map((t, i) => <td key={i} className={CELL}>{t ? `${t.value.toFixed(2)}%` : "No data"}</td>)}
                    </tr>
                    <tr>
                      <td className="px-3 py-1 font-medium">Vessel</td>
                      {top.map((t, i) => <td key={i} className="px-2 py-1 text-right">{t ? t.vessel : "No data"}</td>)}
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
