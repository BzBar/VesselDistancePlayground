import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Results, RouteResult } from "../lib/api";
import SummaryView from "./SummaryView";

vi.mock("../components/DistanceChart", () => ({
  default: ({ title, items }: { title: string; items: { name: string; color?: string }[] }) => (
    <figure aria-label={title}>{items.map((i) => `${i.name}/${i.color}`).join(",")}</figure>
  ),
}));

const at = (time: string) => Date.parse(`${time}:00+07:00`) / 1000;
const route = (vessel: string, first: string) =>
  ({ unique_fk: `R_${vessel}_${first}`, vessel, month: "2026-04", start_ts: at(first), end_ts: at(first) + 3600, flags: [], legs: [], actual_nm: 12, segmental_nm: 10, deviation_nm: 2, deviation_pct: 20 }) as RouteResult;
const results = { mode: "Month", stale: false, warnings: [], warn_pct: 10, alert_pct: 25, calculated_at: 0, routes: [] } as Results;

afterEach(cleanup);

describe("SummaryView", () => {
  it("explains the formula of a card and a column header on hover", () => {
    render(<SummaryView results={results} routes={[route("A", "2026-04-02T05:00")]} colors={new Map()} divisor="route" onDivisor={() => {}} minRouteNm="0" onMinRouteNm={() => {}} calculating={false} onRecalculate={() => {}} />);
    expect(screen.getByRole("group", { name: "Total deviation" }).title).toContain("Total actual - Total segmental");
    expect(screen.getByRole("columnheader", { name: "Deviation %" }).title).toContain("Diff / Segmental x 100");
  });

  it("labels the per-route chart by start date and colours it by vessel, ticked routes only", () => {
    const shown = [route("B", "2026-04-03T05:00"), route("A", "2026-04-09T05:00"), route("A", "2026-04-02T05:00")];
    render(<SummaryView results={results} routes={shown} colors={new Map([["A", "#a"], ["B", "#b"]])} divisor="route" onDivisor={() => {}} minRouteNm="0" onMinRouteNm={() => {}} calculating={false} onRecalculate={() => {}} />);
    expect(screen.getByLabelText("Actual vs segmental per route").textContent).toBe("2026-04-02/#a,2026-04-09/#a,2026-04-03/#b");
  });
});
