import type { Halo } from "./halo";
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
  imported_at: number | null; // epoch seconds; null for data imported by an older version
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

export const fetchSettings = () => getJson<{ exclude_spikes: boolean; halo: Halo | null }>("/api/settings");

export async function saveExcludeSpikes(value: boolean): Promise<void> {
  const response = await sendJson("/api/settings", "PUT", { exclude_spikes: value });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
}

export async function saveHalo(halo: Halo): Promise<void> {
  const response = await sendJson("/api/settings", "PUT", { halo });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
}

export interface VesselSymbol {
  vessel: string;
  color: string | null; // null: the palette colour
  shape: "ship" | "arrow" | "triangle" | "circle" | "diamond";
  size: number;
  style: "filled" | "outline";
}

export const fetchSymbols = () => getJson<VesselSymbol[]>("/api/vessel-symbols");

export async function saveSymbol(symbol: VesselSymbol): Promise<void> {
  const response = await sendJson("/api/vessel-symbols", "PUT", symbol);
  if (!response.ok) throw await problem(response);
}

export interface Location {
  id: number;
  name: string;
  loc_type: string;
  name_cal: string;
  lat: number; // centroid
  lon: number;
  geometry: Geometry;
  disabled: boolean;
}

export type Geometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

export interface Overlap {
  ids: [number, number];
  names: [string, string];
  geometry: Geometry;
}

export interface Resolution {
  revision: number;
  pairs: {
    ids: [number, number];
    names: [string, string];
    method: "straight" | "equidistant" | null; // null: left for manual editing
    shares: [number, number] | null;
    reason: string | null;
  }[];
  changes: { id: number; geometry: Geometry }[];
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

export async function deleteDatasets(ids: number[]): Promise<void> {
  const response = await sendJson("/api/datasets/delete", "POST", { ids });
  if (!response.ok) throw await problem(response);
}

export async function setLocationDisabled(id: number, disabled: boolean): Promise<void> {
  const response = await sendJson(`/api/locations/${id}/disabled`, "PUT", { disabled });
  if (!response.ok) throw await problem(response);
}

export async function previewResolution(): Promise<Resolution> {
  const response = await fetch("/api/overlaps/resolution");
  if (!response.ok) throw await problem(response);
  return response.json();
}

export async function applyResolution(revision: number): Promise<void> {
  const response = await sendJson("/api/overlaps/resolution", "POST", { revision });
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

export type DateFormat = "auto" | "dmy" | "mdy" | "iso" | "custom";

/** Field to column name, and for telemetry how the Time column is written. */
export interface MappingChoice {
  mapping: Record<string, string>;
  date_format: DateFormat;
  pattern: string;
  extra?: string[]; // telemetry: optional columns kept as text
}

export interface ColumnPreview {
  headers: string[];
  mapping: Record<string, string>; // matched so far
  rows: string[][];
  // Telemetry only.
  samples?: { text: string; parsed: string | null }[];
  rows_read?: number;
  bad_time?: number;
  first_bad_time?: string;
  note?: string;
}

async function postShapefile<T>(url: string, files: File[], mapping?: Record<string, string>): Promise<T> {
  const payload = await Promise.all(files.map(async (f) => ({ name: f.name, data: await base64(f) })));
  const response = await sendJson(url, "POST", { files: payload, mapping });
  if (!response.ok) throw await problem(response);
  return response.json();
}

export const previewShapefile = (files: File[]) => postShapefile<ColumnPreview>("/api/locations/shapefile/preview", files);
export const importShapefile = (files: File[], mapping: Record<string, string>) =>
  postShapefile<ShapefileReport>("/api/locations/shapefile", files, mapping);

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
  day?: string; // Day and Custom: the date of the window
  legs: (Distances & { from: string; to: string; start_ts: number; end_ts: number })[];
}

/** Custom mode. Times are HH:MM in UTC+7; a null date means all data. */
export interface TimeWindow {
  from_date: string | null;
  to_date: string | null;
  start_time: string;
  end_time: string;
}

export interface Results {
  mode: string;
  params?: Partial<TimeWindow>; // what the calculation was run with
  calculated_at: number;
  stale: boolean;
  warn_pct: number;
  alert_pct: number;
  routes: RouteResult[];
  warnings: string[];
  data_days?: Record<string, string[]>; // lower-cased vessel name to UTC+7 dates with positions
}

export const fetchResults = () => getJson<Results | null>("/api/results");
/** One Month-mode row per vessel-month, whatever mode the stored results use. */
export const fetchInsight = () => getJson<RouteResult[]>("/api/insight/monthly");
export const fetchResultLines = (zoom: number) => getJson<Route[]>(`/api/results/lines?zoom=${zoom}`);

export async function calculate(mode: string, window?: Partial<TimeWindow>): Promise<Results> {
  const response = await sendJson("/api/calculate", "POST", { mode, ...window });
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

// This content type is the server's CSRF check.
function postTelemetry(url: string, file: File, query: URLSearchParams, choice?: MappingChoice) {
  if (choice) {
    query.set("mapping", JSON.stringify(choice.mapping));
    query.set("date_format", choice.date_format);
    if (choice.date_format === "custom") query.set("pattern", choice.pattern);
    if (choice.extra?.length) query.set("extra", JSON.stringify(choice.extra));
  }
  return fetch(`${url}?${query}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: file });
}

export async function previewTelemetry(file: File, choice?: MappingChoice): Promise<ColumnPreview> {
  const response = await postTelemetry("/api/telemetry/preview", file, new URLSearchParams(), choice);
  if (!response.ok) throw await problem(response);
  return response.json();
}

export async function importTelemetry(file: File, overwrite: boolean, choice: MappingChoice): Promise<ImportResult> {
  const response = await postTelemetry("/api/telemetry", file, new URLSearchParams({ overwrite: String(overwrite) }), choice);
  const body = await response.json().catch(() => null);
  if (response.ok) return { status: "imported", dataset: body };
  if (response.status === 409) return { status: "exists", ...body.detail };
  const detail = typeof body?.detail === "string" ? body.detail : `Server error ${response.status}`;
  return { status: "rejected", message: detail };
}
