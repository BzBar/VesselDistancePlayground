import { divIcon, latLngBounds, type Marker as LeafletMarker } from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { Marker, Polyline, Tooltip, useMap } from "react-leaflet";

import type { VesselSymbol } from "../lib/api";
import { useClock, type Clock } from "../lib/clock";
import { DAY_SECONDS, dayStart, pathBetween, positionAt, samplesBetween, type Position, type VesselDay } from "../lib/playback";
import { symbolOf, symbolSvg } from "../lib/symbols";
import TrackPoints from "./TrackPoints";

const shipIcon = (color: string, symbol: VesselSymbol) =>
  divIcon({
    className: "",
    html: symbolSvg(color, symbol),
    iconSize: [symbol.size, symbol.size],
    iconAnchor: [symbol.size / 2, symbol.size / 2],
  });

function Ship({ name, color, symbol, position }: { name: string; color: string; symbol: VesselSymbol; position: Position }) {
  const marker = useRef<LeafletMarker>(null);
  const icon = useMemo(() => shipIcon(color, symbol), [color, symbol.shape, symbol.size, symbol.style]);
  // Rotating the existing element is far cheaper than a new icon every frame.
  useEffect(() => {
    const drawing = marker.current?.getElement()?.firstElementChild as SVGElement | null | undefined;
    if (drawing) drawing.style.transform = `rotate(${position.course.toFixed(1)}deg)`;
  });
  return (
    <Marker ref={marker} position={[position.lat, position.lon]} icon={icon} opacity={position.held ? 0.4 : 1} title={name}>
      <Tooltip direction="top" offset={[0, -symbol.size / 2]}>{name}</Tooltip>
    </Marker>
  );
}

interface Props {
  clock: Clock;
  vessels: VesselDay[];
  colors: Map<string, string>;
  symbols: VesselSymbol[];
  darkMap: boolean;
}

export default function PlaybackLayer({ clock, vessels, colors, symbols, darkMap }: Props) {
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

  // Every position reported inside the interval, never reaching back into the previous day.
  const tracks = vessels.map((v) => ({
    color: colors.get(v.vessel) ?? "#0284c7",
    points: samplesBetween(v.points, Math.max(start, t - interval), t),
  }));

  const ships = vessels.map((vessel, i) => {
    const color = colors.get(vessel.vessel) ?? "#0284c7";
    const position = positionAt(vessel, t);
    return (
      <span key={vessel.vessel}>
        <Polyline positions={days[i]} pathOptions={{ color, weight: 2, opacity: 0.18 }} interactive={false} />
        {position && <Ship name={vessel.vessel} color={color} symbol={symbolOf(symbols, vessel.vessel)} position={position} />}
      </span>
    );
  });

  return (
    <>
      <TrackPoints tracks={tracks} darkMap={darkMap} />
      {ships}
    </>
  );
}
