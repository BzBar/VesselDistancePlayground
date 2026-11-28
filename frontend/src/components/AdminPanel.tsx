import { Upload } from "lucide-react";
import { useState } from "react";

import type { Location, ShapefileReport } from "../lib/api";
import SidePanel, { type PanelProps } from "./SidePanel";

interface Props extends PanelProps {
  locations: Location[];
  report: ShapefileReport | null;
  onFiles: (files: File[]) => Promise<void>;
}

export default function AdminPanel({ open, onToggle, locations, report, onFiles }: Props) {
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
      <p className="text-xs text-slate-500">
        <span className="font-mono tabular-nums">{locations.length}</span> location(s) stored.
      </p>
    </SidePanel>
  );
}
