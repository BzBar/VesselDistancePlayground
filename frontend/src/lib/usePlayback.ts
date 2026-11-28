import { useEffect, useState } from "react";

import { useToast } from "../components/Toasts";
import { fetchPlayback, SERVER_DOWN } from "./api";
import type { VesselDay } from "./playback";

/** Positions of the chosen vessels for one day. `vessels` is a newline-joined list. */
export function usePlayback(day: string, vessels: string, changes: unknown): VesselDay[] {
  const [data, setData] = useState<VesselDay[]>([]);
  const toast = useToast();

  useEffect(() => {
    if (!day || !vessels) {
      setData([]);
      return;
    }
    let stale = false;
    fetchPlayback(day, vessels.split("\n")).then(
      (next) => !stale && setData(next),
      () => !stale && toast("error", SERVER_DOWN),
    );
    return () => {
      stale = true;
    };
  }, [day, vessels, changes, toast]);

  return data;
}
