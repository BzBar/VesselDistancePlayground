import type { VesselSymbol } from "./api";

// All bows point north. The ship is seen from above.
export const SHAPES: Record<VesselSymbol["shape"], string> = {
  ship: "M12 1 19 10v12H5V10Z",
  arrow: "M12 1 21 22 12 17 3 22Z",
  triangle: "M12 2 22 21H2Z",
  circle: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z",
  diamond: "M12 1 20 12 12 23 4 12Z",
};

export const DEFAULT_SYMBOL = { color: null, shape: "ship", size: 28, style: "filled" } as const;

/** A vessel's saved symbol, or the default. Names match ignoring case. */
export function symbolOf(symbols: VesselSymbol[], vessel: string): VesselSymbol {
  const name = vessel.toLowerCase();
  return symbols.find((s) => s.vessel.toLowerCase() === name) ?? { vessel, ...DEFAULT_SYMBOL };
}

/** Markup for the map and previews. The server only accepts safe colours and known shapes. */
export function symbolSvg(color: string, { shape, size, style }: VesselSymbol): string {
  const paint = style === "filled" ? `fill="${color}" stroke="#fff" stroke-width="1.5"` : `fill="none" stroke="${color}" stroke-width="2.5"`;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}"><path d="${SHAPES[shape]}" ${paint} stroke-linejoin="round"/></svg>`;
}
