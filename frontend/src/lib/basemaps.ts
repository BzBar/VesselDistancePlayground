export interface TileSource {
  url: string;
  attribution: string;
  maxNativeZoom: number;
}

export interface Basemap {
  id: "light" | "dark" | "nautical";
  label: string;
  layers: TileSource[];
}

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

/** Esri tiles use /{z}/{y}/{x} and need no API key. */
const esri = (service: string, attribution: string, maxNativeZoom: number): TileSource => ({
  url: `${ESRI}/${service}/MapServer/tile/{z}/{y}/{x}`,
  attribution,
  maxNativeZoom,
});

const CANVAS = "Map &copy; Esri, HERE, Garmin, OpenStreetMap contributors";

export const BASEMAPS: Basemap[] = [
  {
    id: "light",
    label: "Light",
    layers: [
      esri("Canvas/World_Light_Gray_Base", CANVAS, 16),
      esri("Canvas/World_Light_Gray_Reference", CANVAS, 16),
    ],
  },
  {
    id: "dark",
    label: "Dark",
    layers: [
      esri("Canvas/World_Dark_Gray_Base", CANVAS, 16),
      esri("Canvas/World_Dark_Gray_Reference", CANVAS, 16),
    ],
  },
  {
    id: "nautical",
    label: "Satellite / Nautical",
    layers: [
      esri("World_Imagery", "Imagery &copy; Esri", 17),
      {
        url: "https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png",
        attribution: "Seamarks &copy; OpenSeaMap",
        maxNativeZoom: 18,
      },
    ],
  },
];
