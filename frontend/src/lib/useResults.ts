import { useCallback, useEffect, useState } from "react";

import { useToast } from "../components/Toasts";
import { calculate, fetchResultLine, fetchResults, type Results, type Route, type TimeWindow } from "./api";

export const MODES = ["Month", "Port-Port", "LQ-LQ", "Day", "Custom"] as const;
export type Mode = (typeof MODES)[number];

/** `changes` is any value that is new whenever data, polygons or settings were reloaded. */
export function useResults(changes: unknown) {
  const [results, setResults] = useState<Results | null>(null);
  const [calculating, setCalculating] = useState(false);
  const toast = useToast();

  // Also refreshes the stale flag, which the server decides.
  useEffect(() => {
    fetchResults().then(setResults, () => {});
  }, [changes]);

  const run = useCallback(
    async (mode: Mode, window?: Partial<TimeWindow>): Promise<boolean> => {
      setCalculating(true);
      try {
        const next = await calculate(mode, window);
        setResults(next);
        toast(next.warnings.length ? "warning" : "success", `Calculated ${next.routes.length} route(s).`);
        return true;
      } catch (error) {
        toast("error", error instanceof Error ? error.message : "Calculation failed.");
        return false;
      } finally {
        setCalculating(false);
      }
    },
    [toast],
  );

  return { results, calculating, run };
}

/** Map lines for the routes ticked in the filter panel. */
export function useRouteLines(selected: Set<string>, zoom: number, results: Results | null): Route[] {
  const [lines, setLines] = useState<Route[]>([]);

  useEffect(() => {
    let stale = false;
    const known = new Set(results?.routes.map((r) => r.unique_fk));
    Promise.all([...selected].filter((fk) => known.has(fk)).map((fk) => fetchResultLine(fk, zoom))).then(
      (next) => !stale && setLines(next),
      () => !stale && setLines([]),
    );
    return () => {
      stale = true;
    };
  }, [selected, zoom, results]);

  return lines;
}
