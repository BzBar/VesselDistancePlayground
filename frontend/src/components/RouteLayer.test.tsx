import { cleanup, render, screen } from "@testing-library/react";
import { MapContainer } from "react-leaflet";
import { afterEach, expect, it } from "vitest";

import RouteLayer from "./RouteLayer";

afterEach(cleanup);

const routes = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    unique_fk: `R${i}`, vessel: "A", lines: [[[9, 101], [9.1, 101.1]] as [number, number][]],
    start: [9, 101] as [number, number], end: [9.1, 101.1] as [number, number],
  }));
const draw = (count: number) =>
  render(
    <MapContainer center={[9, 101]} zoom={10}>
      <RouteLayer routes={routes(count)} colors={new Map([["A", "#000000"]])} />
    </MapContainer>,
  );

it("draws thin lines with A and B markers", () => {
  const { container } = draw(100);
  expect(container.querySelector("path.leaflet-interactive")!.getAttribute("stroke-width")).toBe("1.25");
  expect(screen.getAllByTitle(/^(Start|End): /)).toHaveLength(200);
});

it("leaves the markers out above 100 routes", () => {
  const { container } = draw(101);
  expect(container.querySelectorAll("path.leaflet-interactive")).toHaveLength(101);
  expect(screen.queryAllByTitle(/^(Start|End): /)).toHaveLength(0);
});
