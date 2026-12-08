import type { RouteResult } from "./api";
import { DAY_SECONDS, dayOf, dayStart } from "./playback";

/** One vessel-month, with the Excel columns: Days = TODATE - FROMDATE + 1 (UTC+7), Daily_X = X / Days. */
export interface Row {
  vessel: string;
  year: number;
  month: number; // 1 to 12
  days: number;
  dailyActual: number;
  dailySegmental: number;
  dailyDiff: number;
  pct: number | null; // Diff / Segmental x 100
}
export type Field = "dailyActual" | "dailySegmental" | "dailyDiff" | "pct";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const rowsOf = (routes: RouteResult[]): Row[] =>
  routes.map((r) => {
    const days = Math.round((dayStart(dayOf(r.end_ts)) - dayStart(dayOf(r.start_ts))) / DAY_SECONDS) + 1;
    const [year, month] = r.month.split("-").map(Number);
    return {
      vessel: r.vessel, year, month, days, pct: r.deviation_pct,
      dailyActual: r.actual_nm / days, dailySegmental: r.segmental_nm / days, dailyDiff: r.deviation_nm / days,
    };
  });

export const years = (rows: Row[]) => [...new Set(rows.map((r) => r.year))].sort((a, b) => a - b);

/** Empty values are left out, like a PivotTable Average. */
export function average(values: (number | null)[]): number | null {
  const found = values.filter((v): v is number => v !== null);
  return found.length ? found.reduce((a, b) => a + b, 0) / found.length : null;
}

/** Mean of each vessel's rows. A vessel's daily value is the mean of its rows' daily values. */
export function avgDaily(rows: Row[]) {
  const names = [...new Set(rows.map((r) => r.vessel))].sort();
  return names.map((name) => {
    const own = rows.filter((r) => r.vessel === name);
    return { name, actual: average(own.map((r) => r.dailyActual))!, segmental: average(own.map((r) => r.dailySegmental))! };
  });
}

/** January to December: the mean of the rows of each month, or null without rows. */
export const monthly = (rows: Row[], field: Field): (number | null)[] =>
  MONTHS.map((_, i) => average(rows.filter((r) => r.month === i + 1).map((r) => r[field])));

/** January to December: the highest or lowest vessel percentage of each month and its vessel. */
export const extremes = (rows: Row[], mode: "max" | "min") =>
  MONTHS.map((_, i) => {
    const found = rows.filter((r) => r.month === i + 1 && r.pct !== null);
    if (!found.length) return null;
    const pick = found.reduce((a, b) => ((mode === "max" ? b.pct! > a.pct! : b.pct! < a.pct!) ? b : a));
    return { value: pick.pct!, vessel: pick.vessel };
  });
