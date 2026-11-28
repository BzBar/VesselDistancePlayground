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

const healthy = () => Promise.resolve(new Response(JSON.stringify({ status: "ok", schema_version: 1 })));

beforeEach(() => {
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
});
