import { memo } from "react";
import { Polygon, Tooltip } from "react-leaflet";

import type { Location, Overlap } from "../lib/api";
import { toLatLngs } from "../lib/geometry";

function PolygonLayer({ locations, overlaps }: { locations: Location[]; overlaps: Overlap[] }) {
  return (
    <>
      {locations.map((location) => (
        <Polygon
          key={location.id}
          positions={toLatLngs(location.geometry)}
          pathOptions={{ color: "#0f766e", weight: 1.5, fillColor: "#14b8a6", fillOpacity: 0.25 }}
          // Routes stay on top of areas on the shared canvas.
          eventHandlers={{ add: (event) => event.target.bringToBack() }}
        >
          <Tooltip sticky>
            {location.name} · {location.loc_type}
          </Tooltip>
        </Polygon>
      ))}
      {overlaps.map((overlap) => (
        <Polygon
          key={overlap.ids.join("-") + JSON.stringify(overlap.geometry).length}
          positions={toLatLngs(overlap.geometry)}
          pathOptions={{ color: "#ef4444", weight: 2, fillOpacity: 0.55 }}
          interactive={false}
        />
      ))}
    </>
  );
}

export default memo(PolygonLayer);
