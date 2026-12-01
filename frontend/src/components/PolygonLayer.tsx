import L from "leaflet";
import { memo } from "react";
import { Marker, Polygon, Tooltip } from "react-leaflet";

import type { Location, Overlap } from "../lib/api";
import { toLatLngs } from "../lib/geometry";

const STYLE = { color: "#0f766e", weight: 1.5, fillColor: "#14b8a6", fillOpacity: 0.25, dashArray: undefined };
const DISABLED_STYLE = { color: "#64748b", weight: 1.5, fillColor: "#94a3b8", fillOpacity: 0.2, dashArray: "6 4" };

export type OpenMenu = (menu: { location: Location; x: number; y: number }) => void;

// An invisible anchor: the label is its permanent tooltip, so the name is rendered as text.
const ANCHOR = L.divIcon({ className: "", iconSize: [0, 0] });

interface Props {
  locations: Location[];
  overlaps: Overlap[];
  onMenu?: OpenMenu; // right-click; without it the browser's own menu appears
}

function PolygonLayer({ locations, overlaps, onMenu }: Props) {
  return (
    <>
      {locations.map((location) => (
        <Polygon
          key={location.id}
          positions={toLatLngs(location.geometry)}
          pathOptions={location.disabled ? DISABLED_STYLE : STYLE}
          // Routes stay on top of areas on the shared canvas.
          eventHandlers={{
            add: (event) => event.target.bringToBack(),
            ...(onMenu && {
              contextmenu: (event: L.LeafletMouseEvent) => {
                L.DomEvent.preventDefault(event.originalEvent);
                onMenu({ location, ...event.containerPoint });
              },
            }),
          }}
        >
          <Tooltip sticky>
            {location.name} · {location.loc_type}
            {location.disabled && " · Disabled"}
          </Tooltip>
        </Polygon>
      ))}
      {locations.map((location) => (
        <Marker
          key={location.id}
          position={[location.lat, location.lon]}
          icon={ANCHOR}
          interactive={false}
          keyboard={false}
          pmIgnore
          snapIgnore
        >
          <Tooltip permanent direction="center" className="polygon-label">
            {location.name}
          </Tooltip>
        </Marker>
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
