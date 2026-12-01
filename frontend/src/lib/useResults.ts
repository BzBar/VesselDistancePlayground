import { useCallback, useEffect, useState } from "react";

import { useToast } from "../components/Toasts";
import { calculate, fetchResultLines, fetchResults, SERVER_DOWN, type Results, type Route, type TimeWindow } from "./api";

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

/** Map lines of every calculated route, while the results are current. */
export function useRouteLines(zoom: number, results: Results | null): Route[] {
  const [lines, setLines] = useState<Route[]>([]);
  const toast = useToast();

  useEffect(() => {
    if (!results || results.stale) return setLines([]);
    let stale = false;
    fetchResultLines(zoom).then(
      (next) => !stale && setLines(next),
      () => {
        if (stale) return;
        setLines([]);
        toast("error", SERVER_DOWN);
      },
    );
    return () => {
      stale = true;
    };
  }, [zoom, results, toast]);

  return lines;
}
