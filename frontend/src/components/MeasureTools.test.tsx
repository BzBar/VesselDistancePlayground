import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import L from "leaflet";
import { MapContainer, useMap } from "react-leaflet";
import { afterEach, describe, expect, it } from "vitest";

import MeasureTools from "./MeasureTools";

afterEach(cleanup);

function setup(suspended = false) {
  let map!: L.Map;
  const Grab = () => ((map = useMap()), null);
  const view = (s: boolean) => (
    <MapContainer center={[0, 0]} zoom={5}>
      <Grab />
      <MeasureTools suspended={s} className="" />
    </MapContainer>
  );
  const { rerender } = render(view(suspended));
  const click = (lat: number, lng: number) => act(() => void map.fire("click", { latlng: L.latLng(lat, lng) }));
  return { click, suspend: (s: boolean) => rerender(view(s)) };
}

const tool = (name: string) => screen.getByRole("button", { name });
const result = () => screen.getByRole("status").textContent;

describe("MeasureTools", () => {
  it("measures distance in Nm by default and converts when the unit changes", () => {
    const { click } = setup();
    fireEvent.click(tool("Distance"));
    click(0, 0);
    click(0, 1);
    expect(result()).toBe("60.108 Nm"); // 111319.49 m / 1852
    fireEvent.change(screen.getByLabelText("Distance unit"), { target: { value: "km" } });
    expect(result()).toBe("111.319 km");
  });

  it("measures area in km2 by default", () => {
    const { click } = setup();
    fireEvent.click(tool("Area"));
    [[0, 0], [0, 1], [1, 1]].forEach(([a, b]) => click(a, b));
    expect(result()).toMatch(/^61\d\d\.\d{3} km²$/); // half of a 12308.78 km2 cell
    fireEvent.change(screen.getByLabelText("Area unit"), { target: { value: "ha" } });
    expect(result()).toMatch(/ ha$/);
  });

  it("shows the clicked coordinate as decimal degrees, DMS or DM", () => {
    const { click } = setup();
    fireEvent.click(tool("Coordinate"));
    click(9.5, 100.25);
    expect(result()).toBe("9.500000, 100.250000");
    fireEvent.change(screen.getByLabelText("Coordinate format"), { target: { value: "DMS" } });
    expect(result()).toBe(`9°30'00.00"N, 100°15'00.00"E`);
    fireEvent.change(screen.getByLabelText("Coordinate format"), { target: { value: "DM" } });
    expect(result()).toBe(`9°30.0000'N, 100°15.0000'E`);
  });

  it("ignores map clicks while no tool is chosen and clears on request", () => {
    const { click } = setup();
    click(0, 0);
    fireEvent.click(tool("Distance"));
    expect(result()).toBe("Click two or more points");
    click(0, 0);
    click(0, 1);
    fireEvent.click(tool("Clear"));
    expect(result()).toBe("Click two or more points");
  });

  it("is turned off while Admin is drawing so clicks go only to the drawing tool", () => {
    const { click, suspend } = setup();
    fireEvent.click(tool("Distance"));
    suspend(true);
    expect(screen.queryByRole("status")).toBeNull();
    expect((tool("Distance") as HTMLButtonElement).disabled).toBe(true);
    click(0, 0);
    suspend(false); // the chosen tool comes back with no stale points
    expect(result()).toBe("Click two or more points");
  });
});
