import { cleanup, render } from "@testing-library/react";
import L from "leaflet";
import { MapContainer, useMap } from "react-leaflet";
import { afterEach, expect, it, vi } from "vitest";

// Imported after Leaflet: Geoman extends the global L.
import ShapeEditor from "./ShapeEditor";

afterEach(cleanup);

it("moves the whole polygon by its inside and keeps the vertex handles on it", () => {
  let map!: L.Map;
  const Grab = () => ((map = useMap()), null);
  const onReshaped = vi.fn();
  const draft = {
    key: 1, name: "A", loc_type: "Port", name_cal: "A",
    geometry: { type: "Polygon" as const, coordinates: [[[101, 9], [101.1, 9], [101.1, 9.1], [101, 9]]] },
  };
  render(
    <MapContainer center={[9, 101]} zoom={10}>
      <Grab />
      <ShapeEditor drawing={null} draft={draft} onDrawn={() => {}} onReshaped={onReshaped} />
    </MapContainer>,
  );
  const layers: L.Layer[] = [];
  map.eachLayer((l) => layers.push(l));
  const polygon = layers.find((l) => l instanceof L.Polygon) as L.Polygon;
  const pm = polygon.pm as unknown as { layerDragEnabled(): boolean };
  expect([polygon.pm.enabled(), pm.layerDragEnabled()]).toEqual([true, true]);

  polygon.setLatLngs([[[10, 102], [10, 102.1], [10.1, 102.1]]]);
  polygon.fire("pm:dragend");

  expect(onReshaped).toHaveBeenLastCalledWith({ type: "Polygon", coordinates: [[[102, 10], [102.1, 10], [102.1, 10.1], [102, 10]]] });
  const handles: string[] = [];
  map.eachLayer((l) => l instanceof L.Marker && handles.push(`${l.getLatLng().lat},${l.getLatLng().lng}`));
  expect(handles).toContain("10,102");
  expect(handles).not.toContain("9,101");
  expect(pm.layerDragEnabled()).toBe(true);
});
