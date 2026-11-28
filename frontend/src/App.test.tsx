import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { ToastProvider } from "./components/Toasts";

// Leaflet needs real layout; the map itself is checked in the browser.
vi.mock("./views/MapView", () => ({ default: () => <div>map</div> }));

const renderApp = () =>
  render(
    <ToastProvider>
      <App />
    </ToastProvider>,
  );

const reply = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const dataset = { id: 1, vessel: "MV A", month: "2026-10", points: 92 };
let imported = false;

function healthy(url: string, init?: RequestInit) {
  if (url === "/api/health") return reply({ status: "ok", schema_version: 2 });
  if (url === "/api/datasets") return reply(imported ? [dataset] : []);
  if (url === "/api/routes") return reply([]);
  if (init?.method === "POST" && url.endsWith("overwrite=false")) {
    return reply({ detail: { vessel: "MV A", month: "2026-10" } }, 409);
  }
  imported = true;
  return reply(dataset, 201);
}

const chooseFile = (name: string) =>
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [new File(["x"], name)] } });

beforeEach(() => {
  imported = false;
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
    expect(screen.getByText("Location master data")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Summary" }));
    expect(screen.getByText("No results yet")).toBeTruthy();
  });

  it("collapses and expands the 3-step panel", () => {
    renderApp();
    expect(screen.getByRole("complementary", { name: "Workflow" })).toBeTruthy();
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
    expect(await screen.findByText(/Imported MV A 2026-10: 92 points/)).toBeTruthy();
    expect(screen.getByRole("list", { name: "Imported data" }).textContent).toContain("92 pts");
  });

  it("refuses other file types without uploading", async () => {
    renderApp();
    chooseFile("a.xlsx");
    expect(await screen.findByText(/only .csv and .txt/)).toBeTruthy();
    expect(imported).toBe(false);
  });
});
