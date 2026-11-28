import type { LatLngExpression } from "leaflet";
import { Polygon, Tooltip } from "react-leaflet";

import type { Location } from "../lib/api";

/** GeoJSON stores [lon, lat]; Leaflet wants [lat, lon]. */
export function toLatLngs({ geometry }: Location): LatLngExpression[][][] {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.map((rings) => rings.map((ring) => ring.map(([lon, lat]) => [lat, lon] as [number, number])));
}

export default function PolygonLayer({ locations }: { locations: Location[] }) {
  return locations.map((location) => (
    <Polygon
      key={location.id}
      positions={toLatLngs(location)}
      pathOptions={{ color: "#0f766e", weight: 1.5, fillColor: "#14b8a6", fillOpacity: 0.25 }}
      // Routes stay on top of areas on the shared canvas.
      eventHandlers={{ add: (event) => event.target.bringToBack() }}
    >
      <Tooltip sticky>
        {location.name} · {location.loc_type}
      </Tooltip>
    </Polygon>
  ));
}
