import { useCallback, useEffect, useRef, useState } from "react";

import type { Draft, DrawShape } from "../components/ShapeEditor";
import { useToast } from "../components/Toasts";
import {
  fetchAdmin,
  fetchLocations,
  fetchOverlaps,
  importShapefile,
  saveLocation,
  SERVER_DOWN,
  type Geometry,
  type Location,
  type Overlap,
  type ShapefileReport,
} from "./api";

export function useLocations() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [report, setReport] = useState<ShapefileReport | null>(null);
  const [focus, setFocus] = useState<Location[]>([]); // the map zooms to these
  const [overlaps, setOverlaps] = useState<Overlap[]>([]);
  const [drawing, setDrawing] = useState<DrawShape | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftKey = useRef(0);
  const toast = useToast();

  const reload = useCallback(async () => {
    try {
      const [next, nextOverlaps] = await Promise.all([fetchLocations(), fetchOverlaps()]);
      setLocations(next);
      setOverlaps(nextOverlaps);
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

  function startDrawing(shape: DrawShape | null) {
    setDraft(null);
    setDrawing(shape);
  }

  function drawn(geometry: Geometry) {
    setDrawing(null);
    setDraft({ key: ++draftKey.current, name: "", loc_type: "", name_cal: "", geometry });
  }

  function edit({ id, name, loc_type, name_cal, geometry }: Location) {
    setDrawing(null);
    setDraft({ key: ++draftKey.current, id, name, loc_type, name_cal, geometry });
    setFocus(locations.filter((l) => l.id === id));
  }

  const reshaped = (geometry: Geometry) => setDraft((current) => current && { ...current, geometry });

  function stopEditing() {
    setDrawing(null);
    setDraft(null);
  }

  async function save(next: Draft) {
    try {
      await saveLocation(next, next.id);
      stopEditing();
      toast("success", `Saved ${next.name_cal.trim()}.`);
      await reload();
    } catch (error) {
      toast("error", error instanceof Error ? error.message : "The location was not saved.");
    }
  }

  return {
    locations, overlaps, unlocked, setUnlocked, report, focus, importFiles, reload,
    drawing, draft, setDraft, startDrawing, drawn, edit, reshaped, stopEditing, save,
  };
}
