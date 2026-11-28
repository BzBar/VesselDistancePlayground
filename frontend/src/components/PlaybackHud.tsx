import { LocateFixed } from "lucide-react";

import { useClock, type Clock } from "../lib/clock";
import { formatTime } from "../lib/health";
import { positionAt, type VesselDay } from "../lib/playback";

interface Props {
  clock: Clock;
  vessels: VesselDay[];
  colors: Map<string, string>;
}

/** Live telemetry of every vessel on the timeline. */
export default function PlaybackHud({ clock, vessels, colors }: Props) {
  const { t, follow } = useClock(clock, (s) => s);

  return (
    <aside aria-label="Live telemetry" className="absolute top-16 right-3 bottom-40 z-[1040] w-60 space-y-2 overflow-y-auto">
      {vessels.map((vessel) => {
        const position = positionAt(vessel, t);
        const followed = follow === vessel.vessel;
        const rows: [string, string][] = position
          ? [
              ["Time (UTC+7)", formatTime(Math.floor(t))],
              ["Speed", position.speed === null ? "N/A" : `${position.speed.toFixed(1)} kn`],
              ["Heading", position.heading === null ? "N/A" : `${(Math.round(position.heading) % 360).toString().padStart(3, "0")}°`],
              ["Lat", position.lat.toFixed(6)],
              ["Lon", position.lon.toFixed(6)],
              ["Zone", position.zone ?? "At Sea"],
            ]
          : [];
        return (
          <section key={vessel.vessel} aria-label={vessel.vessel} className="glass p-2 text-xs">
            <h3 className="mb-1 flex items-center gap-2 font-semibold">
              <span className="size-2 rounded-full" style={{ background: colors.get(vessel.vessel) }} aria-hidden />
              <span className="flex-1 truncate">{vessel.vessel}</span>
              <button
                aria-label={`Auto-Follow ${vessel.vessel}`}
                aria-pressed={followed}
                title="Auto-Follow Vessel"
                onClick={() => clock.set({ follow: followed ? null : vessel.vessel })}
                className={`rounded-md p-1 ${followed ? "bg-action text-white" : "bg-white text-slate-600"}`}
              >
                <LocateFixed size={14} />
              </button>
            </h3>
            {position ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-2">
                {rows.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="truncate text-right font-mono tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-slate-500">No data at this time</p>
            )}
            {position?.held && <p className="text-amber-700">Signal gap: last known position</p>}
          </section>
        );
      })}
    </aside>
  );
}
