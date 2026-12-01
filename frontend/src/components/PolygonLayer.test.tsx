import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MapContainer } from "react-leaflet";
import { afterEach, expect, it, vi } from "vitest";

import PolygonLayer from "./PolygonLayer";

afterEach(cleanup);

it("hides labels below zoom 11 unless told to show them always", () => {
  const area = {
    id: 1, name: "Port", loc_type: "Port", name_cal: "C", lat: 9, lon: 101, disabled: false,
    geometry: { type: "Polygon" as const, coordinates: [[[101, 9], [101.1, 9], [101.1, 9.1], [101, 9]]] },
  };
  const map = (zoom: number, allLabels = false) =>
    render(
      <MapContainer center={[9, 101]} zoom={zoom}>
        <PolygonLayer locations={[area]} overlaps={[]} allLabels={allLabels} />
      </MapContainer>,
    );
  map(10);
  expect(screen.queryByText("Port")).toBeNull();
  cleanup();
  map(10, true);
  expect(screen.getByText("Port")).toBeTruthy();
  cleanup();
  map(11);
  expect(screen.getByText("Port")).toBeTruthy();
});

it("labels every location with its name, as text", () => {
  const location = (id: number, name: string) => ({
    id, name, loc_type: "Port", name_cal: `C${id}`, lat: 9, lon: 101, disabled: false,
    geometry: { type: "Polygon" as const, coordinates: [[[101, 9], [101.1, 9], [101.1, 9.1], [101, 9]]] },
  });
  render(
    <MapContainer center={[9, 101]} zoom={11}>
      <PolygonLayer locations={[location(1, "Port Songkhla"), location(2, "<b>raw</b>")]} overlaps={[]} />
    </MapContainer>,
  );
  expect(screen.getByText("Port Songkhla").className).toContain("polygon-label");
  expect(screen.getByText("<b>raw</b>")).toBeTruthy();
});

it("draws disabled areas dashed and reports a right-click", () => {
  const onMenu = vi.fn();
  const target = {
    id: 1, name: "Off", loc_type: "Port", name_cal: "C", lat: 9, lon: 101, disabled: true,
    geometry: { type: "Polygon" as const, coordinates: [[[101, 9], [101.1, 9], [101.1, 9.1], [101, 9]]] },
  };
  const { container } = render(
    <MapContainer center={[9, 101]} zoom={10}>
      <PolygonLayer locations={[target]} overlaps={[]} onMenu={onMenu} />
    </MapContainer>,
  );
  const path = container.querySelector("path")!;
  expect(path.getAttribute("stroke-dasharray")).toBe("6 4");
  fireEvent.contextMenu(path);
  expect(onMenu).toHaveBeenCalledWith(expect.objectContaining({ location: target }));
});
