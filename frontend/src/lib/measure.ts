// Geodesic measuring on WGS 84. Points are [lat, lon] in degrees.
export type Point = [number, number];

const A = 6378137;
const F = 1 / 298.257223563;
const B = A * (1 - F);
const RAD = Math.PI / 180;

/** Vincenty inverse formula (sub-millimetre). Near-antipodal points do not converge: those use a great circle. */
export function geodesicDistanceM([lat1, lon1]: Point, [lat2, lon2]: Point): number {
  const L = (lon2 - lon1) * RAD;
  const U1 = Math.atan((1 - F) * Math.tan(lat1 * RAD));
  const U2 = Math.atan((1 - F) * Math.tan(lat2 * RAD));
  const [sinU1, cosU1, sinU2, cosU2] = [Math.sin(U1), Math.cos(U1), Math.sin(U2), Math.cos(U2)];
  let lambda = L;
  let sinSigma = 0, cosSigma = 0, sigma = 0, cos2Alpha = 0, cos2SigmaM = 0;
  for (let i = 0; i < 200; i++) {
    const [sinL, cosL] = [Math.sin(lambda), Math.cos(lambda)];
    sinSigma = Math.hypot(cosU2 * sinL, cosU1 * sinU2 - sinU1 * cosU2 * cosL);
    if (sinSigma === 0) return 0; // the same point
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosL;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinL) / sinSigma;
    cos2Alpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cos2Alpha === 0 ? 0 : cosSigma - (2 * sinU1 * sinU2) / cos2Alpha; // 0 on the equator
    const C = (F / 16) * cos2Alpha * (4 + F * (4 - 3 * cos2Alpha));
    const next = L + (1 - C) * F * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
    const done = Math.abs(next - lambda) < 1e-12;
    lambda = next;
    if (done) {
      const u2 = (cos2Alpha * (A * A - B * B)) / (B * B);
      const k1 = (1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))));
      const k2 = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
      const dSigma = k2 * sinSigma * (cos2SigmaM + (k2 / 4) * (cosSigma * (-1 + 2 * cos2SigmaM ** 2) - (k2 / 6) * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)));
      return B * k1 * (sigma - dSigma);
    }
  }
  const h = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(L / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function pathDistanceM(points: Point[]): number {
  return points.slice(1).reduce((sum, p, i) => sum + geodesicDistanceM(points[i], p), 0);
}

const E2 = F * (2 - F);
const E = Math.sqrt(E2);
// Authalic sphere: same surface area as the ellipsoid.
const q = (s: number) => (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - E * s) / (1 + E * s)) / (2 * E));
const R2 = (A * A * q(1)) / 2;

/** Area of a polygon (open ring) on the ellipsoid, by mapping latitudes to the equal-area sphere. Edges are approximated as great circles there. */
export function geodesicAreaM2(ring: Point[]): number {
  if (ring.length < 3) return 0;
  let total = 0;
  ring.forEach(([lat1, lon1], i) => {
    const [lat2, lon2] = ring[(i + 1) % ring.length];
    let dLon = lon2 - lon1;
    dLon = ((((dLon + 180) % 360) + 360) % 360) - 180; // across the antimeridian
    const sin = (lat: number) => q(Math.sin(lat * RAD)) / q(1);
    total += dLon * RAD * (2 + sin(lat1) + sin(lat2));
  });
  return Math.abs((total * R2) / 2);
}

export const DISTANCE_UNITS = {
  Nm: (m: number) => m / 1852,
  km: (m: number) => m / 1000,
  m: (m: number) => m,
  mi: (m: number) => m / 1609.344,
} as const;

export const AREA_UNITS = {
  "km²": (m2: number) => m2 / 1e6,
  "Nm²": (m2: number) => m2 / 1852 ** 2,
  ha: (m2: number) => m2 / 1e4,
  "m²": (m2: number) => m2,
} as const;

export type CoordinateFormat = "DD" | "DMS" | "DM";

function part(value: number, positive: string, negative: string, format: CoordinateFormat): string {
  const letter = value < 0 ? negative : positive;
  const abs = Math.abs(value);
  if (format === "DD") return abs.toFixed(6) === "0.000000" ? "0.000000" : value.toFixed(6);
  if (format === "DM") {
    let degrees = Math.floor(abs);
    let minutes = Number(((abs - degrees) * 60).toFixed(4));
    if (minutes >= 60) [degrees, minutes] = [degrees + 1, 0];
    return `${degrees}°${minutes.toFixed(4).padStart(7, "0")}'${letter}`;
  }
  let degrees = Math.floor(abs);
  let minutes = Math.floor((abs - degrees) * 60);
  let seconds = Number((((abs - degrees) * 60 - minutes) * 60).toFixed(2));
  if (seconds >= 60) [minutes, seconds] = [minutes + 1, 0];
  if (minutes >= 60) [degrees, minutes] = [degrees + 1, 0];
  return `${degrees}°${String(minutes).padStart(2, "0")}'${seconds.toFixed(2).padStart(5, "0")}"${letter}`;
}

export function formatCoordinate(lat: number, lon: number, format: CoordinateFormat): string {
  return `${part(lat, "N", "S", format)}, ${part(lon, "E", "W", format)}`;
}
