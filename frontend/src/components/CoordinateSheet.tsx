import { Download, Pencil, Trash2, X } from "lucide-react";
import { Fragment, useState, type FormEvent } from "react";

import type { Location, LocationInput } from "../lib/api";

const COLUMNS = ["LocationName", "LocationType", "Name for calculating", "Latitude", "Longitude"];
const FIELDS = ["name", "loc_type", "name_cal"] as const;

interface Props {
  locations: Location[];
  onSave: (id: number, input: LocationInput) => Promise<boolean>;
  onDelete: (location: Location) => void;
  onEnable: (location: Location) => void;
  onClose: () => void;
}

export default function CoordinateSheet({ locations, onSave, onDelete, onEnable, onClose }: Props) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Location | null>(null); // the row's unsaved values
  const wanted = search.trim().toLowerCase();
  const rows = locations.filter((l) => FIELDS.some((f) => l[f].toLowerCase().includes(wanted)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (editing && (await onSave(editing.id, editing))) setEditing(null);
  }

  return (
    <section aria-label="Coordinate Sheet" className="absolute inset-0 z-[1150] flex flex-col gap-3 overflow-hidden bg-panel p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Coordinate Sheet</h2>
        <input type="search" aria-label="Search locations" placeholder="Search locations" value={search} onChange={(e) => setSearch(e.target.value)} className="rounded-md border border-slate-300 bg-white px-2 py-1" />
        {["csv", "geojson"].map((format) => (
          <a key={format} href={`/api/export/locations.${format}`} download className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1">
            <Download size={14} aria-hidden /> {format === "csv" ? "CSV" : "GeoJSON"}
          </a>
        ))}
        <button aria-label="Close sheet" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <form onSubmit={submit} className="min-h-0 overflow-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-slate-100 text-xs">
            <tr>
              {COLUMNS.map((column) => (
                <th key={column} className="px-3 py-2">{column}</th>
              ))}
              <th className="px-3 py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((location) => {
              const draft = editing?.id === location.id ? editing : null;
              return (
                <tr key={location.id}>
                  {FIELDS.map((field, i) => (
                    <td key={field} className="px-3 py-1">
                      {draft ? (
                        <input
                          required
                          autoFocus={i === 0}
                          aria-label={COLUMNS[i]}
                          value={draft[field]}
                          onChange={(e) => setEditing({ ...draft, [field]: e.target.value })}
                          className="w-full rounded-md border border-slate-300 px-2 py-0.5"
                        />
                      ) : (
                        <>
                          {location[field]}
                          {i === 0 && location.disabled && <span className="ml-2 rounded bg-slate-200 px-1 text-xs text-slate-600">Disabled</span>}
                        </>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-1 font-mono tabular-nums">{location.lat.toFixed(6)}</td>
                  <td className="px-3 py-1 font-mono tabular-nums">{location.lon.toFixed(6)}</td>
                  <td className="px-3 py-1 text-right whitespace-nowrap">
                    {/* Distinct keys: a reused Edit button would become Save mid-click and submit the form. */}
                    {draft ? (
                      <Fragment key="editing">
                        <button type="submit" className="mr-2 font-semibold text-action">Save</button>
                        <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                      </Fragment>
                    ) : (
                      <Fragment key="viewing">
                        {location.disabled && (
                          <button type="button" aria-label={`Enable ${location.name_cal}`} onClick={() => onEnable(location)} className="mr-3 text-xs text-action underline">
                            Enable
                          </button>
                        )}
                        <button type="button" aria-label={`Edit row ${location.name_cal}`} onClick={() => setEditing(location)} className="mr-3">
                          <Pencil size={14} />
                        </button>
                        <button type="button" aria-label={`Delete ${location.name_cal}`} onClick={() => onDelete(location)} className="text-red-700">
                          <Trash2 size={14} />
                        </button>
                      </Fragment>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-4 text-center text-slate-500">No locations to show.</p>}
      </form>
    </section>
  );
}
