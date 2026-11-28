import type { Distances, RouteResult } from "./api";
import { fixed } from "./format";
import { formatTime } from "./health";

export interface Totals {
  routes: number;
  actual: number;
  segmental: number;
  deviation: number;
  averagePct: number | null; // routes without a percentage are left out
}

export function totals(routes: RouteResult[]): Totals {
  const sum = (key: "actual_nm" | "segmental_nm" | "deviation_nm") => routes.reduce((n, r) => n + r[key], 0);
  const percents = routes.map((r) => r.deviation_pct).filter((p): p is number => p !== null);
  return {
    routes: routes.length,
    actual: sum("actual_nm"),
    segmental: sum("segmental_nm"),
    deviation: sum("deviation_nm"),
    averagePct: percents.length ? percents.reduce((a, b) => a + b, 0) / percents.length : null,
  };
}

export function byVessel(routes: RouteResult[]) {
  const groups = new Map<string, RouteResult[]>();
  routes.forEach((r) => groups.set(r.vessel, [...(groups.get(r.vessel) ?? []), r]));
  return [...groups].map(([name, list]) => ({ name, ...totals(list) }));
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

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: filename });
  link.click();
  // Revoking at once can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
