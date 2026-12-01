import { useEffect, useRef } from "react";

import type { Location } from "../lib/api";

export interface PolygonActions {
  edit: (location: Location) => void;
  setDisabled: (location: Location, disabled: boolean) => void;
  remove: (location: Location) => void;
}

interface Props {
  location: Location;
  x: number; // pixels inside the map
  y: number;
  actions: PolygonActions;
  onClose: () => void;
}

/** Right-click menu of one location area. */
export default function PolygonMenu({ location, x, y, actions, onClose }: Props) {
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pressed = (event: Event) => !menu.current?.contains(event.target as Node) && onClose();
    const key = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    // Capture: the map stops some events from bubbling.
    document.addEventListener("pointerdown", pressed, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", pressed, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [onClose]);

  const items: [string, () => void][] = [
    ["Edit", () => actions.edit(location)],
    [location.disabled ? "Enable" : "Disable", () => actions.setDisabled(location, !location.disabled)],
    ["Delete", () => actions.remove(location)],
  ];

  return (
    <div
      ref={menu}
      role="menu"
      aria-label={`Actions for ${location.name_cal}`}
      // Kept inside the map near the right and bottom edges.
      style={{ left: `min(${x}px, 100% - 9rem)`, top: `min(${y}px, 100% - 7rem)` }}
      className="glass absolute z-[1100] flex w-36 flex-col p-1 text-sm"
    >
      {items.map(([label, act], i) => (
        <button
          key={i}
          role="menuitem"
          autoFocus={i === 0}
          onClick={() => {
            onClose();
            act();
          }}
          className={`rounded-md px-3 py-1 text-left hover:bg-slate-200 ${label === "Delete" ? "text-red-700" : ""}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
