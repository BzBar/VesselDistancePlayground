import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { ToastProvider } from "./components/Toasts";
import type { PlaybackProps } from "./views/MapView";

// Leaflet needs real layout; the map itself is checked in the browser. The playback dock is real.
vi.mock("./views/MapView", async () => {
  const { default: Dock } = await import("./components/PlaybackDock");
  return {
    default: ({ playback }: { playback: PlaybackProps | null }) => (
      <div>map{playback && <Dock clock={playback.clock} range={playback.range} onClose={playback.onClose} />}</div>
    ),
  };
});
// Charts need a real canvas; they are checked in the browser.
vi.mock("./components/DistanceChart", () => ({ default: ({ title }: { title: string }) => <figure>{title}</figure> }));

const renderApp = () =>
  render(
    <ToastProvider>
      <App />
    </ToastProvider>,
  );

const reply = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const dataset = {
  id: 1, vessel: "MV A", month: "2026-10", rows_read: 94, points: 92, retained: 91, duplicates: 1, conflicts: 0,
  bad_coords: 1, bad_time: 0, spikes: 1, spikes_reported: 1, spikes_implied: 0, gaps: 0, longest_gap: 0,
  start_ts: 1790809200, end_ts: 1790971200,
};
let imported = false;
let shapesImported = false;
let overlapping = true;
let results: unknown = null;
const distances = { actual_nm: 12, segmental_nm: 10, deviation_nm: 2, deviation_pct: 20 };
const calculated = {
  calculated_at: 1, stale: false, warn_pct: 10, alert_pct: 25, warnings: ["MV B 2026-10: no route."],
  routes: [{
    ...distances, unique_fk: "Route_MV A_2026_10", vessel: "MV A", month: "2026-10", start_ts: 1790809200, end_ts: 1790971200,
    flags: ["signal_gap"],
    legs: [
      { ...distances, from: "P", to: "P", start_ts: 1, end_ts: 2, segmental_nm: 0, deviation_pct: null, deviation_nm: -0.00001 },
    ],
  }],
};
let saved: { name_cal: string; geometry: unknown };
const location = {
  id: 1, name: "Port", loc_type: "Port", name_cal: "P", lat: 7, lon: 100,
  geometry: { type: "Polygon", coordinates: [[[100, 7], [100, 7.1], [100.1, 7], [100, 7]]] },
};
let excludeSpikes = true;

function healthy(url: string, init?: RequestInit) {
  if (url === "/api/health") return reply({ status: "ok", schema_version: 2 });
  if (url === "/api/datasets") return reply(imported ? [dataset] : []);
  if (url.startsWith("/api/routes")) return reply([]);
  if (url === "/api/locations") return reply(shapesImported ? [location] : []);
  if (url === "/api/admin") return reply({ unlocked: false });
  if (url.startsWith("/api/playback")) return reply([]);
  if (url === "/api/results") return reply(results);
  if (url === "/api/calculate") {
    results = { ...calculated, mode: JSON.parse(init!.body as string).mode };
    return reply(results);
  }
  if (url.startsWith("/api/results/line")) return reply({ unique_fk: "Route_MV A_2026_10", vessel: "MV A", lines: [], start: null, end: null });
  if (url === "/api/datasets/1/spatial") {
    return reply({ points: 91, inside: 15, visits: [{ name_cal: "PORT_SKL", loc_type: "Port", points: 4, start_ts: 1790809200, end_ts: 1790809200 }] });
  }
  if (url === "/api/overlaps") return reply(shapesImported && overlapping ? [{ ids: [1, 2], names: ["P", "Q"], geometry: location.geometry }] : []);
  if (url === "/api/locations/1" && init?.method === "DELETE") {
    shapesImported = false;
    return Promise.resolve(new Response(null, { status: 204 }));
  }
  if (url === "/api/locations/1") {
    saved = JSON.parse(init!.body as string);
    return saved.name_cal === "TAKEN" ? reply({ detail: "Name_Cal 'TAKEN' already exists." }, 409) : reply({ id: 1 });
  }
  if (url === "/api/admin/unlock") {
    return JSON.parse(init!.body as string).passphrase === "changeme" ? reply({ unlocked: true }) : reply({}, 403);
  }
  if (url === "/api/locations/shapefile") {
    shapesImported = true;
    return reply({ imported: 1, rejected: [{ row: 2, reason: "empty Name" }], warnings: [] });
  }
  if (url === "/api/settings") {
    if (init?.method === "PUT") excludeSpikes = JSON.parse(init.body as string).exclude_spikes;
    return reply({ exclude_spikes: excludeSpikes });
  }
  if (init?.method === "POST" && url.endsWith("overwrite=false")) {
    return reply({ detail: { vessel: "MV A", month: "2026-10" } }, 409);
  }
  imported = true;
  return reply(dataset, 201);
}

const chooseFile = (name: string) =>
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [new File(["x"], name)] } });

beforeEach(() => {
  // jsdom has no object URLs.
  URL.createObjectURL = () => "blob:csv";
  URL.revokeObjectURL = () => {};
  imported = false;
  shapesImported = false;
  excludeSpikes = true;
  overlapping = true;
  results = null;
  vi.stubGlobal("fetch", vi.fn(healthy));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("app shell", () => {
  it("asks the backend for its status", async () => {
    renderApp();
    expect(await screen.findByText("Local server ready")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/health");
  });

  it("shows a toast when the backend is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("down"))));
    renderApp();
    expect(await screen.findByText(/Cannot reach the local server/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByText(/Cannot reach the local server/)).toBeNull();
  });

  it("switches between the three views", () => {
    renderApp();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Map", "Admin", "Summary"]);
    fireEvent.click(screen.getByRole("tab", { name: "Admin" }));
    expect(screen.getByRole("dialog", { name: "Unlock Admin" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Summary" }));
    expect(screen.getByText("No results yet")).toBeTruthy();
  });

  it("collapses and expands the 3-step panel", () => {
    renderApp();
    expect(screen.getByRole("complementary", { name: "Workflow" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Import Vessel Position/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Collapse panel" }));
    expect(screen.queryByRole("complementary", { name: "Workflow" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Expand panel" }));
    expect(screen.getByRole("complementary", { name: "Workflow" })).toBeTruthy();
  });

  it("keeps playback disabled until data exists", () => {
    renderApp();
    const button = screen.getByRole<HTMLButtonElement>("button", { name: /Playback Mode/ });
    expect(button.disabled).toBe(true);
    expect(button.parentElement?.title).toBe("Import telemetry data to enable playback");
  });

  it("asks before overwriting and keeps data when cancelled", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    renderApp();
    chooseFile("a.csv");
    expect(await screen.findByText(/kept the existing data/)).toBeTruthy();
    expect(confirm).toHaveBeenCalledWith("Data for MV A 2026-10 already exists. Overwrite existing records?");
    expect(imported).toBe(false);
  });

  it("overwrites after confirmation and lists the data", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    renderApp();
    chooseFile("a.CSV");
    expect(await screen.findByText(/Imported MV A 2026-10: 91 points/)).toBeTruthy();
    expect(screen.getByRole("list", { name: "Imported data" }).textContent).toContain("91 pts");
  });

  it("refuses other file types without uploading", async () => {
    renderApp();
    chooseFile("a.xlsx");
    expect(await screen.findByText(/only .csv and .txt/)).toBeTruthy();
    expect(imported).toBe(false);
  });

  it("opens the quality report after import, closes it and reopens it", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    renderApp();
    chooseFile("a.csv");
    const report = await screen.findByRole("dialog", { name: "Data Quality Report" });
    expect(report.textContent).toContain("91 of 94 rows kept");
    expect(report.textContent).toContain("01/10/2026, 06:00");
    expect((await screen.findByRole("progressbar")).getAttribute("aria-valuenow")).toBe("16");
    expect(report.textContent).toContain("16.5% inside");
    expect(report.textContent).toContain("83.5% At Sea");
    expect(screen.getByRole("list", { name: "Visit sequence" }).textContent).toContain("PORT_SKL");
    fireEvent.click(screen.getByRole("button", { name: "Close report" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByTitle("Show Data Quality Report"));
    expect(screen.getByRole("dialog")).toBeTruthy();

    const toggle = screen.getByRole<HTMLInputElement>("checkbox", { name: /Exclude flagged spikes/ });
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    await vi.waitFor(() => expect(toggle.checked).toBe(false));
    expect(excludeSpikes).toBe(false);
  });

  it("filters vessels with search and Select All", async () => {
    imported = true;
    renderApp();
    const vessel = await screen.findByRole<HTMLInputElement>("checkbox", { name: "MV A" });
    const all = screen.getByRole<HTMLInputElement>("checkbox", { name: "Select All" });
    expect([vessel.checked, all.checked]).toEqual([true, true]);
    fireEvent.click(all);
    expect(vessel.checked).toBe(false);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.queryByRole("checkbox", { name: "MV A" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "mv" } });
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "MV A" }).checked).toBe(true);
  });

  it("unlocks Admin with the passphrase and reports a shapefile import", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Admin" }));
    const field = screen.getByLabelText("Passphrase");
    fireEvent.change(field, { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Wrong passphrase.");
    fireEvent.change(field, { target: { value: "changeme" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect(await screen.findByRole("complementary", { name: "Location admin" })).toBeTruthy();

    chooseFile("a.shp");
    expect(await screen.findByText("Row 2: empty Name")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Locations (1)" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("P ↔ Q");

    fireEvent.click(screen.getByRole("button", { name: "Edit P" }));
    const nameCal = screen.getByLabelText<HTMLInputElement>("Name_Cal");
    expect(nameCal.value).toBe("P");
    fireEvent.change(nameCal, { target: { value: "TAKEN" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Name_Cal 'TAKEN' already exists.")).toBeTruthy();
    expect(screen.getByRole("form", { name: "Location details" })).toBeTruthy(); // nothing lost
    fireEvent.change(nameCal, { target: { value: "P2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved P2.")).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Location details" })).toBeNull();
    expect(saved.geometry).toEqual(location.geometry);

    // Stays unlocked after leaving the tab.
    fireEvent.click(screen.getByRole("tab", { name: "Map" }));
    fireEvent.click(screen.getByRole("tab", { name: "Admin" }));
    expect(screen.queryByRole("dialog", { name: "Unlock Admin" })).toBeNull();
  });

  it("searches, edits and deletes rows in the Coordinate Sheet", async () => {
    shapesImported = true;
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Admin" }));
    fireEvent.change(screen.getByLabelText("Passphrase"), { target: { value: "changeme" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    fireEvent.click(await screen.findByRole("button", { name: "Coordinate Sheet" }));

    const sheet = screen.getByRole("region", { name: "Coordinate Sheet" });
    expect([...sheet.querySelectorAll("th")].map((th) => th.textContent).slice(0, 5)).toEqual(
      ["LocationName", "LocationType", "Name for calculating", "Latitude", "Longitude"],
    );
    expect(sheet.textContent).toContain("7.000000");
    expect(screen.getByRole("link", { name: "CSV" }).getAttribute("href")).toBe("/api/export/locations.csv");

    const search = screen.getByRole("searchbox", { name: "Search locations" });
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(sheet.textContent).toContain("No locations to show.");
    fireEvent.change(search, { target: { value: "por" } });

    fireEvent.click(screen.getByRole("button", { name: "Edit row P" }));
    expect(screen.queryByLabelText("Latitude")).toBeNull(); // centroid is not editable
    fireEvent.change(screen.getByLabelText("LocationType"), { target: { value: "LQ" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Save" })).toBeNull());
    expect(saved).toMatchObject({ loc_type: "LQ", geometry: location.geometry });

    fireEvent.click(screen.getByRole("button", { name: "Delete P" }));
    expect(confirm).toHaveBeenCalled();
    expect(shapesImported).toBe(true); // cancelled
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Delete P" }));
    expect(await screen.findByText("Deleted P.")).toBeTruthy();
  });

  it("blocks calculation while locations overlap", async () => {
    imported = true;
    shapesImported = true;
    renderApp();
    expect(await screen.findByText("Locations overlap. Fix their shapes in Admin.")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /Calculate Distances/ }).disabled).toBe(true);
  });

  it("calculates and shows routes with legs, N/A and warning colours", async () => {
    imported = true;
    shapesImported = true;
    overlapping = false;
    renderApp();
    const button = screen.getByRole<HTMLButtonElement>("button", { name: /Calculate Distances/ });
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(screen.getByRole("radio", { name: "Month" }));
    fireEvent.click(button);

    const route = await screen.findByRole("button", { name: "Route_MV A_2026_10" });
    expect(screen.getByRole("tab", { name: "Summary" }).getAttribute("aria-selected")).toBe("true");
    expect(within(screen.getByRole("table")).getByText("20.00%").className).toContain("text-amber-700");
    expect(screen.getByText("Signal gap > 2 h")).toBeTruthy();
    expect(screen.getByRole("list", { name: "Calculation warnings" }).textContent).toContain("no route");
    fireEvent.click(route);
    expect(screen.getByText("N/A")).toBeTruthy();
    expect(screen.getByRole("table").textContent).not.toContain("-0.000");

    fireEvent.click(screen.getByRole("tab", { name: "Map" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Route_MV A_2026_10" }));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/api/results/line?unique_fk=")));
  });

  it("shows KPIs for the filtered routes and offers recalculation when stale", async () => {
    imported = true;
    shapesImported = true;
    overlapping = false;
    results = { ...calculated, mode: "LQ-LQ", stale: true };
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Summary" }));

    expect((await screen.findByRole("group", { name: "Total actual" })).textContent).toContain("12.0");
    expect(screen.getByRole("group", { name: "Average deviation" }).textContent).toContain("20.00%");
    expect(screen.getByText("Actual vs segmental per vessel")).toBeTruthy();
    const filters = within(screen.getByRole("complementary", { name: "Result filters" }));
    fireEvent.click(await filters.findByRole("checkbox", { name: "MV A" }));
    expect(screen.getByRole("group", { name: "Routes" }).textContent).toContain("0");
    // Nothing to export: no address to download from.
    expect(screen.getByText("Routes CSV").closest("a")!.getAttribute("href")).toBeNull();
    fireEvent.click(filters.getByRole("checkbox", { name: "MV A" }));
    for (const [label, file] of [["Routes CSV", "routes_LQ-LQ.csv"], ["Legs CSV", "legs_LQ-LQ.csv"]]) {
      const link = screen.getByRole("link", { name: label });
      expect([link.getAttribute("download"), link.getAttribute("href")]).toEqual([file, "blob:csv"]);
    }
    fireEvent.click(filters.getByRole("checkbox", { name: "MV A" }));

    fireEvent.click(screen.getByRole("button", { name: "Calculate again" }));
    await vi.waitFor(() => expect(screen.queryByText("Stale")).toBeNull());
    expect(screen.getByRole("heading", { name: /LQ-LQ results/ })).toBeTruthy(); // same mode as before
  });

  it("opens daily playback for the visible vessels", async () => {
    imported = true;
    renderApp();
    const button = screen.getByRole<HTMLButtonElement>("button", { name: /Playback Mode/ });
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);

    const dock = within(screen.getByRole("region", { name: "Playback" }));
    const day = dock.getByLabelText<HTMLInputElement>("Playback day");
    const time = () => dock.getByLabelText("Playback time").textContent;
    expect([day.value, day.min, day.max, time()]).toEqual(["2026-10-01", "2026-10-01", "2026-10-03", "06:00:00"]);
    expect(dock.getByRole<HTMLButtonElement>("button", { name: "Previous day" }).disabled).toBe(true);
    expect(dock.getByLabelText<HTMLSelectElement>("Interval").value).toBe("3600");
    expect(dock.getByRole("radio", { name: "1x" }).getAttribute("aria-checked")).toBe("true");
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/playback?day=2026-10-01&vessel=MV+A"));

    fireEvent.click(dock.getByRole("button", { name: "Next day" }));
    expect([day.value, time()]).toEqual(["2026-10-02", "06:00:00"]);
    fireEvent.change(dock.getByRole("slider"), { target: { value: String(13 * 3600 + 90) } });
    expect(time()).toBe("13:01:30");
    fireEvent.click(dock.getByRole("button", { name: "Play" }));
    await vi.waitFor(() => expect(time()! > "13:01:30").toBe(true));
    fireEvent.click(dock.getByRole("button", { name: "Pause" }));
    const paused = time()!;
    fireEvent.click(dock.getByRole("button", { name: "Play backward" }));
    await vi.waitFor(() => expect(time()! < paused).toBe(true));
    fireEvent.click(dock.getByRole("button", { name: "Pause" }));
    // At midnight, playing backward starts over from the end of the day.
    fireEvent.change(dock.getByRole("slider"), { target: { value: "0" } });
    fireEvent.click(dock.getByRole("button", { name: "Play backward" }));
    await vi.waitFor(() => expect(time()! > "23:00:00").toBe(true));
    fireEvent.click(dock.getByRole("button", { name: "Pause" }));

    // Hiding every vessel leaves nothing to play.
    fireEvent.click(screen.getByRole("checkbox", { name: "MV A" }));
    expect(screen.queryByRole("region", { name: "Playback" })).toBeNull();
    expect(button.disabled).toBe(true);
  });
});
