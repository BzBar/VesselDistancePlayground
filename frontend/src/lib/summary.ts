import type { Distances, Results, RouteResult } from "./api";
import { fixed } from "./format";
import { formatTime } from "./health";
import { addDays, dayOf } from "./playback";

export interface Totals {
  routes: number;
  actual: number;
  segmental: number;
  deviation: number;
  averagePct: number | null; // routes without a percentage are left out
}

export function totals(routes: RouteResult[]): Totals {
  const sum = (key: "actual_nm" | "segmental_nm" | "deviation_nm") => routes.reduce((n, r) => n + r[key], 0);
  const percents = rowPercents(routes);
  return {
    routes: routes.length,
    actual: sum("actual_nm"),
    segmental: sum("segmental_nm"),
    deviation: sum("deviation_nm"),
    averagePct: percents.length ? percents.reduce((a, b) => a + b, 0) / percents.length : null,
  };
}

function groupByVessel(routes: RouteResult[]) {
  const groups = new Map<string, RouteResult[]>();
  routes.forEach((r) => {
    const key = r.vessel.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  });
  return [...groups.values()];
}

export const byVessel = (routes: RouteResult[]) => groupByVessel(routes).map((list) => ({ name: list[0].vessel, ...totals(list) }));

export const DIVISORS = {
  route: "Days with a route",
  data: "Days with position data",
  calendar: "All calendar days",
};
export type Divisor = keyof typeof DIVISORS;
type DayInfo = Pick<Results, "data_days" | "params">;

/** The UTC+7 dates a route covers. A Day or Custom window counts as its own date, even overnight. */
function routeDays(route: RouteResult): string[] {
  if (route.day) return [route.day];
  const days = [];
  for (let day = dayOf(route.start_ts), last = dayOf(route.end_ts); day <= last; day = addDays(day, 1)) days.push(day);
  return days;
}

const monthDays = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
};

/** Routes under the minimum actual distance are left out, for the route-days divisor only. */
export const longEnough = (routes: RouteResult[], divisor: Divisor, minNm: number) =>
  divisor === "route" && minNm > 0 ? routes.filter((r) => r.actual_nm >= minNm) : routes;

/** The dates in one vessel's divisor, or null when the results carry no data dates. */
function divisorDays(routes: RouteResult[], divisor: Divisor, { data_days, params }: DayInfo): string[] | null {
  const covered = new Set(routes.flatMap(routeDays));
  if (divisor === "route") return [...covered];
  const months = new Set([...covered].map((day) => day.slice(0, 7)));
  let days: string[];
  if (divisor === "data") {
    const dates = data_days?.[routes[0].vessel.toLowerCase()];
    if (!dates) return null;
    days = dates.filter((day) => months.has(day.slice(0, 7)));
  } else {
    days = [...months].flatMap(monthDays);
  }
  return days.filter((day) => (!params?.from_date || day >= params.from_date) && (!params?.to_date || day <= params.to_date));
}

/** One vessel's deviation percentage of each counted day. A route's distances are
    shared equally by the days it covers; a divisor day without a route is 0%. */
function dailyPercents(routes: RouteResult[], days: string[]): number[] {
  const sums = new Map<string, { actual: number; segmental: number } | null>(days.map((day) => [day, null]));
  routes.forEach((r) => {
    const covered = routeDays(r);
    covered.forEach((day) => {
      const sum = sums.get(day) ?? { actual: 0, segmental: 0 };
      sum.actual += r.actual_nm / covered.length;
      sum.segmental += r.segmental_nm / covered.length;
      sums.set(day, sum);
    });
  });
  // A day with routes but no segmental distance has no percentage.
  return [...sums.values()].flatMap((sum) => (!sum ? [0] : sum.segmental > 1e-9 ? [((sum.actual - sum.segmental) / sum.segmental) * 100] : []));
}

const rowPercents = (routes: RouteResult[]) => routes.map((r) => r.deviation_pct).filter((p): p is number => p !== null);

function withAverages(sum: Totals, days: number | null, percents: number[]) {
  const avgActual = days ? sum.actual / days : null;
  const avgSegmental = days ? sum.segmental / days : null;
  return {
    ...sum,
    days,
    avgActual,
    avgSegmental,
    avgDeviation: days ? avgActual! - avgSegmental! : null,
    avgPct: days && percents.length ? percents.reduce((a, b) => a + b, 0) / percents.length : null,
  };
}

/** Per-day averages per vessel, and overall per vessel-day. */
export function vesselAverages(routes: RouteResult[], divisor: Divisor, info: DayInfo) {
  const percents: number[] = [];
  const rows = groupByVessel(routes).map((list) => {
    const days = divisorDays(list, divisor, info);
    // Days with a route: the Excel average of the rows' own percentages. The other divisors stay per day.
    const own = !days ? [] : divisor === "route" ? rowPercents(list) : dailyPercents(list, days);
    own.forEach((p) => percents.push(p));
    return { name: list[0].vessel, ...withAverages(totals(list), days?.length ?? null, own) };
  });
  const days = rows.some((r) => r.days === null) || (divisor === "data" && !info.data_days) ? null : rows.reduce((n, r) => n + r.days!, 0);
  return { rows, all: withAverages(totals(routes), days, percents) };
}
export type Averages = ReturnType<typeof vesselAverages>;

/** Total distances per window or departure date, oldest first. */
export function byDate(routes: RouteResult[]) {
  const dates = new Map<string, { name: string; actual: number; segmental: number }>();
  routes.forEach((r) => {
    const name = r.day ?? dayOf(r.start_ts);
    const sum = dates.get(name) ?? { name, actual: 0, segmental: 0 };
    sum.actual += r.actual_nm;
    sum.segmental += r.segmental_nm;
    dates.set(name, sum);
  });
  return [...dates.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function cell(value: string | number): string {
  let text = String(value);
  // Excel would run text starting with these as a formula. Numbers are written as numbers.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** With a BOM so Excel reads Thai text. */
const csv = (rows: (string | number)[][]) => "﻿" + rows.map((r) => r.map(cell).join(",") + "\r\n").join("");

const numbers = (d: Distances) => [
  Number(fixed(d.actual_nm, 3)),
  Number(fixed(d.segmental_nm, 3)),
  Number(fixed(d.deviation_nm, 3)),
  d.deviation_pct === null ? "N/A" : Number(fixed(d.deviation_pct, 2)),
];

const NUMBER_HEADINGS = ["Actual (Nm)", "Segmental (Nm)", "Deviation (Nm)", "Deviation (%)"];

export const routesCsv = (routes: RouteResult[]) =>
  csv([
    ["unique_fk", "VesselName", "Month", "Start (UTC+7)", "End (UTC+7)", ...NUMBER_HEADINGS, "Flags"],
    ...routes.map((r) => [r.unique_fk, r.vessel, r.month, formatTime(r.start_ts), formatTime(r.end_ts), ...numbers(r), r.flags.join(" ")]),
  ]);

export const legsCsv = (routes: RouteResult[]) =>
  csv([
    ["unique_fk", "VesselName", "Leg", "From", "To", "Start (UTC+7)", "End (UTC+7)", ...NUMBER_HEADINGS],
    ...routes.flatMap((r) =>
      r.legs.map((leg, i) => [r.unique_fk, r.vessel, i + 1, leg.from, leg.to, formatTime(leg.start_ts), formatTime(leg.end_ts), ...numbers(leg)]),
    ),
  ]);

const rounded = (value: number | null, decimals: number) => (value === null ? "N/A" : Number(fixed(value, decimals)));

export const vesselsCsv = ({ rows, all }: Averages, divisor: Divisor) =>
  csv([
    ["VesselName", "Day divisor", "Routes", "Days", "Total actual (Nm)", "Total segmental (Nm)", "Total deviation (Nm)",
      "Average actual (Nm/day)", "Average segmental (Nm/day)", "Average deviation (Nm/day)", "Average deviation (%)", "Mean route deviation (%)"],
    ...[...rows, { name: "All vessels", ...all }].map((r) => [
      r.name, DIVISORS[divisor], r.routes, r.days ?? "N/A",
      rounded(r.actual, 3), rounded(r.segmental, 3), rounded(r.deviation, 3),
      rounded(r.avgActual, 3), rounded(r.avgSegmental, 3), rounded(r.avgDeviation, 3), rounded(r.avgPct, 2), rounded(r.averagePct, 2),
    ]),
  ]);
