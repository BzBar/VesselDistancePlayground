import { describe, expect, it } from "vitest";

import { addDays, dayOf, dayStart, pathBetween, positionAt, turn, type VesselDay } from "./playback";

const vessel = (points: VesselDay["points"]): VesselDay => ({
  vessel: "A",
  first_ts: points[0][0],
  last_ts: points[points.length - 1][0],
  points,
});

const track = vessel([
  [0, 7, 100, 5, 359],
  [100, 8, 101, 7, 1],
  [200, 8, 102, 9, null],
  [10_000, 9, 102, 3, 90], // after a signal gap
]);

describe("position at time t", () => {
  it("interpolates between fixes and turns through north", () => {
    expect(positionAt(track, 50)).toMatchObject({ lat: 7.5, lon: 100.5, speed: 5, heading: 0, held: false });
    expect(turn(359, 1, 0.25)).toBeCloseTo(359.5);
    expect(turn(1, 359, 0.75)).toBeCloseTo(359.5);
  });

  it("hides the vessel outside its data", () => {
    expect(positionAt(track, -1)).toBeNull();
    expect(positionAt(track, 10_001)).toBeNull();
    expect(positionAt(track, 10_000)).toMatchObject({ lat: 9, held: false });
  });

  it("holds the last position during a gap over two hours", () => {
    expect(positionAt(track, 5000)).toMatchObject({ lat: 8, lon: 102, held: true });
  });

  it("draws the course between fixes when there is no heading", () => {
    const position = positionAt(track, 200)!;
    expect(position.heading).toBeNull();
    expect(position.course).toBeCloseTo(0, 0); // next fix is due north
  });

  it("returns the path inside a window with interpolated ends", () => {
    expect(pathBetween(track, 50, 150)).toEqual([[7.5, 100.5], [8, 101], [8, 101.5]]);
    expect(pathBetween(track, -500, 50)).toEqual([[7, 100], [7.5, 100.5]]);
    expect(pathBetween(track, 20_000, 30_000)).toEqual([]);
  });

  it("uses UTC+7 days", () => {
    expect(dayStart("2026-10-01")).toBe(1790787600);
    expect(dayOf(1790787599)).toBe("2026-09-30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
