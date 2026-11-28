import { useCallback, useEffect, useState } from "react";

import { useToast } from "../components/Toasts";
import { fetchAdmin, fetchLocations, importShapefile, SERVER_DOWN, type Location, type ShapefileReport } from "./api";

export function useLocations() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [report, setReport] = useState<ShapefileReport | null>(null);
  const [focus, setFocus] = useState<Location[]>([]); // the map zooms to these
  const toast = useToast();

  const reload = useCallback(async () => {
    try {
      const next = await fetchLocations();
      setLocations(next);
      return next;
    } catch {
      toast("error", SERVER_DOWN);
      return [];
    }
  }, [toast]);

  useEffect(() => {
    reload();
    fetchAdmin().then(
      (admin) => setUnlocked(admin.unlocked),
      () => {}, // the health check already reports a dead server
    );
  }, [reload]);

  async function importFiles(files: File[]) {
    try {
      const known = new Set(locations.map((l) => l.id));
      const result = await importShapefile(files);
      setReport(result);
      toast(result.imported ? "success" : "warning", `Imported ${result.imported} location(s), rejected ${result.rejected.length}.`);
      setFocus((await reload()).filter((l) => !known.has(l.id)));
    } catch (error) {
      setReport(null);
      toast("error", error instanceof Error ? error.message : "Shapefile import failed.");
    }
  }

  return { locations, unlocked, setUnlocked, report, focus, importFiles, reload };
}
