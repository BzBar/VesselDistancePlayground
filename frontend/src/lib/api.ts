import type { VesselDay } from "./playback";

export interface Health {
  status: "ok";
  schema_version: number;
}

export interface Dataset {
  id: number;
  vessel: string;
  month: string;
  rows_read: number;
  points: number;
  retained: number;
  duplicates: number;
  conflicts: number;
  bad_coords: number;
  bad_time: number;
  spikes: number;
  spikes_reported: number;
  spikes_implied: number;
  gaps: number;
  longest_gap: number;
  start_ts: number;
  end_ts: number;
}

export interface Route {
  id?: number; // a dataset line
  unique_fk?: string; // a calculated route line
  vessel: string;
  month?: string;
  lines: [number, number][][];
  start: [number, number] | null;
  end: [number, number] | null;
  bounds?: [[number, number], [number, number]] | null;
}

/** What the map shows. `bbox` (south, west, north, east) is only sent when zoomed in. */
export interface View {
  zoom: number;
  bbox?: [number, number, number, number];
}

export const SERVER_DOWN = "Cannot reach the local server. Restart the application.";

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

export const fetchHealth = () => getJson<Health>("/api/health");
export const fetchDatasets = () => getJson<Dataset[]>("/api/datasets");
export function fetchRoutes({ zoom, bbox }: View) {
  const query = new URLSearchParams({ zoom: String(zoom) });
  bbox?.forEach((value, i) => query.set(["south", "west", "north", "east"][i], value.toFixed(5)));
  return getJson<Route[]>(`/api/routes?${query}`);
}

export const fetchSettings = () => getJson<{ exclude_spikes: boolean }>("/api/settings");

export async function saveExcludeSpikes(value: boolean): Promise<void> {
  const response = await sendJson("/api/settings", "PUT", { exclude_spikes: value });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
}

export interface Location {
  id: number;
  name: string;
  loc_type: string;
  name_cal: string;
  lat: number; // centroid
  lon: number;
  geometry: Geometry;
}

export type Geometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

export interface Overlap {
  ids: [number, number];
  names: [string, string];
  geometry: Geometry;
}

export type LocationInput = Pick<Location, "name" | "loc_type" | "name_cal" | "geometry">;

export interface ShapefileReport {
  imported: number;
  rejected: { row: number; reason: string }[];
  warnings: string[];
}

export const fetchLocations = () => getJson<Location[]>("/api/locations");
export const fetchOverlaps = () => getJson<Overlap[]>("/api/overlaps");

export async function saveLocation({ name, loc_type, name_cal, geometry }: LocationInput, id?: number): Promise<void> {
  const url = id === undefined ? "/api/locations" : `/api/locations/${id}`;
  const response = await sendJson(url, id === undefined ? "POST" : "PUT", { name, loc_type, name_cal, geometry });
  if (!response.ok) throw await problem(response);
}

export async function deleteLocation(id: number): Promise<void> {
  const response = await fetch(`/api/locations/${id}`, { method: "DELETE" });
  if (!response.ok) throw await problem(response);
}

export const fetchAdmin = () => getJson<{ unlocked: boolean }>("/api/admin");

async function sendJson(url: string, method: string, body: unknown): Promise<Response> {
  return fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

/** The server's explanation, or the status code. */
async function problem(response: Response): Promise<Error> {
  const body = await response.json().catch(() => null);
  return new Error(typeof body?.detail === "string" ? body.detail : `Server error ${response.status}`);
}

export async function unlockAdmin(passphrase: string): Promise<boolean> {
  const response = await sendJson("/api/admin/unlock", "POST", { passphrase });
  if (response.status === 403) return false;
  if (!response.ok) throw await problem(response);
  return true;
}

const base64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error(`Cannot read ${file.name}.`));
    reader.readAsDataURL(file);
  });

export async function importShapefile(files: File[]): Promise<ShapefileReport> {
  const payload = await Promise.all(files.map(async (f) => ({ name: f.name, data: await base64(f) })));
  const response = await sendJson("/api/locations/shapefile", "POST", { files: payload });
  if (!response.ok) throw await problem(response);
  return response.json();
}

export interface Spatial {
  points: number;
  inside: number;
  visits: { name_cal: string; loc_type: string; points: number; start_ts: number; end_ts: number }[];
}

export const fetchSpatial = (datasetId: number) => getJson<Spatial>(`/api/datasets/${datasetId}/spatial`);

export interface Distances {
  actual_nm: number;
  segmental_nm: number;
  deviation_nm: number;
  deviation_pct: number | null;
}

export interface RouteResult extends Distances {
  unique_fk: string;
  vessel: string;
  month: string;
  start_ts: number;
  end_ts: number;
  flags: string[];
  legs: (Distances & { from: string; to: string; start_ts: number; end_ts: number })[];
}

export interface Results {
  mode: string;
  calculated_at: number;
  stale: boolean;
  warn_pct: number;
  alert_pct: number;
  routes: RouteResult[];
  warnings: string[];
}

export const fetchResults = () => getJson<Results | null>("/api/results");
export const fetchResultLine = (uniqueFk: string, zoom: number) =>
  getJson<Route>(`/api/results/line?${new URLSearchParams({ unique_fk: uniqueFk, zoom: String(zoom) })}`);

export async function calculate(mode: string): Promise<Results> {
  const response = await sendJson("/api/calculate", "POST", { mode });
  if (!response.ok) throw await problem(response);
  return response.json();
}

export const fetchPlayback = (day: string, vessels: string[]) => {
  const query = new URLSearchParams({ day });
  vessels.forEach((vessel) => query.append("vessel", vessel));
  return getJson<VesselDay[]>(`/api/playback?${query}`);
};

export type ImportResult =
  | { status: "imported"; dataset: Dataset }
  | { status: "exists"; vessel: string; month: string }
  | { status: "rejected"; message: string };

export async function importTelemetry(file: File, overwrite: boolean): Promise<ImportResult> {
  const response = await fetch(`/api/telemetry?overwrite=${overwrite}`, {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: file,
  });
  const body = await response.json().catch(() => null);
  if (response.ok) return { status: "imported", dataset: body };
  if (response.status === 409) return { status: "exists", ...body.detail };
  const detail = typeof body?.detail === "string" ? body.detail : `Server error ${response.status}`;
  return { status: "rejected", message: detail };
}
