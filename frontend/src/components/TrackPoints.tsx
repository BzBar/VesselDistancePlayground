import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

import { haloColor, type Halo } from "../lib/halo";
import { pointLabel, type Sample } from "../lib/playback";

export interface Track {
  color: string;
  points: Sample[]; // every position to show
}

/** Every position as a dot with its time and speed as plain text.
 *
 * Drawn on one canvas: a DOM label per position would stall with dense data. */
export default function TrackPoints({ tracks, darkMap, halo }: { tracks: Track[]; darkMap: boolean; halo: Halo | null }) {
  const map = useMap();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const draw = useRef(() => {});

  draw.current = () => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const size = map.getSize();
    const ratio = window.devicePixelRatio || 1;
    if (element.width !== size.x * ratio || element.height !== size.y * ratio) {
      element.width = size.x * ratio;
      element.height = size.y * ratio;
      element.style.width = `${size.x}px`;
      element.style.height = `${size.y}px`;
    }
    // The pane moves with the map, so pin the canvas back to the view's corner.
    const corner = map.containerPointToLayerPoint([0, 0]);
    element.style.transform = `translate(${corner.x}px, ${corner.y}px)`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, size.x, size.y);
    context.font = '600 11px "JetBrains Mono Variable", ui-monospace, monospace';
    context.textBaseline = "middle";
    context.lineJoin = "round";
    // Text and its outline are opposites, so labels read on any background.
    const [ink, outline] = darkMap ? ["#ffffff", "#0f172a"] : ["#0f172a", "#ffffff"];

    for (const { color, points } of tracks) {
      for (const [ts, lat, lon, speed] of points) {
        const { x, y } = map.latLngToContainerPoint([lat, lon]);
        if (x < -100 || x > size.x + 10 || y < -10 || y > size.y + 10) continue;
        const ring = haloColor(halo, speed);
        if (ring) {
          context.beginPath();
          context.arc(x, y, 8, 0, 2 * Math.PI);
          context.fillStyle = ring;
          context.globalAlpha = 0.45;
          context.fill();
          context.globalAlpha = 1;
          context.lineWidth = 2;
          context.strokeStyle = ring;
          context.stroke();
        }
        context.beginPath();
        context.arc(x, y, 3.5, 0, 2 * Math.PI);
        context.fillStyle = color;
        context.fill();
        context.lineWidth = 1.5;
        context.strokeStyle = ink;
        context.stroke();
        const text = pointLabel(ts, speed);
        context.lineWidth = 3;
        context.strokeStyle = outline;
        context.strokeText(text, x + 7, y);
        context.fillStyle = ink;
        context.fillText(text, x + 7, y);
      }
    }
  };

  useEffect(() => {
    // Above route lines and polygons, below the ship markers.
    const pane = map.getPane("trackPoints") ?? map.createPane("trackPoints");
    pane.style.zIndex = "450";
    pane.style.pointerEvents = "none";
    const element = pane.appendChild(document.createElement("canvas"));
    element.style.position = "absolute";
    canvas.current = element;
    const redraw = () => draw.current();
    const hide = () => (element.style.visibility = "hidden");
    const show = () => {
      element.style.visibility = "";
      redraw();
    };
    map.on("move resize viewreset", redraw);
    map.on("zoomstart", hide);
    map.on("zoomend", show);
    return () => {
      map.off("move resize viewreset", redraw);
      map.off("zoomstart", hide);
      map.off("zoomend", show);
      element.remove();
      canvas.current = null;
    };
  }, [map]);

  // After the effect above, so the canvas exists on the first render too.
  useEffect(() => draw.current());

  return null;
}
