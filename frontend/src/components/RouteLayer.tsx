import { divIcon, latLngBounds } from "leaflet";
import { useEffect, useMemo } from "react";
import { Marker, Polyline, Tooltip, useMap } from "react-leaflet";

import type { Route } from "../lib/api";
import { vesselColors } from "../lib/colors";

const endIcon = (letter: "A" | "B", color: string) =>
  divIcon({
    className: "",
    html: `<span style="background:${color}" class="grid size-6 place-items-center rounded-full border-2 border-white text-xs font-bold text-white shadow">${letter}</span>`,
    iconSize: [24, 24],
    // Offset A and B so both stay visible when a voyage ends where it began.
    iconAnchor: letter === "A" ? [20, 12] : [4, 12],
  });

export default function RouteLayer({ routes: all }: { routes: Route[] }) {
  const map = useMap();
  // A dataset whose points are all excluded spikes has nothing to draw.
  const routes = useMemo(() => all.filter((r) => r.coords.length > 0), [all]);
  const colors = vesselColors(routes.map((r) => r.vessel));

  // Show everything whenever the set of datasets changes.
  useEffect(() => {
    const bounds = latLngBounds(routes.flatMap((r) => r.coords));
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
  }, [map, routes]);

  return routes.map((route) => {
    const color = colors.get(route.vessel)!;
    const label = `${route.vessel} ${route.month}`;
    return (
      <span key={route.id}>
        <Polyline positions={route.coords} pathOptions={{ color, weight: 2.5 }}>
          <Tooltip sticky>{label}</Tooltip>
        </Polyline>
        <Marker position={route.coords[0]} icon={endIcon("A", color)} title={`Start: ${label}`} />
        <Marker position={route.coords[route.coords.length - 1]} icon={endIcon("B", color)} title={`End: ${label}`} />
      </span>
    );
  });
}
