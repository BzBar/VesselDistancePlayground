import type { VesselSymbol } from "./api";
import { symbolOf } from "./symbols";

const PALETTE = ["#0284c7", "#db2777", "#ea580c", "#7c3aed", "#16a34a", "#ca8a04", "#0d9488", "#dc2626"];

/** One colour per vessel, shared by all of its months. The palette repeats after eight vessels. */
export function vesselColors(vessels: string[], symbols: VesselSymbol[] = []): Map<string, string> {
  const names = [...new Set(vessels)].sort();
  return new Map(names.map((name, i) => [name, symbolOf(symbols, name).color ?? PALETTE[i % PALETTE.length]]));
}
