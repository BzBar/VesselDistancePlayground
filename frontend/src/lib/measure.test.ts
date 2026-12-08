import { describe, expect, it } from "vitest";

import { AREA_UNITS, DISTANCE_UNITS, formatCoordinate, geodesicAreaM2, geodesicDistanceM, pathDistanceM } from "./measure";

describe("geodesic distance on WGS 84", () => {
  it("matches the published Vincenty test line (Flinders Peak to Buninyong)", () => {
    const a: [number, number] = [-(37 + 57 / 60 + 3.7203 / 3600), 144 + 25 / 60 + 29.5244 / 3600];
    const b: [number, number] = [-(37 + 39 / 60 + 10.1561 / 3600), 143 + 55 / 60 + 35.3839 / 3600];
    expect(geodesicDistanceM(a, b)).toBeCloseTo(54972.271, 2);
  });

  it("is zero for the same point and one degree of equator is 111.319 km", () => {
    expect(geodesicDistanceM([5, 100], [5, 100])).toBe(0);
    expect(geodesicDistanceM([0, 0], [0, 1])).toBeCloseTo(111319.49, 1);
  });

  it("falls back for near-antipodal points instead of returning NaN", () => {
    const d = geodesicDistanceM([0, 0], [0.5, 179.7]);
    expect(Number.isFinite(d)).toBe(true);
    expect(d).toBeGreaterThan(19_900_000);
  });

  it("sums a path", () => {
    expect(pathDistanceM([[0, 0], [0, 1], [0, 2]])).toBeCloseTo(2 * 111319.49, 0);
    expect(pathDistanceM([[0, 0]])).toBe(0);
  });

  it("converts to Nm, km, m and mi", () => {
    expect(DISTANCE_UNITS["Nm"](1852)).toBe(1);
    expect(DISTANCE_UNITS["km"](1500)).toBe(1.5);
    expect(DISTANCE_UNITS["m"](7)).toBe(7);
    expect(DISTANCE_UNITS["mi"](1609.344)).toBeCloseTo(1, 12);
  });
});

describe("geodesic area on WGS 84", () => {
  it("one degree square on the equator is 12308.78 km2", () => {
    const ring: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
    expect(geodesicAreaM2(ring) / 1e6).toBeCloseTo(12308.78, -1); // within 0.05 km2 of the ellipsoidal value
    expect(Math.abs(geodesicAreaM2(ring) / 1e6 - 12308.78)).toBeLessThan(6); // 0.05 %
  });

  it("does not depend on winding and is zero below three points", () => {
    const ring: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]];
    expect(geodesicAreaM2([...ring].reverse())).toBeCloseTo(geodesicAreaM2(ring), 3);
    expect(geodesicAreaM2(ring.slice(0, 2))).toBe(0);
  });

  it("converts to km2, Nm2, ha and m2", () => {
    expect(AREA_UNITS["km²"](2_000_000)).toBe(2);
    expect(AREA_UNITS["Nm²"](1852 ** 2)).toBe(1);
    expect(AREA_UNITS["ha"](10_000)).toBe(1);
    expect(AREA_UNITS["m²"](5)).toBe(5);
  });
});

describe("coordinate formats", () => {
  it("decimal degrees", () => {
    expect(formatCoordinate(9.5, 100.25, "DD")).toBe("9.500000, 100.250000");
  });
  it("degrees, minutes, seconds with hemisphere letters", () => {
    expect(formatCoordinate(9.5, -100.25, "DMS")).toBe(`9°30'00.00"N, 100°15'00.00"W`);
  });
  it("degrees and decimal minutes", () => {
    expect(formatCoordinate(-9.5125, 100.25, "DM")).toBe(`9°30.7500'S, 100°15.0000'E`);
  });
  it("carries rounding into the next unit instead of printing 60", () => {
    expect(formatCoordinate(9.999999999, 0, "DMS")).toBe(`10°00'00.00"N, 0°00'00.00"E`);
    expect(formatCoordinate(9.99999999, 0, "DM")).toBe(`10°00.0000'N, 0°00.0000'E`);
  });
});
