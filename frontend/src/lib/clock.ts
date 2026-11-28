import { useSyncExternalStore } from "react";

import { dayStart } from "./playback";

export interface ClockState {
  day: string; // YYYY-MM-DD in UTC+7
  t: number; // current time, unix seconds
  playing: boolean;
  direction: 1 | -1; // -1 plays backward
  speed: number;
  interval: number; // seconds of track drawn behind the vessel
  follow: string | null; // vessel the camera is locked to
}

/** Playback time outside React state, so a tick only re-renders what shows the time. */
export function createClock() {
  let state: ClockState = { day: "", t: 0, playing: false, direction: 1, speed: 1, interval: 3600, follow: null };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<ClockState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  return {
    get: () => state,
    set,
    /** Move to another day, keeping the time of day. */
    setDay(day: string) {
      set({ day, t: dayStart(day) + (state.day ? state.t - dayStart(state.day) : 0) });
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type Clock = ReturnType<typeof createClock>;

export function useClock<T>(clock: Clock, select: (state: ClockState) => T): T {
  return useSyncExternalStore(clock.subscribe, () => select(clock.get()));
}
