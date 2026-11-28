import { describe, expect, it } from "vitest";

import type { RouteResult } from "./api";
import { byVessel, legsCsv, routesCsv, totals } from "./summary";

const route = (vessel: string, actual: number, segmental: number, extra: Partial<RouteResult> = {}): RouteResult => ({
  unique_fk: `Route_${vessel}`, vessel, month: "2026-10", start_ts: 1790809200, end_ts: 1790971200, flags: [],
  actual_nm: actual, segmental_nm: segmental, deviation_nm: actual - segmental,
  deviation_pct: segmental ? ((actual - segmental) / segmental) * 100 : null,
  legs: [{ from: "P", to: "Q", start_ts: 1790809200, end_ts: 1790971200, actual_nm: actual, segmental_nm: segmental, deviation_nm: -0.00001, deviation_pct: null }],
  ...extra,
});

const routes = [route("A", 11, 10), route("A", 13, 10), route("B", 5, 0)];

describe("summary", () => {
  it("leaves N/A routes out of the average percentage only", () => {
    expect(totals(routes)).toEqual({ routes: 3, actual: 29, segmental: 20, deviation: 9, averagePct: 20 });
    expect(totals([]).averagePct).toBeNull();
    expect(totals([routes[2]]).averagePct).toBeNull();
  });

  it("groups by vessel", () => {
    expect(byVessel(routes).map((v) => [v.name, v.actual, v.segmental])).toEqual([["A", 24, 20], ["B", 5, 0]]);
  });

  it("writes Excel-safe route and leg CSV", () => {
    const text = routesCsv([route("=เรือ, 1", 5, 0, { flags: ["signal_gap"] })]);
    expect(text.startsWith("﻿unique_fk,VesselName")).toBe(true);
    expect(text).toContain('"\'=เรือ, 1"');
    expect(text).toContain("5,0,5,N/A,signal_gap");
    const legs = legsCsv([routes[0]]).split("\r\n");
    expect(legs[1]).toContain("Route_A,A,1,P,Q,");
    expect(legs[1].endsWith("11,10,0,N/A")).toBe(true);
  });
});
