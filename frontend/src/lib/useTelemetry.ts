import { useCallback, useEffect, useState } from "react";

import { useToast } from "../components/Toasts";
import { deleteDatasets, fetchDatasets, fetchRoutes, fetchSettings, importTelemetry, previewTelemetry, saveExcludeSpikes, saveHalo, SERVER_DOWN, type Dataset, type MappingChoice, type Route, type View } from "./api";
import { DEFAULT_HALO, type Halo } from "./halo";
import { headerKey, remember, useMappingDialog } from "./mapping";

const COLUMNS = ["VesselName", "Time", "Latitude", "Longitude", "Speed", "Heading"] as const;

export function useTelemetry() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [importing, setImporting] = useState(false);
  const [excludeSpikes, setExcludeSpikes] = useState(true);
  const [halo, setHalo] = useState<Halo>(DEFAULT_HALO);
  const [reportId, setReportId] = useState<number | null>(null);
  const [view, setView] = useState<View>({ zoom: 6 });
  const [version, setVersion] = useState(0); // bumped when stored data or settings change
  const toast = useToast();
  const { asking, ask } = useMappingDialog();

  const reload = useCallback(async () => {
    try {
      const [nextDatasets, settings] = await Promise.all([fetchDatasets(), fetchSettings()]);
      setExcludeSpikes(settings.exclude_spikes);
      setHalo(settings.halo ?? DEFAULT_HALO);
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
    const batch = new Map<string, MappingChoice>(); // choices made for this drop
    for (const file of files) {
      try {
        if (!/\.(csv|txt)$/i.test(file.name)) {
          toast("error", `${file.name}: only .csv and .txt files are supported.`);
          continue;
        }
        const found = await previewTelemetry(file);
        const key = headerKey("telemetry", found.headers);
        let choice = batch.get(key) ?? null;
        // A reused choice stays silent only if this file reads cleanly with it.
        const clean = choice && (await previewTelemetry(file, choice).then((p) => !p.bad_time && !p.note, () => false));
        if (!clean) {
          choice = await ask({ title: `Columns of ${file.name}`, storageKey: key, fields: COLUMNS, found, preview: (next) => previewTelemetry(file, next) });
        }
        if (!choice) {
          toast("info", `${file.name}: not imported.`);
          continue;
        }
        let result = await importTelemetry(file, false, choice);
        if (result.status === "exists") {
          // shortcut: the browser's own modal, replace it if a styled dialog is wanted.
          const confirmed = window.confirm(
            `Data for ${result.vessel} ${result.month} already exists. Overwrite existing records?`,
          );
          if (!confirmed) {
            batch.set(key, choice);
            remember(key, choice); // a reopened dialog starts from it
            toast("info", `${file.name}: kept the existing data.`);
            continue;
          }
          result = await importTelemetry(file, true, choice);
        }
        // A rejected choice is not kept, so the next file asks again.
        if (result.status === "imported") {
          batch.set(key, choice);
          remember(key, choice);
        }
        if (result.status === "imported") {
          const { id, vessel, month, retained } = result.dataset;
          toast("success", `Imported ${vessel} ${month}: ${retained.toLocaleString("en-US")} points.`);
          await reload();
          setReportId(id);
        } else if (result.status === "rejected") {
          toast("error", `${file.name}: ${result.message}`);
        }
      } catch (error) {
        // A TypeError is fetch failing; anything else carries the server's reason.
        const reason = error instanceof Error && !(error instanceof TypeError) ? error.message : "import failed. Check that the application is still running.";
        toast("error", `${file.name}: ${reason}`);
      }
    }
    setImporting(false);
  }

  async function removeDatasets(ids: number[]) {
    try {
      await deleteDatasets(ids);
      toast("success", `Deleted ${ids.length} import${ids.length === 1 ? "" : "s"}.`);
    } catch (error) {
      toast("error", error instanceof Error && !(error instanceof TypeError) ? error.message : SERVER_DOWN);
    }
    await reload(); // also after a failure: the list may have changed
  }

  async function changeHalo(next: Halo) {
    setHalo(next);
    try {
      await saveHalo(next);
    } catch {
      toast("error", "The setting was not saved.");
    }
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

  return { mapping: asking, datasets, routes, zoom: view.zoom, setView, importing, importFiles, removeDatasets, excludeSpikes, changeExcludeSpikes, halo, changeHalo, report, setReportId };
}
