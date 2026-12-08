import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { ToastProvider } from "./components/Toasts";
import type { PlaybackProps } from "./views/MapView";

// Leaflet needs real layout; the map itself is checked in the browser. The playback dock is real.
vi.mock("./views/MapView", async () => {
  const { default: Dock } = await import("./components/PlaybackDock");
  return {
    default: ({ playback, focus, locations, shown }: { playback: PlaybackProps | null; focus: unknown[]; locations: { geometry: unknown }[]; shown: { id?: number; unique_fk?: string }[] }) => (
      <div>map<output data-testid="shown">{shown.map((r) => r.unique_fk ?? r.id).join()}</output><output data-testid="focus">{JSON.stringify(focus)}</output><output data-testid="shapes">{JSON.stringify(locations.map((l) => l.geometry))}</output>{playback && <Dock clock={playback.clock} range={playback.range} />}</div>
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
  start_ts: 1790809200, end_ts: 1790971200, imported_at: 1790900000,
};
let imported = false;
let shapesImported = false;
let overlapping = true;
let results: unknown = null;
let sent: unknown;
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
  id: 1, name: "Port", loc_type: "Port", name_cal: "P", lat: 7, lon: 100, disabled: false,
  geometry: { type: "Polygon", coordinates: [[[100, 7], [100, 7.1], [100.1, 7], [100, 7]]] },
};
let excludeSpikes = true;
let halo: unknown = null;
const cut = { type: "Polygon", coordinates: [[[100, 7], [100, 7.05], [100.1, 7], [100, 7]]] };
const resolution = {
  revision: 7,
  changes: [{ id: 1, geometry: cut }],
  pairs: [
    { ids: [1, 2], names: ["P", "Q"], method: "equidistant", shares: [63.2, 36.8], reason: null },
    { ids: [1, 3], names: ["P", "R"], method: null, shares: null, reason: "one location is inside the other" },
  ],
};
let applied: unknown;
let symbols: unknown[] = [];
let disabled = false;
let uploads: string[] = []; // telemetry import URLs
let shapeMapping: unknown;
const names = ["VesselName", "Time", "Latitude", "Longitude", "Speed", "Heading"];
const same = (fields: string[]) => Object.fromEntries(fields.map((f) => [f, f]));
let columnsInFile = names;
let autoNote = "";
let laterPreview: Record<string, [unknown, number]> = {}; // by file name, for a preview sent with a choice

function healthy(url: string, init?: RequestInit) {
  if (url === "/api/health") return reply({ status: "ok", schema_version: 2 });
  if (url === "/api/vessel-symbols") {
    if (init?.method !== "PUT") return reply(symbols);
    symbols = [JSON.parse(init.body as string)];
    return Promise.resolve(new Response(null, { status: 204 }));
  }
  if (url === "/api/datasets") return reply(imported ? [dataset] : []);
  if (url.startsWith("/api/routes")) return reply(imported ? [{ id: 1, vessel: "MV A", month: "2026-10", lines: [], start: null, end: null }] : []);
  if (url === "/api/locations") return reply(shapesImported ? [{ ...location, disabled }] : []);
  if (url === "/api/locations/1/disabled") {
    disabled = JSON.parse(init!.body as string).disabled;
    return Promise.resolve(new Response(null, { status: 204 }));
  }
  if (url === "/api/admin") return reply({ unlocked: false });
  if (url.startsWith("/api/playback")) return reply([]);
  if (url === "/api/results") return reply(results);
  if (url === "/api/calculate") {
    const { mode, ...params } = (sent = JSON.parse(init!.body as string));
    results = { ...calculated, mode, params };
    return reply(results);
  }
  if (url.startsWith("/api/results/lines")) return reply(((results as typeof calculated | null)?.routes ?? []).map(({ unique_fk, vessel }) => ({ unique_fk, vessel, lines: [], start: null, end: null })));
  if (url === "/api/datasets/1/spatial") {
    return reply({ points: 91, inside: 15, visits: [{ name_cal: "PORT_SKL", loc_type: "Port", points: 4, start_ts: 1790809200, end_ts: 1790809200 }] });
  }
  if (url === "/api/overlaps/resolution") {
    if (init?.method !== "POST") return reply(resolution);
    applied = JSON.parse(init.body as string);
    overlapping = false;
    return Promise.resolve(new Response(null, { status: 204 }));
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
  if (url === "/api/locations/shapefile/preview") {
    return reply({ headers: ["Name", "KIND", "Name_Cal"], mapping: { Name: "Name", Name_Cal: "Name_Cal" }, rows: [["Songkhla", "Port", "SKL"]] });
  }
  if (url === "/api/locations/shapefile") {
    shapeMapping = JSON.parse(init!.body as string).mapping;
    shapesImported = true;
    return reply({ imported: 1, rejected: [{ row: 2, reason: "empty Name" }], warnings: [] });
  }
  if (url === "/api/settings") {
    if (init?.method === "PUT") {
      const body = JSON.parse(init.body as string);
      excludeSpikes = body.exclude_spikes ?? excludeSpikes;
      halo = body.halo ?? halo;
    }
    return reply({ exclude_spikes: excludeSpikes, halo });
  }
  if (url.startsWith("/api/telemetry/preview")) {
    const query = new URL(url, "http://x").searchParams;
    const mdy = query.get("date_format") === "mdy";
    const special = query.has("mapping") && laterPreview[(init!.body as File).name];
    if (special) return reply(...special);
    return reply({
      headers: columnsInFile,
      mapping: query.has("mapping") ? JSON.parse(query.get("mapping")!) : same(names.filter((n) => columnsInFile.includes(n))),
      rows: [columnsInFile.map(() => "x")],
      samples: [{ text: "01/10/2026 06:00", parsed: mdy ? "10 Jan 2026 06:00:00" : "01 Oct 2026 06:00:00" }],
      rows_read: 94, bad_time: mdy ? 40 : 0, first_bad_time: mdy ? "13/10/2026 06:00" : "",
      note: mdy ? "" : autoNote,
    });
  }
  if (url.startsWith("/api/telemetry?")) uploads.push(url);
  if (init?.method === "POST" && url.includes("overwrite=false")) {
    return reply({ detail: { vessel: "MV A", month: "2026-10" } }, 409);
  }
  imported = true;
  return reply(dataset, 201);
}

const chooseFile = (name: string) =>
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [new File(["x"], name)] } });

/** Confirm the column mapping dialog once its preview is in. */
async function confirmMapping() {
  const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Import" });
  await vi.waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.click(button);
}

beforeEach(() => {
  // jsdom has no object URLs.
  URL.createObjectURL = () => "blob:csv";
  URL.revokeObjectURL = () => {};
  imported = false;
  shapesImported = false;
  excludeSpikes = true;
  halo = null;
  overlapping = true;
  disabled = false;
  applied = undefined;
  symbols = [];
  results = null;
  uploads = [];
  shapeMapping = undefined;
  columnsInFile = names;
  autoNote = "";
  laterPreview = {};
  localStorage.clear();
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

  it("switches between the views", () => {
    renderApp();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Map", "Playback", "Admin", "Summary", "Insight"]);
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

  it("has no playback button on the Map tab and a Playback tab instead", () => {
    renderApp();
    expect(screen.queryByRole("button", { name: /Playback Mode/ })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Playback" }));
    expect(screen.getByRole("complementary", { name: "Playback" })).toBeTruthy();
    expect(screen.getByText("Import telemetry data to enable playback", { selector: "p" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Playback" })).toBeNull();
  });

  it("says when no vessel is selected or the dates hold no data", async () => {
    imported = true;
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Playback" }));
    const vessel = await screen.findByRole("checkbox", { name: "MV A" });
    fireEvent.click(vessel);
    expect(screen.getByText("Select a vessel to enable playback", { selector: "p" })).toBeTruthy();
    fireEvent.click(vessel);
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2027-01-01" } });
    expect(screen.getByText("No data in the selected date range", { selector: "p" })).toBeTruthy();
  });


  it("asks before overwriting and keeps data when cancelled", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    renderApp();
    chooseFile("a.csv");
    await confirmMapping();
    expect(await screen.findByText(/kept the existing data/)).toBeTruthy();
    expect(confirm).toHaveBeenCalledWith("Data for MV A 2026-10 already exists. Overwrite existing records?");
    expect(imported).toBe(false);
  });

  it("overwrites after confirmation and lists the data", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    renderApp();
    chooseFile("a.CSV");
    await confirmMapping();
    expect(await screen.findByText(/Imported MV A 2026-10: 91 points/)).toBeTruthy();
    expect(screen.getByRole("list", { name: "Imported data" }).textContent).toContain("91 pts");
  });

  it("shows how dates parse before importing with the chosen columns and format", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    columnsInFile = [...names, "GPS Time"];
    autoNote = "Auto reads them as DD/MM/YYYY.";
    renderApp();
    chooseFile("a.csv");
    const dialog = await screen.findByRole("dialog", { name: "Columns of a.csv" });
    expect(await within(dialog).findByText("01 Oct 2026 06:00:00")).toBeTruthy();
    expect(within(dialog).getByText("Auto reads them as DD/MM/YYYY.")).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Time", { selector: "select" }), { target: { value: "GPS Time" } });
    fireEvent.change(within(dialog).getByLabelText("Date format"), { target: { value: "mdy" } });
    expect(await within(dialog).findByText("10 Jan 2026 06:00:00")).toBeTruthy();
    expect(dialog.textContent).toContain("40 of 94 rows have an unreadable time");
    expect(uploads).toEqual([]); // nothing imported yet
    await confirmMapping();
    expect(await screen.findByText(/Imported MV A/)).toBeTruthy();
    const query = new URL(uploads.at(-1)!, "http://x").searchParams;
    expect([query.get("date_format"), JSON.parse(query.get("mapping")!).Time, query.get("overwrite")]).toEqual(["mdy", "GPS Time", "true"]);

    // The same headers start from the last choice.
    chooseFile("b.csv");
    const again = await screen.findByRole("dialog", { name: "Columns of b.csv" });
    expect(within(again).getByLabelText<HTMLSelectElement>("Time", { selector: "select" }).value).toBe("GPS Time");
    expect(within(again).getByLabelText<HTMLSelectElement>("Date format").value).toBe("mdy");
    fireEvent.click(within(again).getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("b.csv: not imported.")).toBeTruthy();
    expect(uploads).toHaveLength(2);
  });

  it.each<[string, [unknown, number]]>([
    ["has unreadable times", [{ headers: names, mapping: same(names), rows: [], bad_time: 40, note: "" }, 200]],
    ["has ambiguous dates", [{ headers: names, mapping: same(names), rows: [], bad_time: 0, note: "Ambiguous." }, 200]],
    ["cannot be previewed", [{ detail: "No valid rows." }, 422]],
  ])("asks again when a later file %s with the reused choice", async (_, answer) => {
    vi.stubGlobal("confirm", vi.fn(() => false)); // kept data still counts as a confirmed choice
    laterPreview = { "b.csv": answer };
    renderApp();
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [new File(["x"], "a.csv"), new File(["x"], "b.csv")] } });
    const first = await screen.findByRole("dialog", { name: "Columns of a.csv" });
    fireEvent.change(within(first).getByLabelText("Date format"), { target: { value: "iso" } });
    await confirmMapping();
    const again = await screen.findByRole("dialog", { name: "Columns of b.csv" });
    expect(within(again).getByLabelText<HTMLSelectElement>("Date format").value).toBe("iso");
    expect(uploads).toHaveLength(1); // b.csv not sent yet
  });

  it("sends the ticked optional columns and remembers them", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    columnsInFile = [...names, "Cargo", "Captain"];
    renderApp();
    chooseFile("a.csv");
    const dialog = await screen.findByRole("dialog", { name: "Columns of a.csv" });
    const extras = within(dialog).getByRole("group", { name: /Extra columns/ });
    expect(within(extras).getAllByRole("checkbox")).toHaveLength(2); // mapped columns are not offered
    fireEvent.click(within(extras).getByLabelText("Cargo"));
    await confirmMapping();
    expect(await screen.findByText(/Imported MV A/)).toBeTruthy();
    expect(new URL(uploads.at(-1)!, "http://x").searchParams.get("extra")).toBe('["Cargo"]');

    columnsInFile = [...names, "CARGO", "captain"];
    chooseFile("b.csv");
    const again = await screen.findByRole("dialog", { name: "Columns of b.csv" });
    expect(within(again).getByLabelText<HTMLInputElement>("CARGO").checked).toBe(true);
    fireEvent.click(within(again).getByLabelText("CARGO"));
    await confirmMapping();
    await vi.waitFor(() => expect(uploads).toHaveLength(4));
    expect(new URL(uploads.at(-1)!, "http://x").searchParams.has("extra")).toBe(false);
  });

  it("asks once for several files with identical headers", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    renderApp();
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [new File(["x"], "a.csv"), new File(["x"], "b.csv")] } });
    await confirmMapping();
    await vi.waitFor(() => expect(uploads).toHaveLength(4)); // each asked to overwrite, none asked for columns again
    expect(screen.queryByRole("dialog", { name: /Columns of/ })).toBeNull();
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
    await confirmMapping();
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

  it("changes a vessel's symbol from the vessel list", async () => {
    imported = true;
    renderApp();
    const open = () => fireEvent.click(screen.getByRole("button", { name: "Symbol of MV A" }));
    await screen.findByRole("button", { name: "Symbol of MV A" });
    open();
    const dialog = screen.getByRole("dialog", { name: "Symbol of MV A" });
    fireEvent.change(within(dialog).getByLabelText("Shape"), { target: { value: "diamond" } });
    fireEvent.change(within(dialog).getByLabelText(/Size/), { target: { value: "40" } });
    fireEvent.change(within(dialog).getByLabelText("Style"), { target: { value: "outline" } });
    fireEvent.change(within(dialog).getByLabelText("Colour"), { target: { value: "#ff0000" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: "Symbol of MV A" })).toBeNull());
    expect(symbols).toEqual([{ vessel: "MV A", color: "#ff0000", shape: "diamond", size: 40, style: "outline" }]);

    open();
    fireEvent.click(await screen.findByRole("button", { name: "Reset to default" }));
    await vi.waitFor(() => expect(symbols).toEqual([{ vessel: "MV A", color: null, shape: "ship", size: 28, style: "filled" }]));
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
    expect(screen.getByRole("heading", { name: "Import visit location as shapefile" })).toBeTruthy();

    chooseFile("a.shp");
    const mapping = await screen.findByRole("dialog", { name: /Columns of a\.shp/ });
    expect(within(mapping).getByRole<HTMLButtonElement>("button", { name: "Import" }).disabled).toBe(true); // LocType unmatched
    fireEvent.change(within(mapping).getByLabelText("LocType"), { target: { value: "KIND" } });
    await confirmMapping();
    expect(await screen.findByText("Row 2: empty Name")).toBeTruthy();
    expect(shapeMapping).toEqual({ Name: "Name", LocType: "KIND", Name_Cal: "Name_Cal" });
    expect(screen.getByRole("heading", { name: "Locations (1)" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("P ↔ Q");
    fireEvent.click(screen.getByRole("button", { name: "P ↔ Q" }));
    expect(JSON.parse(screen.getByTestId("focus").textContent!)).toEqual([{ geometry: location.geometry, maxZoom: 18 }]);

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

    const pencil = screen.getByRole("button", { name: "Edit row P" });
    fireEvent.click(pencil);
    // A real click submits the form if its button is reused as Save.
    expect(pencil.isConnected).toBe(false);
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

  it("sends the Custom window and repeats it from a stale Summary", async () => {
    imported = true;
    shapesImported = true;
    overlapping = false;
    renderApp();
    const modes = screen.getByRole("radiogroup", { name: "Calculation mode" });
    expect(within(modes).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Month", "Port-Port", "LQ-LQ", "Day", "Custom"]);
    expect(screen.queryByLabelText("Start time")).toBeNull();
    fireEvent.click(within(modes).getByRole("radio", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-10-02" } });
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "20:00" } });
    fireEvent.change(screen.getByLabelText("End time"), { target: { value: "" } });
    const calculate = screen.getByRole<HTMLButtonElement>("button", { name: /Calculate Distances/ });
    expect(calculate.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("End time"), { target: { value: "06:00" } });
    await vi.waitFor(() => expect(calculate.disabled).toBe(false));
    fireEvent.click(calculate);
    const window = { mode: "Custom", from_date: "2026-10-02", to_date: null, start_time: "20:00", end_time: "06:00" };
    await vi.waitFor(() => expect(sent).toEqual(window));

    sent = undefined;
    results = { ...(results as object), stale: true };
    cleanup();
    renderApp(); // the window comes from the saved results, not from the inputs
    fireEvent.click(screen.getByRole("tab", { name: "Summary" }));
    fireEvent.click(await screen.findByRole("button", { name: "Calculate again" }));
    await vi.waitFor(() => expect(sent).toEqual(window));
  });

  it("charts and lists the first 100 routes, with a way to see all", async () => {
    imported = true;
    results = { ...calculated, mode: "Day", routes: Array.from({ length: 101 }, (_, i) => ({ ...calculated.routes[0], unique_fk: `R${i}` })) };
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Summary" }));
    expect(await screen.findByText("Actual vs segmental per route, first 100 of 101")).toBeTruthy();
    expect(screen.getByText("Actual vs segmental by date")).toBeTruthy();

    const table = within(screen.getByRole("table", { name: "Route results" }));
    expect(table.queryByRole("button", { name: "R100" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show all 101 rows" }));
    expect(table.getByRole("button", { name: "R100" })).toBeTruthy();

    const filters = within(screen.getByRole("complementary", { name: "Result filters" }));
    expect(await filters.findByRole("checkbox", { name: "R99" })).toBeTruthy();
    expect(filters.queryByRole("checkbox", { name: "R100" })).toBeNull();
    fireEvent.click(filters.getByRole("button", { name: "Show all 101 routes" }));
    fireEvent.click(filters.getByRole("checkbox", { name: "R100" }));
    expect(screen.getByRole("group", { name: "Routes" }).textContent).toContain("100"); // 101 ticked, one removed

    // All covers the routes that are not listed too.
    fireEvent.click(filters.getByRole("button", { name: "Show first 100 routes" }));
    const all = filters.getByRole<HTMLInputElement>("checkbox", { name: "All" });
    expect(all.checked).toBe(false);
    fireEvent.click(all);
    expect(screen.getByRole("group", { name: "Routes" }).textContent).toContain("101");
    fireEvent.click(all);
    expect(screen.getByRole("group", { name: "Routes" }).textContent).toContain("0");

    // Only ticked vessels list routes, and ticking a vessel ticks all of its routes.
    const vessel = filters.getByRole("checkbox", { name: "MV A" });
    fireEvent.click(vessel);
    expect(filters.queryByRole("checkbox", { name: "R0" })).toBeNull();
    fireEvent.click(vessel);
    expect(filters.getByRole<HTMLInputElement>("checkbox", { name: "R0" }).checked).toBe(true);
    expect(screen.getByRole("group", { name: "Routes" }).textContent).toContain("101");
  });

  it("maps the ticked routes while results are current, else the imported tracks", async () => {
    imported = true;
    results = { ...calculated, mode: "Month" };
    renderApp();
    const shown = () => screen.getByTestId("shown").textContent;
    await vi.waitFor(() => expect(shown()).toBe("Route_MV A_2026_10"));
    const route = screen.getByRole<HTMLInputElement>("checkbox", { name: "Route_MV A_2026_10" });
    expect(route.checked).toBe(true);
    fireEvent.click(route);
    expect(shown()).toBe("");

    cleanup();
    results = { ...calculated, mode: "Month", stale: true };
    renderApp();
    await screen.findByRole("checkbox", { name: "Route_MV A_2026_10" });
    await vi.waitFor(() => expect(shown()).toBe("1"));
  });

  it("leaves short routes out of the Summary and keeps the minimum across tabs", async () => {
    results = { ...calculated, mode: "Month" };
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Summary" }));
    const field = await screen.findByLabelText("Minimum route distance (Nm)");
    expect((field as HTMLInputElement).value).toBe("0");
    fireEvent.change(field, { target: { value: "13" } });
    expect(screen.getByText("1 route(s) under 13 Nm left out.")).toBeTruthy();
    expect(screen.getByRole("group", { name: "Total actual" }).textContent).toContain("0.00");
    expect(screen.queryByRole("group", { name: "Days" })).toBeNull();
    expect(screen.getByText("No routes to show.")).toBeTruthy();
    expect(screen.getByText("Routes CSV").closest("a")!.getAttribute("href")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Map" }));
    expect(screen.getByTestId("shown").textContent).toBe("Route_MV A_2026_10"); // the map is not affected
    fireEvent.click(screen.getByRole("tab", { name: "Summary" }));
    expect(screen.getByLabelText<HTMLInputElement>("Minimum route distance (Nm)").value).toBe("13");
    fireEvent.change(screen.getByLabelText("Per day divisor"), { target: { value: "calendar" } });
    expect(screen.queryByLabelText("Minimum route distance (Nm)")).toBeNull();
    expect(screen.getByRole("group", { name: "Total actual" }).textContent).toContain("12.0");
  });

  it("blocks calculation while locations overlap", async () => {
    imported = true;
    shapesImported = true;
    renderApp();
    expect(await screen.findByText("Locations overlap. Fix their shapes in Admin.")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /Calculate Distances/ }).disabled).toBe(true);
  });

  it("previews Auto Resolve and saves only on Apply", async () => {
    shapesImported = true;
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Admin" }));
    fireEvent.change(screen.getByLabelText("Passphrase"), { target: { value: "changeme" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    const shapes = () => JSON.parse(screen.getByTestId("shapes").textContent!);

    fireEvent.click(await screen.findByRole("button", { name: "Auto Resolve" }));
    const summary = await screen.findByRole("list", { name: "Auto Resolve preview" });
    expect([...summary.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      "P ↔ Q: equidistant line, P 63.2% / Q 36.8%",
      "P ↔ R: edit by hand (one location is inside the other)",
    ]);
    expect(shapes()).toEqual([cut]);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("list", { name: "Auto Resolve preview" })).toBeNull();
    expect(shapes()).toEqual([location.geometry]);
    expect(applied).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Auto Resolve" }));
    fireEvent.click(await screen.findByRole("button", { name: "Apply" }));
    expect(await screen.findByText("Overlaps resolved.")).toBeTruthy();
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Auto Resolve" })).toBeNull());
    expect(applied).toEqual({ revision: 7 });
  });

  it("treats disabled locations as absent and re-enables them from the list and the sheet", async () => {
    imported = true;
    shapesImported = true;
    overlapping = false;
    disabled = true;
    renderApp();
    expect(await screen.findByText("Add location polygons in Admin first")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Admin" }));
    fireEvent.change(screen.getByLabelText("Passphrase"), { target: { value: "changeme" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    const list = await screen.findByRole("list", { name: "Locations" });
    expect(list.textContent).toContain("Disabled");
    fireEvent.click(within(list).getByRole("button", { name: "Enable P" }));
    await vi.waitFor(() => expect(list.textContent).not.toContain("Disabled"));

    disabled = true;
    fireEvent.click(screen.getByRole("button", { name: "Coordinate Sheet" }));
    const sheet = within(screen.getByRole("region", { name: "Coordinate Sheet" }));
    // Any reload picks the new state up: saving the row does that.
    fireEvent.click(sheet.getByRole("button", { name: "Edit row P" }));
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));
    fireEvent.click(await sheet.findByRole("button", { name: "Enable P" }));
    await vi.waitFor(() => expect(sheet.queryByText("Disabled")).toBeNull());
    expect(disabled).toBe(false);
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
    const table = screen.getByRole("table", { name: "Route results" });
    expect(within(table).getByText("20.00%").className).toContain("text-amber-700");
    expect(screen.getByText("Signal gap > 2 h")).toBeTruthy();
    expect(screen.getByRole("list", { name: "Calculation warnings" }).textContent).toContain("no route");
    fireEvent.click(route);
    expect(screen.getByText("N/A")).toBeTruthy();
    expect(table.textContent).not.toContain("-0.000");

    fireEvent.click(screen.getByRole("tab", { name: "Map" }));
    await vi.waitFor(() => expect(screen.getByTestId("shown").textContent).toBe("Route_MV A_2026_10"));
    expect(fetch).toHaveBeenCalledWith("/api/results/lines?zoom=6");
  });

  it("shows KPIs for the filtered routes and offers recalculation when stale", async () => {
    imported = true;
    shapesImported = true;
    overlapping = false;
    results = { ...calculated, mode: "LQ-LQ", stale: true };
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Summary" }));

    expect((await screen.findByRole("group", { name: "Total actual" })).textContent).toContain("12.0");
    expect(screen.getByRole("group", { name: "Mean route deviation" }).textContent).toContain("20.00%");
    // 12 Nm actual and 10 Nm segmental over 1-3 Oct.
    const card = (name: string) => screen.getByRole("group", { name }).textContent;
    expect(card("Average actual")).toContain("4.00");
    expect(card("Average segmental")).toContain("3.33");
    expect(card("Average deviation")).toContain("0.67");
    expect(card("Average deviation %")).toContain("20.00%");
    fireEvent.change(screen.getByLabelText("Per day divisor"), { target: { value: "calendar" } });
    expect(card("Average actual")).toContain("0.39");
    expect(screen.getByRole("table", { name: "Vessel averages" }).textContent).toContain("MV A");
    expect(screen.queryByText("Actual vs segmental by date")).toBeNull();
    expect(screen.getByText("Actual vs segmental per vessel")).toBeTruthy();
    const filters = within(screen.getByRole("complementary", { name: "Result filters" }));
    fireEvent.click(await filters.findByRole("checkbox", { name: "MV A" }));
    expect(screen.getByRole("group", { name: "Routes" }).textContent).toContain("0");
    // Nothing to export: no address to download from.
    expect(screen.getByText("Routes CSV").closest("a")!.getAttribute("href")).toBeNull();
    fireEvent.click(filters.getByRole("checkbox", { name: "MV A" }));
    // Months work like vessels and routes: all ticked to start, All unticks every month.
    const months = within(filters.getByRole("group", { name: "Months" }));
    expect((months.getByRole("checkbox", { name: "Oct" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(months.getByRole("checkbox", { name: "All months" }));
    expect((months.getByRole("checkbox", { name: "Oct" }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByRole("group", { name: "Routes" }).textContent).toContain("0");
    fireEvent.click(months.getByRole("checkbox", { name: "All months" }));
    expect(screen.getByRole("group", { name: "Routes" }).textContent).toContain("1");
    for (const [label, file] of [["Vessels CSV", "vessels_LQ-LQ.csv"], ["Routes CSV", "routes_LQ-LQ.csv"], ["Legs CSV", "legs_LQ-LQ.csv"]]) {
      const link = screen.getByRole("link", { name: label });
      expect([link.getAttribute("download"), link.getAttribute("href")]).toEqual([file, "blob:csv"]);
    }
    fireEvent.click(filters.getByRole("checkbox", { name: "MV A" }));

    fireEvent.click(screen.getByRole("button", { name: "Calculate again" }));
    await vi.waitFor(() => expect(screen.queryByText("Stale")).toBeNull());
    expect(screen.getByRole("heading", { name: /LQ-LQ results/ })).toBeTruthy(); // same mode as before
  });

  it("plays the vessels chosen on the Playback tab without calculating", async () => {
    imported = true;
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Playback" }));
    const dock = within(await screen.findByRole("region", { name: "Playback" }));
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
    expect(screen.queryByRole("button", { name: "Close playback" })).toBeNull();
  });

  it("saves the halo ranges and refuses an upside-down range", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Playback" }));
    const ranges = within(screen.getByRole("list", { name: "Halo ranges" }));
    expect(ranges.getAllByRole("listitem")).toHaveLength(4);
    expect(ranges.getByLabelText<HTMLInputElement>("Range 4 to").value).toBe("50");

    fireEvent.click(screen.getByRole("checkbox", { name: "Show halo" }));
    await vi.waitFor(() => expect((halo as { enabled: boolean }).enabled).toBe(true));
    fireEvent.change(ranges.getByLabelText("Range 1 to"), { target: { value: "1.5" } });
    await vi.waitFor(() => expect((halo as { ranges: { max: number }[] }).ranges[0].max).toBe(1.5));

    fireEvent.click(screen.getByRole("button", { name: "Remove range 4" }));
    await vi.waitFor(() => expect((halo as { ranges: unknown[] }).ranges).toHaveLength(3));

    fireEvent.change(ranges.getByLabelText("Range 1 to"), { target: { value: "0" } }); // not above its start
    expect(screen.getByText(/Changes are not saved until fixed/)).toBeTruthy();
    expect((halo as { ranges: { max: number }[] }).ranges[0].max).toBe(1.5);
  });
});
