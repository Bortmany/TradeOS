// Figure boxes (Stat) — long figures step down a size so a seven-figure amount
// fits its column, while every normal figure renders exactly as before: same
// size and the same tight line spacing at every screen width. The class merger
// treats a font size as also setting line height, so the order matters.

import { describe, it, expect } from "vitest";
import { figureSize, figureClasses, FIGURE_SIZE, pnlAccent } from "@/components/ui/stat";
import { cn } from "@/lib/utils";

const classSet = (s: string) => new Set(s.split(/\s+/).filter(Boolean));

describe("figure size", () => {
  it("keeps the normal size up to 12 characters", () => {
    expect(figureSize("-$123,456.78")).toBe(FIGURE_SIZE); // 12 characters
    expect(figureSize("$0.00")).toBe(FIGURE_SIZE);
    expect(figureSize(42)).toBe(FIGURE_SIZE);
  });

  it("steps down one size at 13–14 characters", () => {
    expect(figureSize("$1,148,148.14")).toBe("text-base sm:text-xl"); // 13
    expect(figureSize("-$1,148,148.14")).toBe("text-base sm:text-xl"); // 14
  });

  it("steps down two sizes from 15 characters", () => {
    expect(figureSize("-$12,148,148.14")).toBe("text-sm sm:text-lg"); // 15
    expect(figureSize("+$123,456,789.00")).toBe("text-sm sm:text-lg");
  });

  it("keeps the normal size for anything that is not plain text or a number", () => {
    expect(figureSize(null)).toBe(FIGURE_SIZE);
    expect(figureSize(undefined)).toBe(FIGURE_SIZE);
  });

  it("uses the caller's own normal size when given one", () => {
    expect(figureSize("$1,000.00", "text-xl sm:text-2xl")).toBe("text-xl sm:text-2xl");
    expect(figureSize("-$1,148,148.14", "text-xl sm:text-2xl")).toBe("text-base sm:text-xl");
  });
});

describe("figure classes", () => {
  it("keeps the tight line spacing after merging, at every size", () => {
    for (const v of ["$5.00", "-$1,148,148.14", "-$12,148,148.14"]) {
      expect(classSet(figureClasses(v))).toContain("leading-tight");
    }
  });

  it("a normal figure gets exactly the classes it had before long figures were handled", () => {
    // The figure's classes as they were before the change (commit 115bda7).
    const before = cn(
      "whitespace-nowrap tabular text-lg font-semibold leading-tight sm:text-2xl",
      "text-foreground"
    );
    expect(classSet(figureClasses("$1,234.56", "neutral"))).toEqual(classSet(before));
    const beforeLoss = cn(
      "whitespace-nowrap tabular text-lg font-semibold leading-tight sm:text-2xl",
      "text-loss"
    );
    expect(classSet(figureClasses("-$123,456.78", "loss"))).toEqual(classSet(beforeLoss));
  });

  it("P&L accents match the colours used elsewhere", () => {
    expect(pnlAccent(5)).toBe("profit");
    expect(pnlAccent(-5)).toBe("loss");
    expect(pnlAccent(0)).toBe("muted");
    expect(classSet(figureClasses("$0.00", "muted"))).toContain("text-muted-foreground");
  });
});
