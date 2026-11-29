export type BasemapLayer =
  | { type: "raster"; url: string; attribution: string; maxNativeZoom: number }
  | { type: "vector"; url: string; attribution: string }; // url of a MapLibre style

export interface Basemap {
  id: "light" | "dark" | "nautical";
  label: string;
  layers: BasemapLayer[];
}

const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noreferrer">${text}</a>`;

const openFreeMap = (style: string): BasemapLayer => ({
  type: "vector",
  url: `https://tiles.openfreemap.org/styles/${style}`,
  attribution: [
    link("https://openfreemap.org", "OpenFreeMap"),
    link("https://www.openmaptiles.org/", "&copy; OpenMapTiles"),
    `Data from ${link("https://www.openstreetmap.org/copyright", "OpenStreetMap")}`,
  ].join(" "),
});

export const BASEMAPS: Basemap[] = [
  { id: "light", label: "Light", layers: [openFreeMap("positron")] },
  { id: "dark", label: "Dark", layers: [openFreeMap("dark")] },
  {
    id: "nautical",
    label: "Satellite / Nautical",
    layers: [
      {
        type: "raster",
        // The 2016 mosaic only: it is CC BY 4.0, later years are non-commercial.
        url: "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg",
        attribution: `EOxCloudless ${link("https://cloudless.eox.at", "https://cloudless.eox.at")} by ${link("https://eox.at", "EOX IT Services GmbH")} (Contains modified Copernicus Sentinel data 2016), ${link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}`,
        maxNativeZoom: 14,
      },
      {
        type: "raster",
        url: "https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png",
        attribution: `Seamarks &copy; ${link("https://www.openseamap.org", "OpenSeaMap")}, ${link("https://creativecommons.org/licenses/by-sa/2.0/", "CC BY-SA 2.0")}`,
        maxNativeZoom: 18,
      },
    ],
  },
];
