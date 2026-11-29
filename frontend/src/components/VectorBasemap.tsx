import "maplibre-gl/dist/maplibre-gl.css";

import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import { setWorkerUrl } from "maplibre-gl";
// "?worker&url" bundles the worker with the module it imports; a plain "?url" would not.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect } from "react";
import { useMap } from "react-leaflet";

setWorkerUrl(workerUrl);

interface Props {
  url: string; // MapLibre style
  attribution: string;
  onError: (message: string) => void; // must be stable, or the layer is rebuilt on every render
}

export default function VectorBasemap({ url, attribution, onError }: Props) {
  const map = useMap();
  useEffect(() => {
    // The plugin cannot be removed cleanly after a failed start, so check for WebGL first.
    const canvas = document.createElement("canvas");
    if (!canvas.getContext("webgl2")) {
      onError("This basemap needs WebGL 2, which is not available. Choose Satellite / Nautical.");
      return;
    }
    const layer = maplibreGL({ style: url, attributionControl: { customAttribution: attribution } });
    layer.addTo(map);
    layer.getMaplibreMap().on("error", () => onError("Basemap tiles are unavailable. Check the internet connection."));
    return () => {
      layer.remove();
    };
  }, [map, url, attribution, onError]);
  return null;
}
