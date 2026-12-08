import { describe, expect, it } from "vitest";

import type { Dataset, RouteResult } from "./api";
import { NO_FILTERS, visibleIds, visibleRoutes } from "./filters";

// 2026-10-01 06:00 to 2026-10-03 03:00 (UTC+7)
const base = { start_ts: 1790809200, end_ts: 1790971200 };
const datasets = [
  { ...base, id: 1, vessel: "A" },
  { ...base, id: 2, vessel: "B" },
] as Dataset[];
const show = (filters: Partial<typeof NO_FILTERS>) => [...visibleIds(datasets, { ...NO_FILTERS, ...filters })];

describe("filters", () => {
  it("shows everything by default", () => expect(show({})).toEqual([1, 2]));
  it("shows every route except the unticked ones", () => {
    const routes = [{ ...base, unique_fk: "R1", vessel: "A" }, { ...base, unique_fk: "R2", vessel: "A" }] as RouteResult[];
    const names = (unticked: string[]) => visibleRoutes(routes, { ...NO_FILTERS, unticked: new Set(unticked) }).map((r) => r.unique_fk);
    expect([names([]), names(["R1"]), names(["R1", "R2"])]).toEqual([["R1", "R2"], ["R2"], []]);
  });
  it("hides unselected vessels", () => expect(show({ hidden: new Set(["A"]) })).toEqual([2]));
  it("keeps a whole route that overlaps the range", () => {
    expect(show({ from: "2026-10-03" })).toEqual([1, 2]);
    expect(show({ to: "2026-10-01" })).toEqual([1, 2]);
    expect(show({ from: "2026-10-02", to: "2026-10-02" })).toEqual([1, 2]);
  });
  it("keeps spans touching a ticked month, together with the date range; no month ticked shows nothing", () => {
    const off = (...months: number[]) => new Set(months);
    const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    expect(show({ offMonths: off(9, 11) })).toEqual([1, 2]);
    expect(show({ offMonths: off(10) })).toEqual([]);
    expect(show({ offMonths: off(...all) })).toEqual([]);
    expect(show({ offMonths: off(9), to: "2026-09-30" })).toEqual([]);
  });
  it("hides routes outside the range, using UTC+7 dates", () => {
    expect(show({ from: "2026-10-04" })).toEqual([]);
    expect(show({ to: "2026-09-30" })).toEqual([]);
  });
});
