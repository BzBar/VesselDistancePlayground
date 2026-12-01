import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { createClock } from "../lib/clock";
import type { VesselDay } from "../lib/playback";
import PlaybackHud from "./PlaybackHud";

afterEach(cleanup);

const start = 1790809200; // 2026-10-01 06:00 UTC+7
const vessels: VesselDay[] = [
  {
    vessel: "A", first_ts: start, last_ts: start + 3600,
    points: [[start, 7, 100, 12.34, 359.7, "Port_Songkhla"], [start + 3600, 8, 101, 3, null, null]],
  },
  { vessel: "B", first_ts: start + 3600, last_ts: start + 90000, points: [[start + 3600, 9, 102, null, null, null], [start + 90000, 9, 102, 1, 5, null]] },
];

describe("live telemetry", () => {
  it("shows each vessel's values at the current time", () => {
    const clock = createClock();
    clock.set({ day: "2026-10-01", t: start });
    render(<PlaybackHud clock={clock} vessels={vessels} colors={new Map()} />);
    const card = (name: string) => screen.getByRole("region", { name }).textContent;

    for (const text of ["06:00", "12.3 kn", "000°", "7.000000", "100.000000", "Port_Songkhla"]) expect(card("A")).toContain(text);
    expect(card("B")).toContain("No data at this time");

    act(() => clock.set({ t: start + 3600 }));
    expect(card("A")).toContain("HeadingN/A");
    expect(card("A")).toContain("At Sea");

    act(() => clock.set({ t: start + 20000 }));
    expect(card("B")).toContain("Signal gap");
    expect(card("B")).toContain("SpeedN/A");
  });

  it("shows the optional columns of the last reported point", () => {
    const clock = createClock();
    clock.set({ day: "2026-10-01", t: start + 1800 });
    const vessel: VesselDay = {
      vessel: "A", first_ts: start, last_ts: start + 3600,
      points: [[start, 7, 100, 1, 0, null, { Cargo: "sand", Zone: "" }], [start + 3600, 8, 101, 1, 0, null]],
    };
    render(<PlaybackHud clock={clock} vessels={[vessel]} colors={new Map()} />);
    const card = () => screen.getByRole("region", { name: "A" }).textContent;

    expect(card()).toContain("Cargosand");
    expect(card()).toContain("ZoneN/A");

    act(() => clock.set({ t: start + 3600 }));
    expect(card()).not.toContain("Cargo");
  });

  it("locks the camera to one vessel at a time", () => {
    const clock = createClock();
    clock.set({ day: "2026-10-01", t: start });
    render(<PlaybackHud clock={clock} vessels={vessels} colors={new Map()} />);
    const follow = (name: string) => screen.getByRole("button", { name: `Auto-Follow ${name}` });

    fireEvent.click(follow("A"));
    expect(clock.get().follow).toBe("A");
    fireEvent.click(follow("B"));
    expect([clock.get().follow, follow("A").getAttribute("aria-pressed")]).toEqual(["B", "false"]);
    fireEvent.click(follow("B"));
    expect(clock.get().follow).toBeNull();
  });
});
