import { divIcon, latLngBounds, type Marker as LeafletMarker } from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { Marker, Polyline, Tooltip, useMap } from "react-leaflet";

import { useClock, type Clock } from "../lib/clock";
import { DAY_SECONDS, dayStart, pathBetween, positionAt, type Position, type VesselDay } from "../lib/playback";

/** A ship seen from above, bow pointing north. */
const shipIcon = (color: string) =>
  divIcon({
    className: "",
    html: `<svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 1 19 10v12H5V10Z" fill="${color}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });

function Ship({ name, color, position }: { name: string; color: string; position: Position }) {
  const marker = useRef<LeafletMarker>(null);
  const icon = useMemo(() => shipIcon(color), [color]);
  // Rotating the existing element is far cheaper than a new icon every frame.
  useEffect(() => {
    const drawing = marker.current?.getElement()?.firstElementChild as SVGElement | null | undefined;
    if (drawing) drawing.style.transform = `rotate(${position.course.toFixed(1)}deg)`;
  });
  return (
    <Marker ref={marker} position={[position.lat, position.lon]} icon={icon} opacity={position.held ? 0.4 : 1} title={name}>
      <Tooltip direction="top" offset={[0, -14]}>{name}</Tooltip>
    </Marker>
  );
}

interface Props {
  clock: Clock;
  vessels: VesselDay[];
  colors: Map<string, string>;
}

export default function PlaybackLayer({ clock, vessels, colors }: Props) {
  const { t, day, interval, follow } = useClock(clock, (s) => s);
  const map = useMap();
  const start = dayStart(day);
  // The whole day, drawn very faintly behind the window.
  const days = useMemo(() => vessels.map((v) => pathBetween(v, start, start + DAY_SECONDS - 1)), [vessels, start]);

  useEffect(() => {
    const bounds = latLngBounds(days.flat());
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], paddingBottomRight: [40, 140], maxZoom: 12 });
  }, [map, days]);

  // Camera lock: keep the followed vessel centred. It stays put while that vessel has no data.
  const target = vessels.find((v) => v.vessel === follow);
  const locked = target ? positionAt(target, t) : null;
  useEffect(() => {
    if (locked) map.panTo([locked.lat, locked.lon], { animate: false });
  }, [map, locked?.lat, locked?.lon]);

  return vessels.map((vessel, i) => {
    const color = colors.get(vessel.vessel) ?? "#0284c7";
    const position = positionAt(vessel, t);
    return (
      <span key={vessel.vessel}>
        <Polyline positions={days[i]} pathOptions={{ color, weight: 2, opacity: 0.18 }} interactive={false} />
        {/* The window never reaches back into the previous day. */}
        <Polyline positions={pathBetween(vessel, Math.max(start, t - interval), t)} pathOptions={{ color, weight: 4 }} interactive={false} />
        {position && <Ship name={vessel.vessel} color={color} position={position} />}
      </span>
    );
  });
}
