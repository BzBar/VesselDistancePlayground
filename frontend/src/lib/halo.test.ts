import { describe, expect, it } from "vitest";

import { DEFAULT_HALO, haloColor } from "./halo";

const on = { ...DEFAULT_HALO, enabled: true };

describe("haloColor", () => {
  it("picks the range holding the speed, upper bound excluded except at the top", () => {
    expect([0, 1.9, 2, 2.9, 3, 4.99, 5, 50].map((s) => haloColor(on, s))).toEqual([
      "#ef4444", "#ef4444", "#f97316", "#f97316", "#facc15", "#facc15", "#10b981", "#10b981",
    ]);
  });

  it("gives no halo outside every range, without a speed, or when off", () => {
    expect([haloColor(on, 50.1), haloColor(on, -1), haloColor(on, null), haloColor(DEFAULT_HALO, 1), haloColor(null, 1)]).toEqual([null, null, null, null, null]);
  });
});
