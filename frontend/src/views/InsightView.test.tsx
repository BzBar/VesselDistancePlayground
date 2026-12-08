import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RouteResult } from "../lib/api";
import InsightView from "./InsightView";

vi.mock("../components/DistanceChart", () => ({ default: ({ title, items }: { title: string; items: { name: string; actual: number }[] }) => <figure aria-label={title}>{items.map((i) => `${i.name}:${i.actual.toFixed(1)}`).join(",")}</figure> }));
vi.mock("../components/ScatterChart", () => ({ default: ({ points }: { points: { vessel: string; x: number; y: number }[] }) => <figure aria-label="scatter">{points.map((p) => `${p.vessel}:${p.x.toFixed(0)}:${p.y.toFixed(0)}`).join(",")}</figure> }));
vi.mock("../components/LineChart", () => ({ default: ({ title, series }: { title: string; series: { name: string }[] }) => <figure aria-label={`chart ${title}`}>{series.map((s) => s.name).join("|")}</figure> }));

const at = (time: string) => Date.parse(`${time}:00+07:00`) / 1000;
const row = (vessel: string, month: string, first: string, last: string, actual: number, segmental: number) =>
  ({ unique_fk: `${vessel}_${month}`, vessel, month, start_ts: at(first), end_ts: at(last), flags: [], legs: [], actual_nm: actual, segmental_nm: segmental, deviation_nm: actual - segmental, deviation_pct: ((actual - segmental) / segmental) * 100 }) as RouteResult;

const serve = (routes: RouteResult[], ok = true) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok, status: ok ? 200 : 409, json: async () => routes })));
const colors = new Map([["A", "#111111"], ["B", "#222222"]]);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("InsightView", () => {
  it("shows an empty state without monthly rows", async () => {
    serve([]);
    render(<InsightView colors={colors} refresh={0} />);
    expect(await screen.findByText("No monthly data yet")).toBeTruthy();
  });

  it("says so when the rows cannot be calculated", async () => {
    serve([], false);
    render(<InsightView colors={colors} refresh={0} />);
    expect(await screen.findByText("Insight is not available")).toBeTruthy();
  });

  it("draws a line per year with data, and the max/min table follows the mode and the year", async () => {
    serve([
      row("A", "2025-04", "2025-04-01T05:00", "2025-04-10T20:00", 300, 200),
      row("A", "2026-04", "2026-04-01T05:00", "2026-04-10T20:00", 1463.434, 947.484),
      row("B", "2026-04", "2026-04-02T05:00", "2026-04-03T20:00", 40, 20),
    ]);
    render(<InsightView colors={colors} refresh={0} />);

    expect((await screen.findByLabelText("chart Year comparison, absolute")).textContent).toBe("2025|2026");
    // Year 2026 is selected: B at 100% is the maximum of April, A at 54.45% the minimum.
    const max = within(screen.getByRole("table", { name: "Maximum by month" }));
    expect(max.getByText("100.00%")).toBeTruthy();
    expect(max.getByText("B")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Minimum" }));
    const min = within(screen.getByRole("table", { name: "Minimum by month" }));
    expect(min.getByText("54.45%")).toBeTruthy();
    expect(min.getByText("A")).toBeTruthy();
    expect(min.getAllByText("No data")).toHaveLength(22); // 11 empty months, in both rows

    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2025" } });
    expect(within(screen.getByRole("table", { name: "Minimum by month" })).getByText("50.00%")).toBeTruthy();
  });

  it("leaves unticked vessels out of the charts", async () => {
    serve([row("A", "2026-04", "2026-04-01T05:00", "2026-04-02T20:00", 40, 20), row("B", "2026-04", "2026-04-01T05:00", "2026-04-02T20:00", 60, 20)]);
    render(<InsightView colors={colors} refresh={0} />);
    expect((await screen.findByLabelText("Avg daily actual vs segmental")).textContent).toBe("A:20.0,B:30.0");
    fireEvent.click(screen.getByRole("checkbox", { name: "B" }));
    expect(screen.getByLabelText("Avg daily actual vs segmental").textContent).toBe("A:20.0");
  });

  it("months work like the sidebar filter: all ticked, untick excludes, none ticked shows nothing", async () => {
    serve([row("A", "2026-04", "2026-04-01T05:00", "2026-04-02T20:00", 40, 20), row("A", "2026-05", "2026-05-01T05:00", "2026-05-02T20:00", 80, 20)]);
    render(<InsightView colors={colors} refresh={0} />);
    expect((await screen.findByLabelText("Avg daily actual vs segmental")).textContent).toBe("A:30.0");
    fireEvent.click(screen.getByRole("checkbox", { name: "May" }));
    expect(screen.getByLabelText("Avg daily actual vs segmental").textContent).toBe("A:20.0");
    fireEvent.click(screen.getByRole("checkbox", { name: "All months" }));
    expect(screen.getByLabelText("Avg daily actual vs segmental").textContent).toBe("A:30.0");
    fireEvent.click(screen.getByRole("checkbox", { name: "All months" }));
    expect(screen.queryByLabelText("Avg daily actual vs segmental")).toBeNull();
    expect(screen.getAllByText("No data for this selection.").length).toBeGreaterThan(0);
  });

  it("compares at most 2 years, the latest 2 by default, and blocks a 3rd", async () => {
    serve([2024, 2025, 2026].map((y) => row("A", `${y}-04`, `${y}-04-01T05:00`, `${y}-04-02T20:00`, 40, 20)));
    render(<InsightView colors={colors} refresh={0} />);
    expect((await screen.findByLabelText("chart Year comparison, absolute")).textContent).toBe("2025|2026");
    const box = (y: string) => within(screen.getByRole("group", { name: /Compare years/ })).getByRole("checkbox", { name: y }) as HTMLInputElement;
    expect(box("2024").disabled).toBe(true);
    fireEvent.click(box("2025"));
    expect(box("2024").disabled).toBe(false);
    fireEvent.click(box("2024"));
    expect(screen.getByLabelText("chart Year comparison, absolute").textContent).toBe("2024|2026");
  });

  it("lists the top vessels by average Diff % and feeds the scatter", async () => {
    serve([row("A", "2026-04", "2026-04-01T05:00", "2026-04-02T20:00", 30, 20), row("B", "2026-04", "2026-04-01T05:00", "2026-04-02T20:00", 60, 20)]);
    render(<InsightView colors={colors} refresh={0} />);
    const good = within(await screen.findByRole("table", { name: "Good Performance" }));
    expect(good.getAllByRole("row")[1].textContent).toContain("A");
    expect(good.getByText("50.00%")).toBeTruthy();
    expect(within(screen.getByRole("table", { name: "Need to Improve" })).getAllByRole("row")[1].textContent).toContain("B");
    expect(screen.getByLabelText("scatter").textContent).toBe("A:30:50,B:60:200");
  });
});
