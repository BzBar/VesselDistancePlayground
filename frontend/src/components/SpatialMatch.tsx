import { useEffect, useState } from "react";

import { fetchSpatial, type Spatial } from "../lib/api";
import { formatTime } from "../lib/health";

/** Share of points inside location polygons and the vessel's visit order. */
export default function SpatialMatch({ datasetId, changes }: { datasetId: number; changes: unknown }) {
  const [spatial, setSpatial] = useState<Spatial | null>(null);
  const [failed, setFailed] = useState(false);

  // `changes` covers anything that alters the result: polygons, data, the spike setting.
  useEffect(() => {
    let stale = false;
    setFailed(false);
    fetchSpatial(datasetId).then(
      (next) => !stale && setSpatial(next),
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [datasetId, changes]);

  if (failed) return <p className="mt-3 text-xs text-red-700">Cannot match points to locations.</p>;
  if (!spatial) return <p className="mt-3 text-xs text-slate-500">Matching points to locations...</p>;
  const inside = spatial.points ? (100 * spatial.inside) / spatial.points : 0;

  return (
    <div className="mt-3 space-y-2">
      <h3 className="text-xs font-semibold">Spatial match</h3>
      <div role="progressbar" aria-label="Points inside location polygons" aria-valuenow={Math.round(inside)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full bg-ok" style={{ width: `${inside}%` }} />
      </div>
      <p className="flex justify-between font-mono text-xs tabular-nums">
        <span>{inside.toFixed(1)}% inside</span>
        <span>{(spatial.points ? 100 - inside : 0).toFixed(1)}% At Sea</span>
      </p>
      <h3 className="text-xs font-semibold">Visits ({spatial.visits.length.toLocaleString("en-US")})</h3>
      <ol aria-label="Visit sequence" className="max-h-40 space-y-0.5 overflow-y-auto text-xs">
        {spatial.visits.map((visit) => (
          <li key={visit.start_ts} className="flex justify-between gap-2">
            <span className="truncate">{visit.name_cal}</span>
            <span className="shrink-0 font-mono text-slate-500 tabular-nums">{formatTime(visit.start_ts)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
