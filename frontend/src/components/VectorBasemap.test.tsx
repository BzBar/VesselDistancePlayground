import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import VectorBasemap from "./VectorBasemap";

// jsdom has no WebGL, so the vector layer is a stub.
const gl = vi.hoisted(() => ({ on: vi.fn(), addTo: vi.fn(), remove: vi.fn(), create: vi.fn() }));
vi.mock("@maplibre/maplibre-gl-leaflet", () => ({
  maplibreGL: (options: unknown) => {
    gl.create(options);
    return { addTo: gl.addTo, remove: gl.remove, getMaplibreMap: () => ({ on: gl.on }) };
  },
}));
vi.mock("maplibre-gl", () => ({ setWorkerUrl: vi.fn() }));
vi.mock("react-leaflet", () => {
  const map = {};
  return { useMap: () => map };
});

const webgl = (context: object | null) =>
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);

beforeEach(() => void webgl({}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("adds one credit, reports load errors and removes the layer on switch", () => {
  const onError = vi.fn();
  const view = render(<VectorBasemap url="style-a" attribution="credit" onError={onError} />);
  expect(gl.create).toHaveBeenCalledWith({ style: "style-a", attributionControl: { customAttribution: "credit" } });
  gl.on.mock.calls[0][1]();
  expect(gl.on.mock.calls[0][0]).toBe("error");
  expect(onError).toHaveBeenCalledWith("Basemap tiles are unavailable. Check the internet connection.");

  view.rerender(<VectorBasemap url="style-b" attribution="credit" onError={onError} />);
  expect(gl.remove).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(gl.remove).toHaveBeenCalledTimes(2);
});

it("says so instead of crashing when WebGL 2 is missing", () => {
  // MapLibre 6 cannot draw with WebGL 1.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((type: string) => (type === "webgl" ? {} : null)) as never);
  const onError = vi.fn();
  render(<VectorBasemap url="style-a" attribution="credit" onError={onError} />).unmount();
  expect(gl.create).not.toHaveBeenCalled();
  expect(onError).toHaveBeenCalledWith(expect.stringContaining("WebGL"));
});
