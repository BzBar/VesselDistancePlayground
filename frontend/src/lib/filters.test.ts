import { describe, expect, it } from "vitest";

import type { Dataset } from "./api";
import { NO_FILTERS, visibleIds } from "./filters";

// 2026-10-01 06:00 to 2026-10-03 03:00 (UTC+7)
const base = { start_ts: 1790809200, end_ts: 1790971200 };
const datasets = [
  { ...base, id: 1, vessel: "A" },
  { ...base, id: 2, vessel: "B" },
] as Dataset[];
const show = (filters: Partial<typeof NO_FILTERS>) => [...visibleIds(datasets, { ...NO_FILTERS, ...filters })];

describe("filters", () => {
  it("shows everything by default", () => expect(show({})).toEqual([1, 2]));
  it("hides unselected vessels", () => expect(show({ hidden: new Set(["A"]) })).toEqual([2]));
  it("keeps a whole route that overlaps the range", () => {
    expect(show({ from: "2026-10-03" })).toEqual([1, 2]);
    expect(show({ to: "2026-10-01" })).toEqual([1, 2]);
    expect(show({ from: "2026-10-02", to: "2026-10-02" })).toEqual([1, 2]);
  });
  it("hides routes outside the range, using UTC+7 dates", () => {
    expect(show({ from: "2026-10-04" })).toEqual([]);
    expect(show({ to: "2026-09-30" })).toEqual([]);
  });
});
