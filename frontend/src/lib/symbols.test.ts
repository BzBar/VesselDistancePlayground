import { describe, expect, it } from "vitest";

import { vesselColors } from "./colors";
import { symbolOf, symbolSvg } from "./symbols";

describe("vessel symbols", () => {
  it("draws a slender ship by default, 8 of 24 units wide", () => {
    expect(symbolSvg("#0284c7", symbolOf([], "A"))).toBe(
      '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 1 16 8v15H8V8Z" fill="#0284c7" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    );
  });

  it("finds a vessel ignoring case and applies size, style and colour", () => {
    const saved = [{ vessel: "mv a", color: "#ff0000", shape: "circle" as const, size: 40, style: "outline" as const }];
    const svg = symbolSvg("#ff0000", symbolOf(saved, "MV A"));
    for (const part of ['width="40"', 'fill="none"', 'stroke="#ff0000"']) expect(svg).toContain(part);
    expect([...vesselColors(["MV B", "MV A"], saved)]).toEqual([["MV A", "#ff0000"], ["MV B", "#db2777"]]);
  });
});
