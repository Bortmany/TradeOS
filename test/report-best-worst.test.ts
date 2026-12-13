// Reports page — the Best Trades and Worst Trades lists. Best holds winning
// trades only and Worst losing trades only (a break-even trade is in neither),
// each biggest first and capped at five; open trades never appear. Each empty
// list says honestly why it is empty. Pure — no database needed.

import { describe, it, expect } from "vitest";
import { pickBestWorst, bestWorstEmptyText, BEST_WORST_LIMIT } from "@/lib/reports";
import { computeMetrics } from "@/lib/analytics";
import type { TradeRecord } from "@/lib/types";

let seq = 0;
function trade(pnl: number, opts: { open?: boolean } = {}): TradeRecord {
  seq += 1;
  const entryTime = new Date(Date.UTC(2026, 11, 7, 14, seq));
  return {
    id: `t${seq}`,
    userId: "u1",
    accountId: "a1",
    symbol: "MNQ",
    side: "long",
    entryPrice: 21000,
    exitPrice: opts.open ? null : 21001,
    quantity: 1,
    entryTime,
    exitTime: opts.open ? null : new Date(entryTime.getTime() + 60_000),
    fees: 0,
    pnl,
    strategyTag: null,
    notes: null,
    emotions: null,
    source: "manual",
    isWin: opts.open ? null : pnl > 0,
  };
}

const pnls = (ts: TradeRecord[]) => ts.map((t) => t.pnl);

describe("Best / Worst trade lists", () => {
  it("one winner and four losers: one trade under Best, four under Worst", () => {
    const { best, worst } = pickBestWorst([trade(-50), trade(120), trade(-400), trade(-10), trade(-75)]);
    expect(pnls(best)).toEqual([120]);
    expect(pnls(worst)).toEqual([-400, -75, -50, -10]);
  });

  it("only winners go in Best, only losers in Worst, break-even in neither", () => {
    const { best, worst } = pickBestWorst([trade(0), trade(30), trade(-20), trade(0)]);
    expect(pnls(best)).toEqual([30]);
    expect(pnls(worst)).toEqual([-20]);
    expect(best.every((t) => t.pnl > 0)).toBe(true);
    expect(worst.every((t) => t.pnl < 0)).toBe(true);
  });

  it("orders Best biggest profit first and Worst biggest loss first", () => {
    const { best, worst } = pickBestWorst([
      trade(10), trade(-5), trade(300), trade(-900), trade(55), trade(-60),
    ]);
    expect(pnls(best)).toEqual([300, 55, 10]);
    expect(pnls(worst)).toEqual([-900, -60, -5]);
  });

  it("caps both lists at five, keeping the biggest", () => {
    const winners = [1, 2, 3, 4, 5, 6, 7].map((n) => trade(n * 100));
    const losers = [1, 2, 3, 4, 5, 6, 7].map((n) => trade(-n * 100));
    const { best, worst } = pickBestWorst([...losers, ...winners]);
    expect(BEST_WORST_LIMIT).toBe(5);
    expect(pnls(best)).toEqual([700, 600, 500, 400, 300]);
    expect(pnls(worst)).toEqual([-700, -600, -500, -400, -300]);
  });

  it("ignores open trades", () => {
    const { best, worst } = pickBestWorst([trade(500, { open: true }), trade(-500, { open: true })]);
    expect(best).toEqual([]);
    expect(worst).toEqual([]);
  });

  it("only losers: Best is empty and says there were no winning trades", () => {
    const trades = [trade(-10), trade(-20)];
    const { best, worst } = pickBestWorst(trades);
    expect(best).toEqual([]);
    expect(worst).toHaveLength(2);
    expect(bestWorstEmptyText("best", trades.length)).toBe("No winning trades in this period.");
  });

  it("only winners: Worst is empty and keeps the no-losing-trades line", () => {
    const trades = [trade(10), trade(20)];
    const { best, worst } = pickBestWorst(trades);
    expect(best).toHaveLength(2);
    expect(worst).toEqual([]);
    expect(bestWorstEmptyText("worst", trades.length)).toBe("No losing trades. 🎯");
  });

  it("no closed trades: both lists say there were no closed trades", () => {
    const { best, worst } = pickBestWorst([]);
    expect(best).toEqual([]);
    expect(worst).toEqual([]);
    expect(bestWorstEmptyText("best", 0)).toBe("No closed trades in this period.");
    expect(bestWorstEmptyText("worst", 0)).toBe("No closed trades in this period.");
  });

  it("only break-even trades: neither list has them, and both say why", () => {
    const trades = [trade(0), trade(0)];
    const { best, worst } = pickBestWorst(trades);
    expect(best).toEqual([]);
    expect(worst).toEqual([]);
    expect(bestWorstEmptyText("best", trades.length)).toBe("No winning trades in this period.");
    expect(bestWorstEmptyText("worst", trades.length)).toBe("No losing trades. 🎯");
  });

  it("only open trades: both lists say there were no closed trades, using the page's own count", () => {
    const trades = [trade(250, { open: true }), trade(-80, { open: true })];
    const { best, worst } = pickBestWorst(trades);
    expect(best).toEqual([]);
    expect(worst).toEqual([]);
    // The Reports page passes report.metrics.tradeCount — the closed-trade count.
    const closedCount = computeMetrics(trades).tradeCount;
    expect(closedCount).toBe(0);
    expect(bestWorstEmptyText("best", closedCount)).toBe("No closed trades in this period.");
    expect(bestWorstEmptyText("worst", closedCount)).toBe("No closed trades in this period.");
  });
});
