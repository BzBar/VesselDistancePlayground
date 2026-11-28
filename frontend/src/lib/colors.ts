const PALETTE = ["#0284c7", "#db2777", "#ea580c", "#7c3aed", "#16a34a", "#ca8a04", "#0d9488", "#dc2626"];

/** One colour per vessel, shared by all of its months. Repeats after eight vessels. */
export function vesselColors(vessels: string[]): Map<string, string> {
  const names = [...new Set(vessels)].sort();
  return new Map(names.map((name, i) => [name, PALETTE[i % PALETTE.length]]));
}
