// Re-test fix round (29 Nov 2026): trades dated in the future that were saved
// BEFORE the save-time guard existed (e.g. a 2030 typo) must not count.
//
// They stay in the journal — flagged "Future date — not counted" so the trader
// can delete them — but are left out of the stats, the equity curve, the
// dashboard drawdown, and prop progress (peak equity, profit target). Also
// pins the display fixes from the same round: the discipline detail's dollar
// sign, the analytics drawdown caption, the chart axis year, and whole-word
// wrapping for ordinary symbols.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { getTrades, getDashboardData, getTradesPage } from "@/lib/data";
import { getPropStatus } from "@/lib/prop";
import { toJournalRow } from "@/lib/journal-rows";
import { isFutureDatedTrade, notFutureTradeWhere, countableCutoff } from "@/lib/countable-trades";
import { TRADE_FUTURE_SLACK_MS } from "@/lib/validation";
import { computeDisciplineScore } from "@/lib/discipline/score";
import { drawdownCaption } from "@/lib/analytics/drawdown-display";
import { axisDateStyle, wrapClass } from "@/lib/utils";
import type { TradeRecord } from "@/lib/types";

const DB_URL = process.env.DATABASE_URL ?? "";
if (DB_URL.includes("dev.db")) {
  throw new Error(`Refusing to run: DATABASE_URL points at the dev database (${DB_URL}).`);
}

const stamp = Date.now();
const DAY = 24 * 60 * 60 * 1000;
let userId = "";
let accountId = "";
let futureId = "";

beforeAll(async () => {
  const user = await prisma.user.create({
    data: { email: `future-${stamp}@example.com`, passwordHash: "x", displayName: "Future" },
  });
  userId = user.id;
  const account = await prisma.tradingAccount.create({
    data: { userId, name: "Future paper 50K", startingBalance: 50000 },
  });
  accountId = account.id;
  await prisma.propAccount.create({
    data: {
      userId,
      accountId,
      firm: "topstep",
      presetName: "Topstep 50K",
      accountSize: 50000,
      profitTarget: 3000,
      maxDrawdown: 2000,
      drawdownType: "trailing",
    },
  });

  const base = Date.now() - 10 * DAY;
  const past = [
    { pnl: 200, at: base },
    { pnl: -100, at: base + DAY },
  ];
  for (const p of past) {
    await prisma.trade.create({
      data: {
        userId,
        accountId,
        symbol: "ES",
        side: "long",
        entryPrice: 5000,
        exitPrice: 5000 + p.pnl / 50,
        quantity: 1,
        entryTime: new Date(p.at),
        exitTime: new Date(p.at + 60 * 60 * 1000),
        fees: 0,
        pnl: p.pnl,
        source: "manual",
      },
    });
  }
  // The "2030 typo": a huge win dated years ahead, saved before the guard.
  const future = await prisma.trade.create({
    data: {
      userId,
      accountId,
      symbol: "ES",
      side: "long",
      entryPrice: 5000,
      exitPrice: 5200,
      quantity: 1,
      entryTime: new Date("2030-01-15T14:00:00Z"),
      exitTime: new Date("2030-01-15T15:00:00Z"),
      fees: 0,
      pnl: 9999,
      source: "manual",
    },
  });
  futureId = future.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: userId } });
});

describe("future-dated trades are shown but not counted", () => {
  it("are left out of getTrades (the source of every stat)", async () => {
    const trades = await getTrades(userId);
    expect(trades.map((t) => t.id)).not.toContain(futureId);
    expect(trades).toHaveLength(2);
  });

  it("don't move net profit, win rate, largest win or the equity curve", async () => {
    const d = await getDashboardData(userId);
    expect(d.metrics.netPnl).toBe(100);
    expect(d.metrics.largestWin).toBe(200);
    expect(d.tradeCount).toBe(2);
    const lastPoint = d.equity[d.equity.length - 1];
    expect(new Date(lastPoint.time * 1000).getTime()).toBeLessThan(Date.now());
    expect(lastPoint.value).toBe(100);
  });

  it("don't move prop progress (net profit, peak equity, target progress)", async () => {
    const [s] = await getPropStatus(userId);
    expect(s.netProfit).toBe(100);
    expect(s.peakEquity).toBe(50200);
    expect(s.profitTargetPct).toBeCloseTo(100 / 3000, 6);
  });

  it("stay in the journal, flagged", async () => {
    const page = await getTradesPage(userId);
    const rows = page.rows.map((t) => toJournalRow(t));
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.id === futureId)?.futureDated).toBe(true);
    expect(rows.filter((r) => r.futureDated)).toHaveLength(1);
  });

  it("uses the same one-day slack as the save-time guard", () => {
    const now = new Date("2026-11-29T12:00:00Z");
    expect(countableCutoff(now).getTime()).toBe(now.getTime() + TRADE_FUTURE_SLACK_MS);
    const justInside = new Date(now.getTime() + TRADE_FUTURE_SLACK_MS - 1000);
    const nextMonth = new Date(now.getTime() + 30 * DAY);
    expect(isFutureDatedTrade(justInside, null, now)).toBe(false);
    expect(isFutureDatedTrade(nextMonth, null, now)).toBe(true);
    // A past entry with a future exit is future-dated too.
    expect(isFutureDatedTrade(new Date(now.getTime() - DAY), nextMonth, now)).toBe(true);
    const w = notFutureTradeWhere(now);
    expect(w.entryTime).toEqual({ lte: countableCutoff(now) });
  });
});

describe("display fixes from the same round", () => {
  it("prints the discipline drawdown as dollars", () => {
    const t = (pnl: number, day: number): TradeRecord => ({
      id: `t${day}`,
      userId: "u",
      accountId: "a",
      symbol: "ES",
      side: "long",
      entryPrice: 1,
      exitPrice: 1,
      quantity: 1,
      entryTime: new Date(Date.UTC(2026, 6, day, 14)),
      exitTime: new Date(Date.UTC(2026, 6, day, 15)),
      fees: 0,
      pnl,
      strategyTag: null,
      notes: null,
      emotions: null,
      isWin: pnl > 0,
      source: "manual",
    });
    const res = computeDisciplineScore({ trades: [t(1000, 1), t(-9008, 2)], evaluations: {} });
    const risk = res.breakdown.find((c) => c.label === "Risk discipline");
    expect(risk?.detail).toContain("max drawdown $9,008.");
  });

  it("never prints a drawdown share above 100% of peak profit", () => {
    expect(drawdownCaption(599.7, 5.997)).toBe("Max fall from best profit");
    expect(drawdownCaption(250, 0.25)).toBe("Max · 25.0% of peak profit");
    expect(drawdownCaption(0, 0)).toBe("No fall yet");
  });

  it("shows the year on a chart axis only when the range crosses a year", () => {
    const tz = "America/New_York";
    const nov = new Date("2026-11-26T15:00:00Z");
    expect(axisDateStyle([nov, new Date("2026-12-20T15:00:00Z")], tz)).toBe("short");
    expect(axisDateStyle([nov, new Date("2027-01-15T15:00:00Z")], tz)).toBe("medium");
    expect(axisDateStyle([nov], tz)).toBe("short");
  });

  it("keeps ordinary symbols and words whole; only very long ones may break", () => {
    for (const s of ["EURUSD", "BTCUSDT", "MNQZ2026", "SWEEPMES", "SWEEP greedy"]) {
      expect(wrapClass(s)).toBe("break-words");
    }
    expect(wrapClass("SWEEPVERYLONGSYMBOLNAMETHATGOESONANDON1")).toBe("[overflow-wrap:anywhere]");
  });
});
