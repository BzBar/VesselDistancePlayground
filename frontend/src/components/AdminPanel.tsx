import { Circle, Pencil, Pentagon, Square, Table, Upload } from "lucide-react";
import { useState } from "react";

import type { useLocations } from "../lib/useLocations";
import LocationForm from "./LocationForm";
import SidePanel, { type PanelProps } from "./SidePanel";

const SHAPES = [
  ["Rectangle", Square],
  ["Circle", Circle],
  ["Polygon", Pentagon],
] as const;

type Props = PanelProps & { spatial: ReturnType<typeof useLocations>; onSheet: () => void };

export default function AdminPanel({ open, onToggle, spatial, onSheet }: Props) {
  const { locations, overlaps, report, drawing, draft, importFiles: onFiles } = spatial;
  const [busy, setBusy] = useState(false);

  async function take(list: FileList | null) {
    if (!list?.length || busy) return;
    setBusy(true);
    await onFiles([...list]);
    setBusy(false);
  }

  return (
    <SidePanel open={open} onToggle={onToggle} label="Location admin">
      <section className="rounded-xl border border-slate-200 bg-white p-3">
        <h2 className="mb-3 text-sm font-semibold">Import shapefile</h2>
        <label
          onDrop={(event) => {
            event.preventDefault();
            take(event.dataTransfer.files);
          }}
          className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 focus-within:border-action hover:border-action"
        >
          <Upload size={20} aria-hidden />
          {busy ? "Importing..." : "Drop shapefile parts together"}
          <span className="text-xs">.shp .shx .dbf (.prj .cpg) with Name, LocType, Name_Cal</span>
          <input
            type="file"
            accept=".shp,.shx,.dbf,.prj,.cpg"
            multiple
            disabled={busy}
            className="sr-only"
            onChange={(event) => {
              take(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        {report && (report.rejected.length > 0 || report.warnings.length > 0) && (
          <ul aria-label="Import problems" className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs">
            {report.warnings.map((warning) => (
              <li key={warning} className="text-amber-700">{warning}</li>
            ))}
            {report.rejected.map(({ row, reason }) => (
              <li key={row} className="text-red-700">Row {row}: {reason}</li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-3">
        <h2 className="mb-2 text-sm font-semibold">Draw on map</h2>
        <div className="grid grid-cols-3 gap-2">
          {SHAPES.map(([shape, Icon]) => (
            <button
              key={shape}
              aria-pressed={drawing === shape}
              onClick={() => spatial.startDrawing(drawing === shape ? null : shape)}
              className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-xs ${drawing === shape ? "border-action bg-action text-white" : "border-slate-300"}`}
            >
              <Icon size={16} aria-hidden /> {shape}
            </button>
          ))}
        </div>
      </section>

      {draft && (
        <LocationForm key={draft.key} draft={draft} onChange={spatial.setDraft} onSave={spatial.save} onCancel={spatial.stopEditing} />
      )}

      {overlaps.length > 0 && (
        <section role="alert" className="rounded-xl border border-alert bg-red-50 p-3 text-xs text-red-800">
          <h2 className="mb-1 text-sm font-semibold">Overlapping locations</h2>
          <p className="mb-1">Edit their shapes. Calculation stays disabled until none overlap.</p>
          <ul>
            {overlaps.map(({ ids, names }) => (
              <li key={ids.join("-")} className="font-mono wrap-anywhere">{names[0]} ↔ {names[1]}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-3">
        <h2 className="mb-2 text-sm font-semibold">
          Locations (<span className="tabular-nums">{locations.length}</span>)
        </h2>
        <button onClick={onSheet} className="mb-2 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 py-1.5 text-xs font-semibold">
          <Table size={14} aria-hidden /> Coordinate Sheet
        </button>
        <ul aria-label="Locations" className="max-h-60 space-y-1 overflow-y-auto text-xs">
          {locations.map((location) => (
            <li key={location.id} className="flex items-center justify-between gap-2 rounded-md bg-slate-100 px-2 py-1">
              <span className="min-w-0 wrap-anywhere">
                {location.name_cal} <span className="text-slate-500">{location.loc_type}</span>
              </span>
              <button className="shrink-0" aria-label={`Edit ${location.name_cal}`} onClick={() => spatial.edit(location)}>
                <Pencil size={14} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </SidePanel>
  );
}
