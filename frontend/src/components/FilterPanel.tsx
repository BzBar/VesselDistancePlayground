import { useState } from "react";

import type { VesselSymbol } from "../lib/api";
import { NO_FILTERS, type Filters } from "../lib/filters";
import { symbolOf, symbolSvg } from "../lib/symbols";

interface Props {
  colors: Map<string, string>; // one entry per vessel, in list order
  filters: Filters;
  onChange: (filters: Filters) => void;
  routeNames: string[]; // unique_fk of the last calculation
  symbols: VesselSymbol[];
  onSymbol: (vessel: string) => void;
}

// Day mode gives thousands of routes; drawing them all makes every tick slow.
const LISTED = 100;
const FIELD = "w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs";

export default function FilterPanel({ colors, filters, onChange, routeNames, symbols, onSymbol }: Props) {
  const [search, setSearch] = useState("");
  const [allRoutes, setAllRoutes] = useState(false);
  const listed = allRoutes ? routeNames : routeNames.filter((name, i) => i < LISTED || filters.routes.has(name));
  const vessels = [...colors.keys()];
  const shown = vessels.filter((v) => v.toLowerCase().includes(search.trim().toLowerCase()));

  function setHidden(names: string[], hide: boolean) {
    const hidden = new Set(filters.hidden);
    names.forEach((name) => (hide ? hidden.add(name) : hidden.delete(name)));
    onChange({ ...filters, hidden });
  }

  return (
    <fieldset className="mt-3 min-w-0 space-y-2 text-xs">
      <legend className="sr-only">Map filters</legend>
      <input type="search" placeholder="Search vessels" aria-label="Search vessels" value={search} onChange={(e) => setSearch(e.target.value)} className={FIELD} />
      <label className="flex items-center gap-2 font-medium">
        {/* Applies to the vessels matching the search. */}
        <input type="checkbox" checked={shown.length > 0 && shown.every((v) => !filters.hidden.has(v))} onChange={(e) => setHidden(shown, !e.target.checked)} />
        Select All
      </label>
      <ul className="max-h-32 space-y-1 overflow-y-auto">
        {shown.map((vessel) => (
          <li key={vessel} className="flex items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <input type="checkbox" className="shrink-0" checked={!filters.hidden.has(vessel)} onChange={(e) => setHidden([vessel], !e.target.checked)} />
              <span className="size-2 shrink-0 rounded-full" style={{ background: colors.get(vessel) }} aria-hidden />
              <span className="min-w-0 wrap-anywhere">{vessel}</span>
            </label>
            <button
              type="button"
              aria-label={`Symbol of ${vessel}`}
              title="Change colour, shape, size and style"
              onClick={() => onSymbol(vessel)}
              className="flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 hover:border-action"
            >
              <span aria-hidden dangerouslySetInnerHTML={{ __html: symbolSvg(colors.get(vessel)!, { ...symbolOf(symbols, vessel), size: 14 }) }} className="flex" />
              Symbol
            </button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <label className="min-w-0">
          From
          <input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => onChange({ ...filters, from: e.target.value })} className={FIELD} />
        </label>
        <label className="min-w-0">
          To
          <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => onChange({ ...filters, to: e.target.value })} className={FIELD} />
        </label>
      </div>
      {routeNames.length > 0 && (
        <div role="group" aria-label="Calculated routes">
          <p className="font-medium">Routes <span className="font-normal text-slate-500">(none ticked = all)</span></p>
          <ul className="max-h-32 space-y-1 overflow-y-auto">
            {listed.map((name) => (
              <li key={name}>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="shrink-0"
                    checked={filters.routes.has(name)}
                    onChange={(e) => {
                      const routes = new Set(filters.routes);
                      if (e.target.checked) routes.add(name);
                      else routes.delete(name);
                      onChange({ ...filters, routes });
                    }}
                  />
                  <span className="min-w-0 wrap-anywhere">{name}</span>
                </label>
              </li>
            ))}
          </ul>
          {routeNames.length > LISTED && (
            <button type="button" onClick={() => setAllRoutes(!allRoutes)} className="mt-1 font-medium text-action">
              {allRoutes ? `Show first ${LISTED} routes` : `Show all ${routeNames.length.toLocaleString("en-US")} routes`}
            </button>
          )}
        </div>
      )}
      {(filters.hidden.size > 0 || filters.routes.size > 0 || filters.from || filters.to) && (
        <button onClick={() => onChange(NO_FILTERS)} className="font-medium text-action">
          Clear filters
        </button>
      )}
    </fieldset>
  );
}
