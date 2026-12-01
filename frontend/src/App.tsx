import { Anchor } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import AdminPanel from "./components/AdminPanel";
import CoordinateSheet from "./components/CoordinateSheet";
import FilterPanel from "./components/FilterPanel";
import LeftPanel from "./components/LeftPanel";
import MappingDialog from "./components/MappingDialog";
import QualityReport from "./components/QualityReport";
import SymbolEditor from "./components/SymbolEditor";
import { useToast } from "./components/Toasts";
import { fetchHealth, SERVER_DOWN, type TimeWindow } from "./lib/api";
import { createClock, useClock } from "./lib/clock";
import { vesselColors } from "./lib/colors";
import { NO_FILTERS, visibleIds, visibleRoutes } from "./lib/filters";
import { dayOf } from "./lib/playback";
import type { Divisor } from "./lib/summary";
import { symbolOf } from "./lib/symbols";
import { useLocations } from "./lib/useLocations";
import { usePlayback } from "./lib/usePlayback";
import { useResults, useRouteLines, type Mode } from "./lib/useResults";
import { useSymbols } from "./lib/useSymbols";
import { useTelemetry } from "./lib/useTelemetry";
import AdminLock from "./views/AdminLock";
import MapView from "./views/MapView";
import SummaryView from "./views/SummaryView";

const TABS = ["Map", "Admin", "Summary"] as const;
type Tab = (typeof TABS)[number];
type Server = "connecting" | "online" | "offline";

const STATUS: Record<Server, { label: string; dot: string }> = {
  connecting: { label: "Connecting", dot: "bg-warn" },
  online: { label: "Local server ready", dot: "bg-ok" },
  offline: { label: "Local server unreachable", dot: "bg-alert" },
};

export default function App() {
  const [tab, setTab] = useState<Tab>("Map");
  const [panelOpen, setPanelOpen] = useState(true);
  const [server, setServer] = useState<Server>("connecting");
  const toast = useToast();
  const telemetry = useTelemetry();
  const [filters, setFilters] = useState(NO_FILTERS);
  const spatial = useLocations();
  const [sheetOpen, setSheetOpen] = useState(false);
  // A new value whenever polygons, data or settings have been reloaded.
  const spatialInputs = useMemo(() => ({}), [spatial.locations, telemetry.datasets]);
  const { results, calculating, run } = useResults(spatialInputs);
  const routeLines = useRouteLines(telemetry.zoom, results);
  const shownRoutes = visibleRoutes(results?.routes ?? [], filters);
  // With current results the map shows the ticked routes; otherwise the whole imported tracks.
  const current = results !== null && !results.stale;
  const picked = new Set(shownRoutes.map((r) => r.unique_fk));
  const [mode, setMode] = useState<Mode>("Month");
  const [divisor, setDivisor] = useState<Divisor>("route"); // kept across tab changes
  const [minRouteNm, setMinRouteNm] = useState("0"); // as typed
  const [timeWindow, setTimeWindow] = useState<TimeWindow>({ from_date: null, to_date: null, start_time: "08:00", end_time: "20:00" });
  const blocked = !telemetry.datasets.length
    ? "Import telemetry data to calculate distances"
    : mode === "Custom" && !(timeWindow.start_time && timeWindow.end_time)
      ? "Set a start time and an end time"
      : spatial.locations.every((l) => l.disabled)
      ? "Add location polygons in Admin first"
      : spatial.overlaps.length
        ? "Locations overlap. Fix their shapes in Admin."
        : "";

  const [clock] = useState(createClock);
  const [playbackWanted, setPlaybackWanted] = useState(false);
  const visible = telemetry.datasets.filter((d) => visibleIds(telemetry.datasets, filters).has(d.id));
  const playbackOpen = playbackWanted && visible.length > 0;
  const day = useClock(clock, (s) => s.day);
  const dayRange = visible.length
    ? { first: dayOf(Math.min(...visible.map((d) => d.start_ts))), last: dayOf(Math.max(...visible.map((d) => d.end_ts))) }
    : { first: "", last: "" };
  const vesselList = [...new Set(visible.map((d) => d.vessel))].join("\n");
  const vesselDays = usePlayback(playbackOpen ? day : "", vesselList, spatialInputs);

  const noPlay = visible.length
    ? ""
    : !telemetry.datasets.length
      ? "Import telemetry data to enable playback"
      : telemetry.datasets.every((d) => filters.hidden.has(d.vessel))
        ? "Select a vessel to enable playback"
        : "No data in the selected date range";

  function togglePlayback() {
    if (noPlay) return toast("warning", noPlay);
    if (playbackOpen) return setPlaybackWanted(false);
    const start = Math.min(...visible.map((d) => d.start_ts));
    // Start where the data starts, not at midnight.
    clock.set({ day: dayOf(start), t: start, playing: false, follow: null });
    setPlaybackWanted(true);
  }

  async function calculateNow(wanted: Mode = mode, params: Partial<TimeWindow> | undefined = wanted === "Custom" ? timeWindow : undefined) {
    if (!(await run(wanted, params))) return;
    setFilters((current) => ({ ...current, unticked: new Set() })); // every new route starts ticked
    setTab("Summary");
  }
  const vesselNames = telemetry.datasets.map((d) => d.vessel);
  const { symbols, save: saveSymbol } = useSymbols();
  const [symbolFor, setSymbolFor] = useState<string | null>(null); // vessel whose symbol is being edited
  const colors = vesselColors(vesselNames, symbols);
  const dataKey = telemetry.datasets.map((d) => d.id).sort().join();
  const admin = tab === "Admin" && spatial.unlocked;
  // An Auto Resolve preview replaces the shapes on the map; only pairs left alone stay red.
  const preview = spatial.resolution;
  const newShapes = new Map(preview?.changes.map((c) => [c.id, c.geometry]));
  const mapLocations = spatial.locations.map((l) => (newShapes.has(l.id) ? { ...l, geometry: newShapes.get(l.id)! } : l));
  const mapOverlaps = preview
    ? spatial.overlaps.filter((o) => preview.pairs.some((p) => !p.method && p.ids.join() === o.ids.join()))
    : spatial.overlaps;
  const panel = { open: panelOpen, onToggle: () => setPanelOpen((open) => !open) };

  useEffect(() => {
    let cancelled = false;
    fetchHealth().then(
      () => !cancelled && setServer("online"),
      () => {
        if (cancelled) return;
        setServer("offline");
        toast("error", SERVER_DOWN);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [toast]);

  // A file dropped outside the drop zone must not make the browser navigate away.
  useEffect(() => {
    const block = (event: DragEvent) => event.preventDefault();
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  const filterPanel = (fill?: boolean) =>
    telemetry.datasets.length > 0 ? (
      <FilterPanel fill={fill} colors={colors} symbols={symbols} onSymbol={setSymbolFor} filters={filters} onChange={setFilters} routes={results?.routes ?? []} />
    ) : undefined;

  return (
    <div className="flex h-full flex-col bg-panel font-sans text-navy">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 bg-navy px-4 text-white">
        <h1 className="flex items-center gap-2 text-sm font-semibold">
          <Anchor size={18} aria-hidden />
          <span className="hidden sm:inline">Vessel Distance Playground</span>
        </h1>
        <nav role="tablist" className="flex rounded-lg bg-white/10 p-1">
          {TABS.map((name) => (
            <button
              key={name}
              role="tab"
              aria-selected={tab === name}
              onClick={() => {
                if (name !== "Admin") spatial.stopEditing(); // unsaved shapes are discarded
                setTab(name);
              }}
              className={`rounded-md px-4 py-1 text-sm font-medium ${
                tab === name ? "bg-action text-white" : "text-slate-300 hover:text-white"
              }`}
            >
              {name}
            </button>
          ))}
        </nav>
        <p role="status" className="flex items-center gap-2 text-xs text-slate-300">
          <span className={`size-2 rounded-full ${STATUS[server].dot}`} aria-hidden />
          <span className="hidden md:inline">{STATUS[server].label}</span>
        </p>
      </header>

      <main className="relative min-h-0 flex-1">
        {/* The map stays mounted so its position survives tab changes. */}
        <div className={`absolute inset-0 flex ${tab === "Summary" ? "invisible" : ""}`}>
          {admin ? (
            <AdminPanel {...panel} spatial={spatial} onSheet={() => setSheetOpen(true)} />
          ) : (
            <LeftPanel
              {...panel}
              datasets={telemetry.datasets}
              importing={telemetry.importing}
              onFiles={telemetry.importFiles}
              onReport={telemetry.setReportId}
            mode={mode}
            onMode={setMode}
            timeWindow={timeWindow}
            onTimeWindow={setTimeWindow}
            blocked={blocked}
            calculating={calculating}
            onCalculate={() => calculateNow()}
            noPlay={noPlay}
            playing={playbackOpen}
            onPlayback={togglePlayback}
            >
              {filterPanel()}
            </LeftPanel>
          )}
          <MapView
            playback={
              playbackOpen && tab === "Map"
                ? { clock, vessels: vesselDays, range: dayRange, onClose: () => setPlaybackWanted(false) }
                : null
            }
            locations={mapLocations}
            focus={spatial.focus}
            overlaps={mapOverlaps}
            drawing={spatial.drawing}
            draft={spatial.draft}
            onDrawn={spatial.drawn}
            onReshaped={spatial.reshaped}
            onboarding={tab === "Map"}
            allLabels={tab === "Admin"}
            actions={admin && !preview ? spatial : null} // no editing a previewed shape
            routes={telemetry.routes}
            shown={
              current
                ? routeLines.filter((l) => picked.has(l.unique_fk!))
                : telemetry.routes.filter((r) => visibleIds(telemetry.datasets, filters).has(r.id!))
            }
            colors={colors}
            symbols={symbols}
            onSymbol={setSymbolFor}
            dataKey={dataKey}
            onView={telemetry.setView}
          />
          {tab === "Map" && telemetry.report && !playbackOpen && (
            <QualityReport
              dataset={telemetry.report}
              excludeSpikes={telemetry.excludeSpikes}
              onExcludeSpikes={telemetry.changeExcludeSpikes}
              onClose={() => telemetry.setReportId(null)}
              changes={spatialInputs}
            />
          )}
        </div>
        {admin && sheetOpen && (
          <CoordinateSheet locations={spatial.locations} onSave={spatial.update} onEnable={(l) => spatial.setDisabled(l, false)} onDelete={spatial.remove} onClose={() => setSheetOpen(false)} />
        )}
        {tab === "Admin" && !spatial.unlocked && (
          <AdminLock onUnlocked={() => spatial.setUnlocked(true)} onCancel={() => setTab("Map")} />
        )}
        {telemetry.mapping && <MappingDialog {...telemetry.mapping} />}
        {spatial.mapping && <MappingDialog {...spatial.mapping} />}
        {symbolFor !== null && (
          <SymbolEditor
            symbol={{ ...symbolOf(symbols, symbolFor), vessel: symbolFor }}
            defaultColor={vesselColors(vesselNames).get(symbolFor)!}
            onSave={async (symbol) => (await saveSymbol(symbol)) && setSymbolFor(null)}
            onClose={() => setSymbolFor(null)}
          />
        )}
        {tab === "Summary" && (
          <SummaryView
            results={results}
            routes={shownRoutes}
            filters={filterPanel(true)}
            divisor={divisor}
            onDivisor={setDivisor}
            minRouteNm={minRouteNm}
            onMinRouteNm={setMinRouteNm}
            calculating={calculating}
            onRecalculate={() => calculateNow(results!.mode as Mode, results!.params)}
          />
        )}
      </main>
    </div>
  );
}
