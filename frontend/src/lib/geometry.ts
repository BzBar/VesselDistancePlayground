import type { Geometry } from "./api";

const swap = ([lon, lat]: number[]): [number, number] => [lat, lon];

/** GeoJSON [lon, lat] to Leaflet [lat, lon], keeping the nesting so a Polygon stays a Polygon. */
export function toLatLngs(geometry: Geometry): [number, number][][] | [number, number][][][] {
  return geometry.type === "Polygon"
    ? geometry.coordinates.map((ring) => ring.map(swap))
    : geometry.coordinates.map((rings) => rings.map((ring) => ring.map(swap)));
}
