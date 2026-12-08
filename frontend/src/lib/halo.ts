export interface HaloRange {
  min: number; // knots, included
  max: number; // knots, excluded; included for the highest range
  color: string; // #rrggbb
}

export interface Halo {
  enabled: boolean;
  ranges: HaloRange[];
}

export const DEFAULT_HALO: Halo = {
  enabled: false,
  ranges: [
    { min: 0, max: 2, color: "#ef4444" },
    { min: 2, max: 3, color: "#f97316" },
    { min: 3, max: 5, color: "#facc15" },
    { min: 5, max: 50, color: "#10b981" },
  ],
};

/** The halo colour of a speed, or null when halos are off, the speed is unknown or in no range. */
export function haloColor(halo: Halo | null, speed: number | null): string | null {
  if (!halo?.enabled || speed === null) return null;
  const top = Math.max(...halo.ranges.map((r) => r.max));
  return halo.ranges.find((r) => speed >= r.min && (speed < r.max || (speed === r.max && r.max === top)))?.color ?? null;
}
