import { divIcon } from "leaflet";
import { Fragment } from "react";
import { Marker, Polyline, Tooltip } from "react-leaflet";

import type { Route } from "../lib/api";

const endIcon = (letter: "A" | "B", color: string) =>
  divIcon({
    className: "",
    html: `<span style="background:${color}" class="grid size-6 place-items-center rounded-full border-2 border-white text-xs font-bold text-white shadow">${letter}</span>`,
    iconSize: [24, 24],
    // Offset A and B so both stay visible when a voyage ends where it began.
    iconAnchor: letter === "A" ? [20, 12] : [4, 12],
  });

// Day mode gives thousands of routes; that many markers freeze the page.
const MARKED = 100;

interface Props {
  routes: Route[];
  colors: Map<string, string>;
}

export default function RouteLayer({ routes, colors }: Props) {
  const ends = routes.length <= MARKED;
  return routes.map((route) => {
    const color = colors.get(route.vessel);
    const label = route.unique_fk ?? `${route.vessel} ${route.month}`;
    return (
      <Fragment key={route.unique_fk ?? route.id}>
        <Polyline positions={route.lines} pathOptions={{ color, weight: 1.25 }}>
          <Tooltip sticky>{label}</Tooltip>
        </Polyline>
        {ends && route.start && <Marker position={route.start} icon={endIcon("A", color!)} title={`Start: ${label}`} />}
        {ends && route.end && <Marker position={route.end} icon={endIcon("B", color!)} title={`End: ${label}`} />}
      </Fragment>
    );
  });
}
