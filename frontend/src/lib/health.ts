import type { Dataset } from "./api";

export type Level = "ok" | "warn" | "alert";

export const LEVEL_STYLE: Record<Level, { label: string; badge: string }> = {
  ok: { label: "Clean", badge: "bg-ok/15 text-emerald-700" },
  warn: { label: "Check", badge: "bg-warn/15 text-amber-700" },
  alert: { label: "Poor", badge: "bg-alert/15 text-red-700" },
};

/** alert: more than 5% of rows removed (as duplicates, bad rows or spikes). warn: any issue. */
export function healthLevel(d: Dataset): Level {
  const removed = d.duplicates + d.bad_coords + d.bad_time + d.spikes;
  if (removed > d.rows_read * 0.05) return "alert";
  return removed || d.gaps ? "warn" : "ok";
}

const LOCAL_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** Unix seconds shown in UTC+7. */
export const formatTime = (ts: number) => LOCAL_TIME.format(ts * 1000);
