import { useCallback, useEffect, useRef, useState } from "react";

import type { Draft, DrawShape } from "../components/ShapeEditor";
import { useToast } from "../components/Toasts";
import {
  fetchAdmin,
  fetchLocations,
  fetchOverlaps,
  deleteLocation,
  importShapefile,
  saveLocation,
  SERVER_DOWN,
  type Geometry,
  type Location,
  type LocationInput,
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
      // Only ever unlocks, so a late reply cannot undo a passphrase just entered.
      (admin) => admin.unlocked && setUnlocked(true),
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

  const message = (error: unknown) => (error instanceof Error ? error.message : "The change was not saved.");

  /** Attribute edits from the Coordinate Sheet. */
  async function update(id: number, input: LocationInput): Promise<boolean> {
    try {
      await saveLocation(input, id);
      await reload();
      return true;
    } catch (error) {
      toast("error", message(error));
      return false;
    }
  }

  async function remove(location: Location) {
    if (!window.confirm(`Delete location ${location.name_cal}? This cannot be undone.`)) return;
    try {
      if (draft?.id === location.id) stopEditing();
      await deleteLocation(location.id);
      toast("success", `Deleted ${location.name_cal}.`);
    } catch (error) {
      toast("error", message(error));
    }
    await reload();
  }

  return {
    update, remove,
    locations, overlaps, unlocked, setUnlocked, report, focus, importFiles, reload,
    drawing, draft, setDraft, startDrawing, drawn, edit, reshaped, stopEditing, save,
  };
}
