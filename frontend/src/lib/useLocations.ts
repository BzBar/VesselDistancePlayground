import { useCallback, useEffect, useRef, useState } from "react";

import type { Draft, DrawShape } from "../components/ShapeEditor";
import { useToast } from "../components/Toasts";
import {
  applyResolution,
  fetchAdmin,
  fetchLocations,
  fetchOverlaps,
  deleteLocation,
  importShapefile,
  previewResolution,
  previewShapefile,
  saveLocation,
  setLocationDisabled,
  SERVER_DOWN,
  type Geometry,
  type Location,
  type LocationInput,
  type Overlap,
  type Resolution,
  type ShapefileReport,
} from "./api";
import { headerKey, remember, useMappingDialog } from "./mapping";

const ATTRIBUTES = ["Name", "LocType", "Name_Cal"] as const;

/** An area the map should zoom to. */
export type Focus = { geometry: Geometry; maxZoom?: number };

export function useLocations() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [report, setReport] = useState<ShapefileReport | null>(null);
  const [focus, setFocus] = useState<Focus[]>([]); // the map zooms to these
  const [overlaps, setOverlaps] = useState<Overlap[]>([]);
  const [drawing, setDrawing] = useState<DrawShape | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftKey = useRef(0);
  const [resolution, setResolution] = useState<Resolution | null>(null); // Auto Resolve preview
  const [resolving, setResolving] = useState(false);
  const request = useRef(0);
  const toast = useToast();
  const { asking, ask } = useMappingDialog();

  /** Drop the preview, and any still on its way. */
  const cancelResolution = useCallback(() => {
    request.current++;
    setResolution(null);
  }, []);

  const reload = useCallback(async () => {
    cancelResolution(); // a preview of the old locations is stale
    try {
      const [next, nextOverlaps] = await Promise.all([fetchLocations(), fetchOverlaps()]);
      setLocations(next);
      setOverlaps(nextOverlaps);
      return next;
    } catch {
      toast("error", SERVER_DOWN);
      return [];
    }
  }, [toast, cancelResolution]);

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
      const found = await previewShapefile(files);
      const key = headerKey("shapefile", found.headers);
      const name = files.find((f) => /\.shp$/i.test(f.name))?.name ?? files[0].name;
      const choice = await ask({ title: `Columns of ${name}`, storageKey: key, fields: ATTRIBUTES, found });
      if (!choice) return;
      const result = await importShapefile(files, choice.mapping);
      remember(key, choice);
      setReport(result);
      toast(result.imported ? "success" : "warning", `Imported ${result.imported} location(s), rejected ${result.rejected.length}.`);
      setFocus((await reload()).filter((l) => !known.has(l.id)));
    } catch (error) {
      setReport(null);
      toast("error", error instanceof Error ? error.message : "Shapefile import failed.");
    }
  }

  function startDrawing(shape: DrawShape | null) {
    cancelResolution();
    setDraft(null);
    setDrawing(shape);
  }

  function drawn(geometry: Geometry) {
    setDrawing(null);
    setDraft({ key: ++draftKey.current, name: "", loc_type: "", name_cal: "", geometry });
  }

  function edit({ id, name, loc_type, name_cal, geometry }: Location) {
    cancelResolution();
    setDrawing(null);
    setDraft({ key: ++draftKey.current, id, name, loc_type, name_cal, geometry });
    setFocus(locations.filter((l) => l.id === id));
  }

  // Overlaps can be tiny slivers, so allow a closer zoom than for whole locations.
  const showOverlap = ({ geometry }: Overlap) => setFocus([{ geometry, maxZoom: 18 }]);

  const reshaped = (geometry: Geometry) => setDraft((current) => current && { ...current, geometry });

  function stopEditing() {
    cancelResolution();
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

  async function setDisabled(location: Location, disabled: boolean) {
    try {
      await setLocationDisabled(location.id, disabled);
      toast("success", `${disabled ? "Disabled" : "Enabled"} ${location.name_cal}.`);
    } catch (error) {
      toast("error", message(error));
    }
    await reload();
  }

  async function autoResolve() {
    stopEditing();
    const mine = request.current;
    setResolving(true);
    try {
      const next = await previewResolution();
      if (mine === request.current) {
        setResolution(next);
        setFocus(next.changes.map(({ geometry }) => ({ geometry, maxZoom: 18 })));
      }
    } catch (error) {
      toast("error", message(error));
    }
    setResolving(false);
  }

  async function applyPreview() {
    if (!resolution) return;
    setResolving(true);
    try {
      await applyResolution(resolution.revision);
      toast("success", "Overlaps resolved.");
    } catch (error) {
      toast("error", message(error));
    }
    await reload(); // also drops the preview
    setResolving(false);
  }

  return {
    mapping: asking,
    resolution, resolving, autoResolve, applyPreview, cancelResolution,
    update, remove, setDisabled, showOverlap,
    locations, overlaps, unlocked, setUnlocked, report, focus, importFiles, reload,
    drawing, draft, setDraft, startDrawing, drawn, edit, reshaped, stopEditing, save,
  };
}
