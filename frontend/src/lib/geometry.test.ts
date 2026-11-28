import L from "leaflet";
import { describe, expect, it } from "vitest";

import type { Geometry } from "./api";
import { toLatLngs } from "./geometry";

const ring = [[100, 7], [101, 7], [101, 8], [100, 7]];

describe("geometry through the map editor", () => {
  it.each<Geometry>([
    { type: "Polygon", coordinates: [ring] },
    { type: "MultiPolygon", coordinates: [[ring], [ring.map(([x, y]) => [x + 5, y])]] },
  ])("keeps the type and coordinates of a $type", (geometry) => {
    expect(L.polygon(toLatLngs(geometry)).toGeoJSON().geometry).toEqual(geometry);
  });
});
