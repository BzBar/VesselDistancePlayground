import { useCallback, useEffect, useState } from "react";

import { useToast } from "../components/Toasts";
import { fetchDatasets, fetchRoutes, importTelemetry, SERVER_DOWN, type Dataset, type Route } from "./api";

export function useTelemetry() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [importing, setImporting] = useState(false);
  const toast = useToast();

  const reload = useCallback(async () => {
    try {
      const [nextDatasets, nextRoutes] = await Promise.all([fetchDatasets(), fetchRoutes()]);
      setDatasets(nextDatasets);
      setRoutes(nextRoutes);
    } catch {
      toast("error", SERVER_DOWN);
    }
  }, [toast]);

  useEffect(() => {
    reload();
  }, [reload]);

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
          const { vessel, month, points } = result.dataset;
          toast("success", `Imported ${vessel} ${month}: ${points.toLocaleString("en-US")} points.`);
          await reload();
        } else if (result.status === "rejected") {
          toast("error", `${file.name}: ${result.message}`);
        }
      } catch {
        toast("error", `${file.name}: import failed. Check that the application is still running.`);
      }
    }
    setImporting(false);
  }

  return { datasets, routes, importing, importFiles };
}
