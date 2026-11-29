import { useState, type FormEvent } from "react";

import type { Draft } from "./ShapeEditor";

const FIELD = "mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1";

interface Props {
  draft: Draft;
  onChange: (draft: Draft) => void;
  onSave: (draft: Draft) => Promise<void>;
  onCancel: () => void;
}

export default function LocationForm({ draft, onChange, onSave, onCancel }: Props) {
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    await onSave(draft);
    setSaving(false);
  }

  const field = (key: "name" | "loc_type" | "name_cal", label: string, list?: string) => (
    <label className="block">
      {label}
      <input required list={list} value={draft[key]} onChange={(e) => onChange({ ...draft, [key]: e.target.value })} className={FIELD} />
    </label>
  );

  return (
    <form aria-label="Location details" onSubmit={submit} className="space-y-2 rounded-xl border border-action bg-white p-3 text-sm">
      <h2 className="font-semibold">{draft.id === undefined ? "New location" : "Edit location"}</h2>
      <p className="text-xs text-slate-500">Drag inside the shape to move it. Drag vertices to reshape. Drag a midpoint to add one, right-click a vertex to remove it.</p>
      {field("name", "Name")}
      {field("loc_type", "LocType", "loc-types")}
      {field("name_cal", "Name_Cal")}
      <datalist id="loc-types">
        <option value="Port" />
        <option value="LQ" />
        <option value="Platform" />
      </datalist>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1">Cancel</button>
        <button type="submit" disabled={saving} className="rounded-lg bg-action px-3 py-1 font-semibold text-white">Save</button>
      </div>
    </form>
  );
}
