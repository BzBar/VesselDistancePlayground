import L, { latLngBounds } from "leaflet";
import { Ship } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { MapContainer, ScaleControl, TileLayer, useMap, useMapEvents, ZoomControl } from "react-leaflet";

import MeasureTools from "../components/MeasureTools";
import PlaybackDock, { type DayRange } from "../components/PlaybackDock";
import PlaybackHud from "../components/PlaybackHud";
import PlaybackLayer from "../components/PlaybackLayer";
import PolygonLayer, { type OpenMenu } from "../components/PolygonLayer";
import PolygonMenu, { type PolygonActions } from "../components/PolygonMenu";
import RouteLayer from "../components/RouteLayer";
import ShapeEditor, { type Draft, type DrawShape } from "../components/ShapeEditor";
import { useToast } from "../components/Toasts";
import VectorBasemap from "../components/VectorBasemap";
import type { Geometry, Location, Overlap, Route, VesselSymbol, View } from "../lib/api";
import { BASEMAPS, type Basemap } from "../lib/basemaps";
import type { Halo } from "../lib/halo";
import type { Clock } from "../lib/clock";
import { toLatLngs } from "../lib/geometry";
import type { VesselDay } from "../lib/playback";
import type { Focus } from "../lib/useLocations";

const GULF_OF_THAILAND: [number, number] = [9.0, 101.0];
const STORAGE_KEY = "vdp.basemap";

function savedBasemap(): Basemap["id"] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return BASEMAPS.find((b) => b.id === saved)?.id ?? "light";
  } catch {
    return "light";
  }
}

/** Redraw when the container changes size (panel collapse, window resize). */
function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

/** Zoom level from which only the visible part of each line is requested. */
const CLIP_ZOOM = 10;

/** Report the view after each pan or zoom, and fit the map when the data set changes. */
function ViewSync({ routes, dataKey, onView }: { routes: Route[]; dataKey: string; onView: (view: View) => void }) {
  const map = useMapEvents({
    moveend: () => {
      const zoom = Math.round(map.getZoom());
      if (zoom < CLIP_ZOOM) return onView({ zoom });
      const area = map.getBounds().pad(0.5);
      onView({ zoom, bbox: [area.getSouth(), area.getWest(), area.getNorth(), area.getEast()] });
    },
  });
  const fitted = useRef("");
  useEffect(() => {
    // Wait for the lines of every dataset before fitting, and do it once per change.
    if (routes.map((r) => r.id).sort().join() !== dataKey || fitted.current === dataKey) return;
    fitted.current = dataKey;
    const bounds = latLngBounds(routes.flatMap((r) => r.bounds ?? []));
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
  }, [map, routes, dataKey]);
  return null;
}

/** Zoom to the given areas each time the list changes. */
function FocusLocations({ locations }: { locations: Focus[] }) {
  const map = useMap();
  useEffect(() => {
    const bounds = latLngBounds([]);
    locations.forEach((l) => bounds.extend(L.polygon(toLatLngs(l.geometry)).getBounds()));
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: locations[0]?.maxZoom ?? 12 });
  }, [map, locations]);
  return null;
}

function CloseOnMove({ onMove }: { onMove: () => void }) {
  useMapEvents({ movestart: onMove, zoomstart: onMove, resize: onMove });
  return null;
}

function CursorReadout() {
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  useMapEvents({
    mousemove: (event) => setPosition(event.latlng.wrap()),
    mouseout: () => setPosition(null),
  });
  return (
    <div className="glass absolute bottom-8 left-3 z-[1000] px-3 py-1 font-mono text-xs tabular-nums">
      {position ? `${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}` : "Lat, Lon (WGS 84)"}
    </div>
  );
}

export interface PlaybackProps {
  clock: Clock;
  vessels: VesselDay[];
  range: DayRange;
  halo: Halo;
}

interface Props {
  playback: PlaybackProps | null;
  routes: Route[]; // every dataset line, used to fit the map
  shown: Route[]; // lines to draw after filtering
  colors: Map<string, string>;
  symbols: VesselSymbol[];
  onSymbol: (vessel: string) => void;
  dataKey: string; // ids of all datasets
  onView: (view: View) => void;
  locations: Location[];
  focus: Focus[];
  onboarding: boolean;
  allLabels: boolean; // polygon names at every zoom
  actions: PolygonActions | null; // right-click menu of a location; null outside unlocked Admin
  overlaps: Overlap[];
  drawing: DrawShape | null;
  draft: Draft | null;
  onDrawn: (geometry: Geometry) => void;
  onReshaped: (geometry: Geometry) => void;
}

export default function MapView(props: Props) {
  const { playback, routes, shown, colors, dataKey, onView, locations, focus, onboarding, overlaps, draft } = props;
  const [basemapId, setBasemapId] = useState(savedBasemap);
  const toast = useToast();
  const basemap = BASEMAPS.find((b) => b.id === basemapId)!;
  const warn = useCallback((message: string) => toast("warning", message), [toast]);

  const [menu, setMenu] = useState<Parameters<OpenMenu>[0] | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const admin = props.actions !== null;
  useEffect(closeMenu, [admin, closeMenu]); // a tab change by keyboard presses nothing outside

  function choose(id: Basemap["id"]) {
    setBasemapId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* the choice is only a convenience */
    }
  }

  return (
    <div className={`relative min-w-0 flex-1 basemap-${basemapId}`}>
      <MapContainer
        center={GULF_OF_THAILAND}
        zoom={6}
        zoomControl={false}
        maxZoom={19} // a vector layer does not set one
        preferCanvas
        className="h-full w-full"
      >
        {basemap.layers.map((layer) =>
          layer.type === "vector" ? (
            <VectorBasemap key={layer.url} url={layer.url} attribution={layer.attribution} onError={warn} />
          ) : (
            <TileLayer
              key={layer.url}
              url={layer.url}
              attribution={layer.attribution}
              maxNativeZoom={layer.maxNativeZoom}
              maxZoom={19}
              eventHandlers={{ tileerror: () => warn("Basemap tiles are unavailable. Check the internet connection.") }}
            />
          ),
        )}
        <ZoomControl position="bottomright" />
        <ScaleControl position="bottomleft" imperial={false} />
        <ResizeWatcher />
        <MeasureTools suspended={!!props.drawing || !!draft} className={`top-16 ${playback ? "right-[16.5rem]" : "right-3"}`} />
        {!playback && <CursorReadout />}
        {/* The location being edited is drawn by the editor instead. */}
        <PolygonLayer locations={locations.filter((l) => l.id !== draft?.id)} overlaps={overlaps} onMenu={admin ? setMenu : undefined} allLabels={props.allLabels} />
        <CloseOnMove onMove={closeMenu} />
        <ShapeEditor drawing={props.drawing} draft={draft} onDrawn={props.onDrawn} onReshaped={props.onReshaped} />
        <FocusLocations locations={focus} />
        <ViewSync routes={routes} dataKey={dataKey} onView={onView} />
        {playback ? (
          <PlaybackLayer clock={playback.clock} vessels={playback.vessels} colors={colors} symbols={props.symbols} darkMap={basemapId !== "light"} halo={playback.halo} />
        ) : (
          <RouteLayer routes={shown} colors={colors} />
        )}
      </MapContainer>

      {menu && props.actions && <PolygonMenu key={`${menu.location.id}:${menu.x}:${menu.y}`} {...menu} actions={props.actions} onClose={closeMenu} />}

      {playback && (
        <>
          <PlaybackHud clock={playback.clock} vessels={playback.vessels} colors={colors} onSymbol={props.onSymbol} />
          <PlaybackDock clock={playback.clock} range={playback.range} />
        </>
      )}

      <div role="radiogroup" aria-label="Basemap" className="glass absolute top-3 right-3 z-[1000] flex gap-1 p-1">
        {BASEMAPS.map((b) => (
          <button
            key={b.id}
            role="radio"
            aria-checked={basemapId === b.id}
            onClick={() => choose(b.id)}
            className={`rounded-lg px-3 py-1 text-xs font-medium ${basemapId === b.id ? "bg-navy text-white" : "text-slate-600"}`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {onboarding && dataKey === "" && (
        <div className="pointer-events-none absolute inset-0 z-[900] grid place-items-center p-4">
          <div className="glass max-w-sm p-5 text-center">
            <Ship className="mx-auto mb-2 text-action" size={28} aria-hidden />
            <h2 className="mb-1 font-semibold">No telemetry yet</h2>
            <p className="text-sm text-slate-600">
              Import one vessel-month file with VesselName, Time, Latitude, Longitude, Speed and Heading to see its route here.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
