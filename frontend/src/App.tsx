import { Anchor } from "lucide-react";
import { useEffect, useState } from "react";

import FilterPanel from "./components/FilterPanel";
import LeftPanel from "./components/LeftPanel";
import QualityReport from "./components/QualityReport";
import { useToast } from "./components/Toasts";
import { fetchHealth, SERVER_DOWN } from "./lib/api";
import { vesselColors } from "./lib/colors";
import { NO_FILTERS, visibleIds } from "./lib/filters";
import { useTelemetry } from "./lib/useTelemetry";
import AdminView from "./views/AdminView";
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
  const colors = vesselColors(telemetry.datasets.map((d) => d.vessel));
  const dataKey = telemetry.datasets.map((d) => d.id).sort().join();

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
              onClick={() => setTab(name)}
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
        <div className={`absolute inset-0 flex ${tab === "Map" ? "" : "invisible"}`}>
          <LeftPanel
            open={panelOpen}
            onToggle={() => setPanelOpen((open) => !open)}
            datasets={telemetry.datasets}
            importing={telemetry.importing}
            onFiles={telemetry.importFiles}
            onReport={telemetry.setReportId}
          >
            {telemetry.datasets.length > 0 ? <FilterPanel colors={colors} filters={filters} onChange={setFilters} /> : undefined}
          </LeftPanel>
          <MapView
            routes={telemetry.routes}
            visible={visibleIds(telemetry.datasets, filters)}
            colors={colors}
            dataKey={dataKey}
            onView={telemetry.setView}
          />
          {telemetry.report && (
            <QualityReport
              dataset={telemetry.report}
              excludeSpikes={telemetry.excludeSpikes}
              onExcludeSpikes={telemetry.changeExcludeSpikes}
              onClose={() => telemetry.setReportId(null)}
            />
          )}
        </div>
        {tab === "Admin" && <AdminView />}
        {tab === "Summary" && <SummaryView />}
      </main>
    </div>
  );
}
