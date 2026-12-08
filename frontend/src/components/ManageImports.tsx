import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import type { Dataset } from "../lib/api";

const date = (ts: number | null) => (ts === null ? "-" : new Date(ts * 1000).toISOString().slice(0, 10));

export default function ManageImports({ datasets, onDelete }: { datasets: Dataset[]; onDelete: (ids: number[]) => Promise<void> }) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  // A dataset that vanished (deleted elsewhere or overwritten) cannot stay selected.
  useEffect(() => setSelected((old) => new Set(datasets.filter((d) => old.has(d.id)).map((d) => d.id))), [datasets]);

  const all = datasets.length > 0 && selected.size === datasets.length;
  const toggle = (id: number) =>
    setSelected((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function remove() {
    const count = selected.size;
    const text = `Delete ${count} imported ${count === 1 ? "file" : "files"}? Their points are removed and calculated results become out of date.`;
    if (!window.confirm(text)) return;
    setBusy(true);
    await onDelete([...selected]);
    setBusy(false);
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3">
      <h2 className="mb-2 text-sm font-semibold">Manage Import Data</h2>
      {datasets.length === 0 ? (
        <p className="text-xs text-slate-500">No imported data.</p>
      ) : (
        <>
          <label className="mb-1 flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={all} onChange={() => setSelected(all ? new Set() : new Set(datasets.map((d) => d.id)))} />
            Select all
          </label>
          <ul aria-label="Imported data" className="max-h-60 space-y-1 overflow-y-auto text-xs">
            {datasets.map((d) => (
              <li key={d.id}>
                <label className="flex items-center gap-2 rounded-md bg-slate-100 px-2 py-1">
                  <input type="checkbox" aria-label={`Select ${d.vessel} ${d.month}`} checked={selected.has(d.id)} onChange={() => toggle(d.id)} />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {d.vessel} <span className="font-mono tabular-nums">{d.month}</span>
                  </span>
                  <span className="shrink-0 text-right font-mono tabular-nums text-slate-500">
                    {d.points.toLocaleString("en-US")} rows
                    <br />
                    {date(d.imported_at)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button
            disabled={selected.size === 0 || busy}
            onClick={remove}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-alert py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Trash2 size={14} aria-hidden /> Delete{selected.size > 0 ? ` (${selected.size})` : ""}
          </button>
        </>
      )}
    </section>
  );
}
