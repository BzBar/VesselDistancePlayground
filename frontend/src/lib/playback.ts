/** One position: [unix seconds, lat, lon, speed (kn), heading (deg), location name, optional columns]. */
export type Sample = [number, number, number, number | null, number | null, (string | null)?, Record<string, string>?];

export interface VesselDay {
  vessel: string;
  first_ts: number;
  last_ts: number;
  points: Sample[];
}

export interface Position {
  lat: number;
  lon: number;
  speed: number | null; // last reported
  heading: number | null; // reported (smoothed between fixes), null when not available
  course: number; // direction to draw the marker
  held: boolean; // inside a signal gap: showing the last known position
  zone: string | null; // location of the last reported position, null at sea
  extra: Record<string, string>; // optional columns of the last reported position, by header
}

export const GAP_SECONDS = 2 * 3600;
export const DAY_SECONDS = 86400;
/** Data seconds per real second at 1x. */
export const BASE_RATE = 600;
export const SPEEDS = [1, 5, 10, 60];
export const INTERVALS = [
  [900, "15 min"],
  [1800, "30 min"],
  [3600, "1 hour"],
  [10800, "3 hours"],
  [21600, "6 hours"],
  [43200, "12 hours"],
  [86400, "24 hours"],
] as const;

export const dayStart = (day: string) => Date.parse(`${day}T00:00:00+07:00`) / 1000;

const LOCAL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" });
export const dayOf = (ts: number) => LOCAL_DAY.format(ts * 1000);
export const addDays = (day: string, count: number) => dayOf(dayStart(day) + count * DAY_SECONDS);

/** Index of the last sample at or before t, or -1. */
function lastAtOrBefore(points: Sample[], t: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle][0] <= t) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Initial bearing from one sample to the next, or null if they are in the same place. */
function bearing(a: Sample, b: Sample): number | null {
  if (a[1] === b[1] && a[2] === b[2]) return null;
  const [lat1, lat2, d] = [radians(a[1]), radians(b[1]), radians(b[2] - a[2])];
  const angle = Math.atan2(Math.sin(d) * Math.cos(lat2), Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(d));
  return ((angle * 180) / Math.PI + 360) % 360;
}

/** Turn the short way round, so 359° to 1° passes through north. */
export const turn = (from: number, to: number, share: number) =>
  (from + (((to - from + 540) % 360) - 180) * share + 360) % 360;

/** Where the vessel is at time t; null outside the time it has data. */
export function positionAt({ points, first_ts, last_ts }: VesselDay, t: number): Position | null {
  if (t < first_ts || t > last_ts) return null;
  const i = lastAtOrBefore(points, t);
  if (i < 0) return null;
  const a = points[i];
  const b = points[i + 1] as Sample | undefined;
  const held = !!b && t > a[0] && b[0] - a[0] > GAP_SECONDS;
  const share = !b || held ? 0 : (t - a[0]) / (b[0] - a[0]);
  const between = (k: 1 | 2) => (share ? a[k] + (b![k] - a[k]) * share : a[k]);
  const heading = a[4] !== null && share && b![4] !== null ? turn(a[4], b![4], share) : a[4];
  const course = heading ?? (b && bearing(a, b)) ?? (i > 0 ? bearing(points[i - 1], a) : null) ?? 0;
  return { lat: between(1), lon: between(2), speed: a[3], heading, course, held, zone: a[5] ?? null, extra: a[6] ?? {} };
}

const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });

/** The map label of one position: "hh:mm 3.5 knt" in UTC+7. */
export const pointLabel = (ts: number, speed: number | null) =>
  `${CLOCK.format(ts * 1000)} ${speed === null ? "N/A" : `${speed.toFixed(1)} knt`}`;

/** Every reported position from one time to another, ends included. */
export const samplesBetween = (points: Sample[], from: number, to: number) =>
  points.slice(lastAtOrBefore(points, from - 1) + 1, lastAtOrBefore(points, to) + 1);

/** The path travelled between two times, with interpolated ends. */
export function pathBetween(vessel: VesselDay, from: number, to: number): [number, number][] {
  const { points } = vessel;
  const start = Math.max(from, vessel.first_ts);
  const end = Math.min(to, vessel.last_ts);
  const head = positionAt(vessel, end);
  const tail = positionAt(vessel, start);
  if (start > end || !head || !tail) return [];
  const inner = points.slice(lastAtOrBefore(points, start) + 1, lastAtOrBefore(points, end) + 1);
  return [[tail.lat, tail.lon], ...inner.map((p): [number, number] => [p[1], p[2]]), [head.lat, head.lon]];
}
