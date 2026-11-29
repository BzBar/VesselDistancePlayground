import "@geoman-io/leaflet-geoman-free";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";

import L from "leaflet";
import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

import type { Geometry } from "../lib/api";
import { toLatLngs } from "../lib/geometry";

export type DrawShape = "Rectangle" | "Circle" | "Polygon";

export interface Draft {
  key: number; // a new key loads a new shape into the editor
  id?: number; // set when editing a stored location
  name: string;
  loc_type: string;
  name_cal: string;
  geometry: Geometry;
}

interface Props {
  drawing: DrawShape | null;
  draft: Draft | null;
  onDrawn: (geometry: Geometry) => void;
  onReshaped: (geometry: Geometry) => void;
}

const STYLE = { color: "#0284c7", weight: 2, dashArray: "6 4", fillOpacity: 0.15 };
const geometryOf = (layer: L.Polygon) => layer.toGeoJSON().geometry as Geometry;

export default function ShapeEditor({ drawing, draft, onDrawn, onReshaped }: Props) {
  const map = useMap();
  const callbacks = useRef({ onDrawn, onReshaped });
  callbacks.current = { onDrawn, onReshaped };

  useEffect(() => {
    if (!drawing) return;
    function created({ layer }: { layer: L.Layer }) {
      // A circle is stored as a 64-sided polygon.
      const polygon = layer instanceof L.Circle ? L.PM.Utils.circleToPolygon(layer, 64) : (layer as L.Polygon);
      layer.remove();
      callbacks.current.onDrawn(geometryOf(polygon));
    }
    map.on("pm:create", created);
    map.pm.enableDraw(drawing, { pathOptions: STYLE });
    return () => {
      map.off("pm:create", created);
      map.pm.disableDraw();
    };
  }, [map, drawing]);

  // The layer is only rebuilt for a new draft, never while its vertices are being dragged.
  const key = draft?.key;
  const geometry = useRef(draft?.geometry);
  geometry.current = draft?.geometry;
  useEffect(() => {
    if (key === undefined || !geometry.current) return;
    const layer = L.polygon(toLatLngs(geometry.current), STYLE).addTo(map);
    // Drag the inside to move, drag a vertex or midpoint to reshape, right-click a vertex to remove it.
    const handles = () => layer.pm.enable({ allowSelfIntersection: true });
    // Before the handles: enabling layer drag afterwards would remove them.
    layer.pm.enableLayerDrag();
    handles();
    const changed = () => callbacks.current.onReshaped(geometryOf(layer));
    layer.on("pm:edit pm:vertexadded pm:vertexremoved pm:markerdragend", changed);
    layer.on("pm:dragend", () => {
      handles(); // Geoman leaves them behind when the whole layer moves
      changed();
    });
    return () => {
      layer.pm.disableLayerDrag();
      layer.pm.disable();
      layer.remove();
    };
  }, [map, key]);

  return null;
}
