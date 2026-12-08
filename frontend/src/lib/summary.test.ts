import { describe, expect, it } from "vitest";

import type { RouteResult } from "./api";
import { byDate, byVessel, legsCsv, longEnough, routesCsv, totals, vesselAverages, vesselsCsv } from "./summary";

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

const at = (time: string) => Date.parse(`2026-${time}:00+07:00`) / 1000;
const span = (vessel: string, from: string, to: string, actual: number, segmental: number, day?: string) =>
  route(vessel, actual, segmental, { start_ts: at(from), end_ts: at(to), day });

describe("daily averages", () => {
  // A: two trips sharing 2 Oct, so three days (1-3 Oct). B: one day.
  const trips = [
    span("A", "10-01T06:00", "10-02T05:00", 40, 30),
    span("A", "10-02T08:00", "10-03T01:00", 20, 15),
    span("B", "10-05T01:00", "10-05T02:00", 5, 0),
  ];
  const info = { data_days: { a: ["2026-09-30", "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-09"], b: ["2026-10-05", "2026-10-06"] } };

  it("divides by the distinct vessel dates the routes cover", () => {
    const { rows, all } = vesselAverages(trips, "route", info);
    expect(rows[0]).toMatchObject({ name: "A", routes: 2, days: 3, avgActual: 20, avgSegmental: 15, avgDeviation: 5 });
    expect(rows[0].avgPct).toBeCloseTo(33.333, 2); // 33.33 and 33.33
    expect(rows[1]).toMatchObject({ name: "B", days: 1, avgActual: 5, avgSegmental: 0, avgDeviation: 5, avgPct: null });
    expect(all).toMatchObject({ days: 4, avgActual: 16.25, avgSegmental: 11.25, avgDeviation: 5 });
  });

  it("divides by data days or calendar days of the routes' months", () => {
    expect(vesselAverages(trips, "data", info).rows.map((r) => r.days)).toEqual([4, 2]);
    expect(vesselAverages(trips, "calendar", info).rows.map((r) => r.days)).toEqual([31, 31]);
    // Results saved before data dates existed.
    expect(vesselAverages(trips, "data", {}).all).toMatchObject({ days: null, avgActual: null, avgPct: null });
    expect(vesselAverages([], "route", info).all).toMatchObject({ days: 0, avgActual: null });
  });

  it("limits data and calendar days to the Custom date range", () => {
    const custom = { ...info, params: { from_date: "2026-10-02", to_date: "2026-10-05" } };
    expect(vesselAverages(trips, "data", custom).rows.map((r) => r.days)).toEqual([2, 1]);
    expect(vesselAverages(trips, "calendar", custom).rows.map((r) => r.days)).toEqual([4, 4]);
  });

  it("counts an overnight window as its start date only", () => {
    // The first position is after midnight, yet the window is the 31st's.
    const night = [span("A", "10-31T20:00", "11-01T05:00", 8, 4, "2026-10-31"), span("A", "11-02T01:00", "11-02T02:00", 2, 2, "2026-11-01")];
    expect(vesselAverages(night, "route", {}).all.days).toBe(2);
    expect(vesselAverages(night.slice(0, 1), "calendar", {}).all.days).toBe(31);
    expect(byDate(night)).toEqual([
      { name: "2026-10-31", actual: 8, segmental: 4 },
      { name: "2026-11-01", actual: 2, segmental: 2 },
    ]);
  });

  it("averages the rows' own percentages for days with a route, and each day's for the other divisors (idle days 0%)", () => {
    // Rows: 20%, 40%, N/A. 2-3 Oct share 28 on 20 = 40% each day. A segmental 0 day is not counted.
    const own = [
      span("A", "10-01T01:00", "10-01T02:00", 12, 10),
      span("A", "10-02T01:00", "10-03T02:00", 28, 20),
      span("A", "10-04T01:00", "10-04T02:00", 5, 0),
      span("B", "10-01T01:00", "10-01T02:00", 11, 10),
    ];
    const days = { data_days: { a: ["2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-10-05"], b: ["2026-10-01"] } };
    const route = vesselAverages(own, "route", days);
    expect(route.rows[0].avgPct).toBeCloseTo(30);
    expect(route.all.avgPct).toBeCloseTo((20 + 40 + 10) / 3);
    expect(vesselAverages(own, "data", days).rows[0].avgPct).toBeCloseTo(100 / 4); // 5 Oct is 0%
    expect(vesselAverages(own, "calendar", days).rows[0].avgPct).toBeCloseTo(100 / 30);
    expect(vesselAverages(own.slice(2, 3), "route", days).all.avgPct).toBeNull();
  });

  it("matches the Excel sheet: TMS CHANA 04/2026, 1 to 10 April", () => {
    const chana = span("TMS CHANA", "04-01T05:00", "04-10T20:00", 1463.434, 947.484);
    const { rows } = vesselAverages([chana], "route", {});
    expect(rows[0].days).toBe(10); // TODATE - FROMDATE + 1
    expect(rows[0].avgActual).toBeCloseTo(146.34, 2);
    expect(rows[0].avgPct).toBeCloseTo(54.45, 2); // Diff / Segmental x 100
    // A second row of 5 days at 20%: the vessel's % is the mean of the rows (37.23), not day-weighted (42.96).
    const may = span("TMS CHANA", "05-01T05:00", "05-05T20:00", 120, 100);
    expect(vesselAverages([chana, may], "route", {}).rows[0].avgPct).toBeCloseTo((54.45 + 20) / 2, 2);
  });

  it("drops routes under the minimum distance for the route-days divisor only", () => {
    expect(longEnough(trips, "route", 20).map((r) => r.actual_nm)).toEqual([40, 20]);
    expect(longEnough(trips, "route", 0)).toHaveLength(3);
    expect(longEnough(trips, "calendar", 20)).toHaveLength(3);
  });

  it("writes the averages per vessel and overall to CSV", () => {
    const lines = vesselsCsv(vesselAverages(trips, "route", info), "route").split("\r\n");
    expect(lines[0]).toContain("VesselName,Day divisor,Routes,Days,");
    expect(lines[1]).toBe("A,Days with a route,2,3,60,45,15,20,15,5,33.33,33.33");
    expect(lines[2]).toBe("B,Days with a route,1,1,5,0,5,5,0,5,N/A,N/A");
    expect(lines[3]).toBe("All vessels,Days with a route,3,4,65,45,20,16.25,11.25,5,33.33,33.33");
  });
});
