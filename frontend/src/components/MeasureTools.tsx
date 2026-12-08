import L from "leaflet";
import { Ruler } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useMap, useMapEvents } from "react-leaflet";

import { fixed } from "../lib/format";
import { AREA_UNITS, DISTANCE_UNITS, formatCoordinate, geodesicAreaM2, pathDistanceM, type CoordinateFormat, type Point } from "../lib/measure";

type Tool = "Distance" | "Area" | "Coordinate";
const TOOLS: Tool[] = ["Distance", "Area", "Coordinate"];
const COORDINATE_FORMATS: [CoordinateFormat, string][] = [
  ["DD", "Decimal degrees"],
  ["DMS", "Degrees, minutes, seconds"],
  ["DM", "Degrees, decimal minutes"],
];
const STYLE = { interactive: false, color: "#f59e0b", weight: 3, dashArray: "6 4", fillOpacity: 0.15 };

/** Click-to-measure widget. `suspended` (Admin drawing or editing a shape) turns the tool off so clicks never reach both. */
export default function MeasureTools({ suspended, className }: { suspended: boolean; className: string }) {
  const map = useMap();
  const box = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [distanceUnit, setDistanceUnit] = useState<keyof typeof DISTANCE_UNITS>("Nm");
  const [areaUnit, setAreaUnit] = useState<keyof typeof AREA_UNITS>("km²");
  const [format, setFormat] = useState<CoordinateFormat>("DD");

  useEffect(() => {
    if (box.current) {
      L.DomEvent.disableClickPropagation(box.current);
      L.DomEvent.disableScrollPropagation(box.current);
    }
  }, []);

  const active = suspended ? null : tool;
  useEffect(() => {
    if (suspended) setPoints([]);
  }, [suspended]);

  useMapEvents({
    click: ({ latlng }) => {
      if (!active) return;
      const { lat, lng } = latlng.wrap();
      setPoints((old) => (active === "Coordinate" ? [[lat, lng]] : [...old, [lat, lng]]));
    },
  });

  useEffect(() => {
    if (!active) return;
    const container = map.getContainer();
    container.style.cursor = "crosshair";
    return () => void (container.style.cursor = "");
  }, [map, active]);

  // Draw what is being measured; vertices are plain dots, the path is dashed amber.
  useEffect(() => {
    if (!active || points.length === 0) return;
    const group = L.layerGroup().addTo(map);
    if (active === "Area" && points.length >= 3) L.polygon(points, STYLE).addTo(group);
    else if (points.length > 1) L.polyline(points, STYLE).addTo(group);
    points.forEach((p) => L.circleMarker(p, { radius: 4, color: "#f59e0b", fillColor: "#fff", fillOpacity: 1, weight: 2, interactive: false }).addTo(group));
    return () => void group.remove();
  }, [map, active, points]);

  function choose(next: Tool) {
    setPoints([]);
    setTool(tool === next ? null : next);
  }

  let result = "";
  if (active === "Distance" && points.length > 1) result = `${fixed(DISTANCE_UNITS[distanceUnit](pathDistanceM(points)), 3)} ${distanceUnit}`;
  if (active === "Area" && points.length > 2) result = `${fixed(AREA_UNITS[areaUnit](geodesicAreaM2(points)), 3)} ${areaUnit}`;
  if (active === "Coordinate" && points.length) result = formatCoordinate(points[0][0], points[0][1], format);

  return (
    <div ref={box} role="group" aria-label="Measurement tools" className={`glass absolute z-[1000] w-56 space-y-2 p-2 text-xs ${className}`}>
      <h2 className="flex items-center gap-1 font-semibold">
        <Ruler size={14} aria-hidden /> Measurement tools
      </h2>
      <div className="grid grid-cols-3 gap-1">
        {TOOLS.map((name) => (
          <button
            key={name}
            aria-pressed={active === name}
            disabled={suspended}
            title={suspended ? "Finish drawing in Admin to measure" : undefined}
            onClick={() => choose(name)}
            className={`rounded-lg border py-1 disabled:opacity-50 ${active === name ? "border-action bg-action text-white" : "border-slate-300"}`}
          >
            {name}
          </button>
        ))}
      </div>
      {active === "Distance" && (
        <Units label="Distance unit" value={distanceUnit} options={Object.keys(DISTANCE_UNITS)} onChange={(v) => setDistanceUnit(v as typeof distanceUnit)} />
      )}
      {active === "Area" && <Units label="Area unit" value={areaUnit} options={Object.keys(AREA_UNITS)} onChange={(v) => setAreaUnit(v as typeof areaUnit)} />}
      {active === "Coordinate" && (
        <Units label="Coordinate format" value={format} options={COORDINATE_FORMATS.map(([id]) => id)} labels={Object.fromEntries(COORDINATE_FORMATS)} onChange={(v) => setFormat(v as CoordinateFormat)} />
      )}
      {active && (
        <>
          <p role="status" className="min-h-5 font-mono text-sm tabular-nums wrap-anywhere">
            {result || (active === "Distance" ? "Click two or more points" : active === "Area" ? "Click three or more points" : "Click the map")}
          </p>
          <button onClick={() => setPoints([])} disabled={points.length === 0} className="w-full rounded-lg border border-slate-300 py-1 disabled:opacity-50">
            Clear
          </button>
        </>
      )}
    </div>
  );
}

function Units({ label, value, options, labels, onChange }: { label: string; value: string; options: string[]; labels?: Record<string, string>; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-2">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="rounded-md border border-slate-300 bg-white px-1 py-0.5">
        {options.map((o) => (
          <option key={o} value={o}>
            {labels?.[o] ?? o}
          </option>
        ))}
      </select>
    </label>
  );
}
