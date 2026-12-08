import { describe, expect, it } from "vitest";

import type { RouteResult } from "./api";
import { average, avgDaily, extremes, monthly, pickYears, rowsOf, scatterPoints, sortBars, topN, years } from "./insight";

const at = (time: string) => Date.parse(`${time}:00+07:00`) / 1000;
const row = (vessel: string, month: string, first: string, last: string, actual: number, segmental: number): RouteResult =>
  ({
    unique_fk: `${vessel}_${month}`, vessel, month, start_ts: at(first), end_ts: at(last), flags: [], legs: [],
    actual_nm: actual, segmental_nm: segmental, deviation_nm: actual - segmental, deviation_pct: ((actual - segmental) / segmental) * 100,
  }) as RouteResult;

const rows = rowsOf([
  row("TMS CHANA", "2026-04", "2026-04-01T05:00", "2026-04-10T20:00", 1463.434, 947.484), // Excel sheet row
  row("TMS CHANA", "2026-05", "2026-05-01T05:00", "2026-05-05T20:00", 120, 100),
  row("AESEN", "2026-04", "2026-04-02T05:00", "2026-04-03T20:00", 40, 20),
  row("AESEN", "2025-04", "2025-04-02T05:00", "2025-04-02T20:00", 30, 20),
]);

describe("insight rows", () => {
  it("follows the Excel columns: days = TODATE - FROMDATE + 1, daily values = value / days, % = diff / segmental", () => {
    expect(rows[0]).toMatchObject({ vessel: "TMS CHANA", year: 2026, month: 4, days: 10 });
    expect(rows[0].dailyActual).toBeCloseTo(146.34, 2);
    expect(rows[0].pct).toBeCloseTo(54.45, 2);
    expect(rows[0].dailyDiff).toBeCloseTo((1463.434 - 947.484) / 10, 6);
    expect(rows[3].days).toBe(1);
  });

  it("lists the years of the data, oldest first", () => {
    expect(years(rows)).toEqual([2025, 2026]);
    expect(years([])).toEqual([]);
  });

  it("averages the daily values of the rows, vessel by vessel (13)", () => {
    const out = avgDaily(rows.filter((r) => r.year === 2026));
    expect(out.map((v) => v.name)).toEqual(["AESEN", "TMS CHANA"]);
    expect(out[0]).toMatchObject({ actual: 20, segmental: 10 }); // 40/2 and 20/2
    expect(out[1].actual).toBeCloseTo((146.3434 + 24) / 2, 3); // mean of the rows, not total / total days
  });

  it("gives 12 monthly means, null for a month without data (14, 15)", () => {
    const line = monthly(rows.filter((r) => r.vessel === "TMS CHANA"), "pct");
    expect(line).toHaveLength(12);
    expect(line[3]).toBeCloseTo(54.45, 2);
    expect(line[4]).toBeCloseTo(20);
    expect([line[0], line[11]]).toEqual([null, null]);
    expect(average(line)).toBeCloseTo((54.45 + 20) / 2, 2);
    expect(average(monthly([], "pct"))).toBeNull();
  });

  it("finds the vessel at the maximum or minimum of each month (16)", () => {
    const april = rows.filter((r) => r.year === 2026);
    const top = extremes(april, "max");
    expect(top[3]).toMatchObject({ vessel: "AESEN" }); // 100% against 54.45%
    expect(top[3]!.value).toBeCloseTo(100);
    expect(extremes(april, "min")[3]).toMatchObject({ vessel: "TMS CHANA" });
    expect(top[4]).toMatchObject({ vessel: "TMS CHANA" });
    expect(top[0]).toBeNull();
  });
});

describe("insight charts helpers", () => {
  const bars = [{ name: "B", actual: 10, segmental: 9 }, { name: "A", actual: 20, segmental: 5 }, { name: "C", actual: 5, segmental: 4.5 }];
  it("sorts bars by name, actual, segmental or diff, both ways, without touching the input", () => {
    expect(sortBars(bars, "name", "asc").map((b) => b.name)).toEqual(["A", "B", "C"]);
    expect(sortBars(bars, "actual", "desc").map((b) => b.name)).toEqual(["A", "B", "C"]);
    expect(sortBars(bars, "segmental", "asc").map((b) => b.name)).toEqual(["C", "A", "B"]);
    expect(sortBars(bars, "diff", "desc").map((b) => b.name)).toEqual(["A", "B", "C"]); // 15, 1, 0.5
    expect(bars.map((b) => b.name)).toEqual(["B", "A", "C"]);
  });

  const scope = rows.filter((r) => r.year === 2026); // AESEN 100% / 40 Nm, TMS CHANA mean(54.45, 20) / 1583.434 Nm
  it("ranks vessels by average Diff %: lowest is good, highest needs improving, N limits, null is All", () => {
    const { good, worst } = topN(scope, 1);
    expect(good.map((e) => e.vessel)).toEqual(["TMS CHANA"]);
    expect(good[0].avgPct).toBeCloseTo((54.45 + 20) / 2, 1);
    expect(good[0].totalActual).toBeCloseTo(1463.434 + 120, 3);
    expect(worst.map((e) => e.vessel)).toEqual(["AESEN"]);
    expect(topN(scope, null).good).toHaveLength(2);
  });

  it("builds one scatter point per vessel: x total actual Nm, y average Diff %", () => {
    const pts = scatterPoints(scope);
    expect(pts.find((p) => p.vessel === "AESEN")).toMatchObject({ x: 40, y: 100 });
    expect(pts).toHaveLength(2);
  });

  it("allows at most 2 years", () => {
    expect(pickYears([2025, 2026], 2024, true)).toEqual([2025, 2026]);
    expect(pickYears([2025], 2026, true)).toEqual([2025, 2026]);
    expect(pickYears([2025, 2026], 2025, false)).toEqual([2026]);
  });
});
