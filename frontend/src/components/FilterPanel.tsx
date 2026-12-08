import { useState } from "react";

import type { VesselSymbol } from "../lib/api";
import { MONTHS } from "../lib/insight";
import { NO_FILTERS, type Filters } from "../lib/filters";
import { symbolOf, symbolSvg } from "../lib/symbols";

interface Props {
  colors: Map<string, string>; // one entry per vessel, in list order
  filters: Filters;
  onChange: (filters: Filters) => void;
  routes: { unique_fk: string; vessel: string }[]; // of the last calculation
  fill?: boolean; // the route list takes the remaining height
  noDates?: boolean; // the dates are chosen elsewhere
  symbols: VesselSymbol[];
  onSymbol: (vessel: string) => void;
}

// Day mode gives thousands of routes; drawing them all makes every tick slow.
const LISTED = 100;
const FIELD = "w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs";

export default function FilterPanel({ colors, filters, onChange, routes, fill, noDates, symbols, onSymbol }: Props) {
  const [search, setSearch] = useState("");
  const [allRoutes, setAllRoutes] = useState(false);
  // Only the routes of ticked vessels are offered.
  const routeNames = routes.filter((r) => !filters.hidden.has(r.vessel)).map((r) => r.unique_fk);
  const listed = allRoutes ? routeNames : routeNames.slice(0, LISTED);
  const vessels = [...colors.keys()];
  const shown = vessels.filter((v) => v.toLowerCase().includes(search.trim().toLowerCase()));

  function setHidden(names: string[], hide: boolean) {
    const hidden = new Set(filters.hidden);
    names.forEach((name) => (hide ? hidden.add(name) : hidden.delete(name)));
    // Ticking a vessel ticks all of its routes again.
    const unticked = new Set(filters.unticked);
    if (!hide) routes.forEach((r) => names.includes(r.vessel) && unticked.delete(r.unique_fk));
    onChange({ ...filters, hidden, unticked });
  }

  function tick(names: string[], on: boolean) {
    const unticked = new Set(filters.unticked);
    names.forEach((name) => (on ? unticked.delete(name) : unticked.add(name)));
    onChange({ ...filters, unticked });
  }

  return (
    <fieldset className={`mt-3 min-w-0 space-y-2 text-xs ${fill ? "flex min-h-0 flex-1 flex-col" : ""}`}>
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
      {!noDates && (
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
      )}
      {!noDates && (
        <div role="group" aria-label="Months" className="space-y-1">
          <p className="font-medium">Months</p>
          <label className="flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              aria-label="All months"
              checked={filters.offMonths.size === 0}
              onChange={(e) => onChange({ ...filters, offMonths: e.target.checked ? new Set() : new Set(MONTHS.map((_, i) => i + 1)) })}
            />
            All
          </label>
          <div className="grid grid-cols-4 gap-1">
            {MONTHS.map((name, i) => (
              <label key={name} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={!filters.offMonths.has(i + 1)}
                  onChange={(e) => {
                    const offMonths = new Set(filters.offMonths);
                    if (e.target.checked) offMonths.delete(i + 1);
                    else offMonths.add(i + 1);
                    onChange({ ...filters, offMonths });
                  }}
                />
                {name}
              </label>
            ))}
          </div>
        </div>
      )}
      {routes.length > 0 && (
        <div role="group" aria-label="Calculated routes" className={fill ? "flex min-h-40 flex-1 flex-col" : undefined}>
          <p className="font-medium">Routes</p>
          <label className="flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={routeNames.length > 0 && routeNames.every((name) => !filters.unticked.has(name))}
              onChange={(e) => tick(routeNames, e.target.checked)}
            />
            All
          </label>
          <ul className={`space-y-1 overflow-y-auto ${fill ? "min-h-0 flex-1" : "max-h-32"}`}>
            {listed.map((name) => (
              <li key={name}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="shrink-0" checked={!filters.unticked.has(name)} onChange={(e) => tick([name], e.target.checked)} />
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
      {(filters.hidden.size > 0 || filters.unticked.size > 0 || filters.offMonths.size > 0 || filters.from || filters.to) && (
        <button onClick={() => onChange(NO_FILTERS)} className="self-start font-medium text-action">
          Clear filters
        </button>
      )}
    </fieldset>
  );
}
