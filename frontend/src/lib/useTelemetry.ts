import { useCallback, useEffect, useState } from "react";

import { useToast } from "../components/Toasts";
import { fetchDatasets, fetchRoutes, fetchSettings, importTelemetry, saveExcludeSpikes, SERVER_DOWN, type Dataset, type Route, type View } from "./api";

export function useTelemetry() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [importing, setImporting] = useState(false);
  const [excludeSpikes, setExcludeSpikes] = useState(true);
  const [reportId, setReportId] = useState<number | null>(null);
  const [view, setView] = useState<View>({ zoom: 6 });
  const [version, setVersion] = useState(0); // bumped when stored data or settings change
  const toast = useToast();

  const reload = useCallback(async () => {
    try {
      const [nextDatasets, settings] = await Promise.all([fetchDatasets(), fetchSettings()]);
      setExcludeSpikes(settings.exclude_spikes);
      setDatasets(nextDatasets);
      setVersion((v) => v + 1);
    } catch {
      toast("error", SERVER_DOWN);
    }
  }, [toast]);

  useEffect(() => {
    reload();
  }, [reload]);

  // Lines depend on the view, so they are fetched apart from the dataset list.
  useEffect(() => {
    let stale = false;
    fetchRoutes(view).then(
      (next) => !stale && setRoutes(next),
      () => !stale && toast("error", SERVER_DOWN),
    );
    return () => {
      stale = true;
    };
  }, [view, version, toast]);

  async function importFiles(files: File[]) {
    setImporting(true);
    for (const file of files) {
      try {
        if (!/\.(csv|txt)$/i.test(file.name)) {
          toast("error", `${file.name}: only .csv and .txt files are supported.`);
          continue;
        }
        let result = await importTelemetry(file, false);
        if (result.status === "exists") {
          // shortcut: the browser's own modal, replace it if a styled dialog is wanted.
          const confirmed = window.confirm(
            `Data for ${result.vessel} ${result.month} already exists. Overwrite existing records?`,
          );
          if (!confirmed) {
            toast("info", `${file.name}: kept the existing data.`);
            continue;
          }
          result = await importTelemetry(file, true);
        }
        if (result.status === "imported") {
          const { id, vessel, month, retained } = result.dataset;
          toast("success", `Imported ${vessel} ${month}: ${retained.toLocaleString("en-US")} points.`);
          await reload();
          setReportId(id);
        } else if (result.status === "rejected") {
          toast("error", `${file.name}: ${result.message}`);
        }
      } catch {
        toast("error", `${file.name}: import failed. Check that the application is still running.`);
      }
    }
    setImporting(false);
  }

  async function changeExcludeSpikes(value: boolean) {
    try {
      await saveExcludeSpikes(value);
      await reload();
    } catch {
      toast("error", "The setting was not saved.");
    }
  }

  const report = datasets.find((d) => d.id === reportId) ?? null;

  return { datasets, routes, zoom: view.zoom, setView, importing, importFiles, excludeSpikes, changeExcludeSpikes, report, setReportId };
}
