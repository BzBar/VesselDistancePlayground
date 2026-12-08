import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useEffect } from "react";

import { useClock, type Clock } from "../lib/clock";
import { addDays, BASE_RATE, DAY_SECONDS, dayStart, INTERVALS, SPEEDS } from "../lib/playback";

export interface DayRange {
  first: string;
  last: string;
}

const TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];
const clockText = (seconds: number) =>
  [seconds / 3600, (seconds / 60) % 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");

/** Move the clock while playing, either way; stops at the end or start of the day. */
function useTicking(clock: Clock) {
  const playing = useClock(clock, (s) => s.playing);
  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const { t, speed, day, direction } = clock.get();
      // A long pause (hidden window) must not make the vessels leap.
      const elapsed = Math.min((now - previous) / 1000, 0.25);
      previous = now;
      const first = dayStart(day);
      const last = first + DAY_SECONDS - 1;
      const next = Math.min(Math.max(t + direction * Math.max(elapsed, 0) * BASE_RATE * speed, first), last);
      const more = direction > 0 ? next < last : next > first;
      clock.set({ t: next, playing: more });
      if (more) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [clock, playing]);
  // Closing the dock stops the clock.
  useEffect(() => () => clock.set({ playing: false }), [clock]);
}

export default function PlaybackDock({ clock, range, onClose }: { clock: Clock; range: DayRange; onClose?: () => void }) {
  const { day, t, playing, direction, speed, interval } = useClock(clock, (s) => s);
  useTicking(clock);
  const start = dayStart(day);
  const offset = Math.floor(t - start);

  /** Pause if already playing this way, otherwise play this way, starting over from the far end. */
  function toggle(way: 1 | -1) {
    if (playing && direction === way) return clock.set({ playing: false });
    const done = way > 0 ? offset >= DAY_SECONDS - 1 : offset <= 0;
    clock.set({ playing: true, direction: way, ...(done ? { t: way > 0 ? start : start + DAY_SECONDS - 1 } : {}) });
  }

  const step = (count: number) => clock.setDay(addDays(day, count));
  const button = "grid size-8 place-items-center rounded-lg border border-slate-300 bg-white disabled:opacity-40";
  const field = "rounded-md border border-slate-300 bg-white px-2 py-1";

  return (
    <section aria-label="Playback" className="glass absolute right-14 bottom-7 left-3 z-[1060] space-y-2 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <button aria-label="Previous day" className={button} disabled={day <= range.first} onClick={() => step(-1)}>
          <ChevronLeft size={16} />
        </button>
        <input type="date" aria-label="Playback day" value={day} min={range.first} max={range.last} onChange={(e) => e.target.value && clock.setDay(e.target.value)} className={field} />
        <button aria-label="Next day" className={button} disabled={day >= range.last} onClick={() => step(1)}>
          <ChevronRight size={16} />
        </button>
        {([-1, 1] as const).map((way) => {
          const active = playing && direction === way;
          const label = active ? "Pause" : way > 0 ? "Play" : "Play backward";
          return (
            <button key={way} aria-label={label} title={label} onClick={() => toggle(way)} className="grid size-9 place-items-center rounded-full bg-action text-white">
              {active ? <Pause size={16} /> : <Play size={16} className={way < 0 ? "rotate-180" : ""} />}
            </button>
          );
        })}
        <output aria-label="Playback time" className="font-mono text-sm font-semibold tabular-nums">{clockText(offset)}</output>
        <span className="text-slate-500">UTC+7</span>

        <div role="radiogroup" aria-label="Playback speed" className="ml-auto flex gap-1">
          {SPEEDS.map((value) => (
            <button key={value} role="radio" aria-checked={speed === value} onClick={() => clock.set({ speed: value })} className={`rounded-md px-2 py-1 font-mono ${speed === value ? "bg-navy text-white" : "bg-white"}`}>
              {value}x
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1">
          Interval
          <select value={interval} onChange={(e) => clock.set({ interval: Number(e.target.value) })} className={field}>
            {INTERVALS.map(([seconds, label]) => (
              <option key={seconds} value={seconds}>{label}</option>
            ))}
          </select>
        </label>
        {onClose && (
          <button aria-label="Close playback" onClick={onClose} className={button}>
            <X size={16} />
          </button>
        )}
      </div>
      <div>
        <input type="range" aria-label="Timeline" min={0} max={DAY_SECONDS - 1} step={1} value={offset} onChange={(e) => clock.set({ t: start + Number(e.target.value) })} className="w-full accent-action" />
        <div aria-hidden className="flex justify-between font-mono text-[10px] text-slate-500 tabular-nums">
          {TICKS.map((hour) => (
            <span key={hour}>{String(hour).padStart(2, "0")}:00</span>
          ))}
        </div>
      </div>
    </section>
  );
}
