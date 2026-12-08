import { describe, expect, it } from "vitest";

import type { RouteResult } from "./api";
import { average, avgDaily, extremes, monthly, rowsOf, years } from "./insight";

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
