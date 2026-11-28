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
  id: number;
  vessel: string;
  month: string;
  lines: [number, number][][];
  start: [number, number] | null;
  end: [number, number] | null;
  bounds: [[number, number], [number, number]] | null;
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
  const response = await fetch("/api/settings", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ exclude_spikes: value }),
  });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
}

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
