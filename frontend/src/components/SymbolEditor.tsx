import { useState, type FormEvent } from "react";

import type { VesselSymbol } from "../lib/api";
import { DEFAULT_SYMBOL, SHAPES, symbolSvg } from "../lib/symbols";

interface Props {
  symbol: VesselSymbol;
  defaultColor: string; // the palette colour of this vessel
  onSave: (symbol: VesselSymbol) => void;
  onClose: () => void;
}

const FIELD = "mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1";

export default function SymbolEditor({ symbol, defaultColor, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(symbol);
  const color = draft.color ?? defaultColor;
  const change = (part: Partial<VesselSymbol>) => setDraft({ ...draft, ...part });

  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(draft);
  }

  return (
    <div className="fixed inset-0 z-[1200] grid place-items-center bg-navy/60 p-4">
      <form
        role="dialog"
        aria-label={`Symbol of ${symbol.vessel}`}
        onSubmit={submit}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="w-full max-w-xs space-y-3 rounded-xl bg-white p-5 text-sm"
      >
        <h2 className="font-semibold wrap-anywhere">Symbol of {symbol.vessel}</h2>
        <div className="grid h-16 place-items-center rounded-lg bg-slate-200" aria-hidden dangerouslySetInnerHTML={{ __html: symbolSvg(color, draft) }} />
        <label className="block">
          Colour
          <input type="color" value={color} onChange={(e) => change({ color: e.target.value })} className={`${FIELD} h-8`} />
        </label>
        <label className="block">
          Shape
          <select autoFocus value={draft.shape} onChange={(e) => change({ shape: e.target.value as VesselSymbol["shape"] })} className={`${FIELD} capitalize`}>
            {Object.keys(SHAPES).map((shape) => (
              <option key={shape} value={shape}>{shape}</option>
            ))}
          </select>
        </label>
        <label className="block">
          Size <span className="font-mono tabular-nums">{draft.size} px</span>
          <input type="range" min={16} max={48} step={2} value={draft.size} onChange={(e) => change({ size: Number(e.target.value) })} className="w-full" />
        </label>
        <label className="block">
          Style
          <select value={draft.style} onChange={(e) => change({ style: e.target.value as VesselSymbol["style"] })} className={FIELD}>
            <option value="filled">Filled</option>
            <option value="outline">Outline</option>
          </select>
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => onSave({ vessel: symbol.vessel, ...DEFAULT_SYMBOL })} className="mr-auto rounded-lg py-1 text-action">
            Reset to default
          </button>
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-1">Cancel</button>
          <button type="submit" className="rounded-lg bg-action px-3 py-1 font-semibold text-white">Save</button>
        </div>
      </form>
    </div>
  );
}
