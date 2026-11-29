// Two related pentest findings, both about accepting impossible input:
//   - a trade whose exit is before its entry (manual create AND CSV import)
//   - a time_window rule config with an impossible clock time ("99:99")
//
// `isValidTradeTimeOrder` (src/lib/validation.ts) is the single function both
// the manual trade-create route and every CSV adapter call through
// TradeCollector.add(), so testing it here covers both paths at once; the CSV
// integration test below proves the wiring, end to end, through ingestCsv().

import { describe, it, expect } from "vitest";
import { isValidTradeTimeOrder, isNotFutureTrade, TRADE_FUTURE_SLACK_MS } from "@/lib/validation";
import { TimeWindowConfig } from "@/lib/types";
import { ingestCsv } from "@/lib/ingestion";

describe("isValidTradeTimeOrder", () => {
  const entry = new Date("2026-07-01T14:00:00Z");

  it("accepts an open trade (no exit yet)", () => {
    expect(isValidTradeTimeOrder(entry, null)).toBe(true);
    expect(isValidTradeTimeOrder(entry, undefined)).toBe(true);
  });

  it("accepts an exit after entry", () => {
    expect(isValidTradeTimeOrder(entry, new Date("2026-07-01T14:10:00Z"))).toBe(true);
  });

  it("accepts an exit equal to entry (a zero-duration scalp)", () => {
    expect(isValidTradeTimeOrder(entry, entry)).toBe(true);
  });

  it("rejects an exit before entry", () => {
    expect(isValidTradeTimeOrder(entry, new Date("2026-07-01T13:59:00Z"))).toBe(false);
  });

  it("rejects an exit years before entry (the pentest's example)", () => {
    expect(isValidTradeTimeOrder(entry, new Date("2020-07-01T14:00:00Z"))).toBe(false);
  });
});

// Sweep 29 Nov 2026: a trade dated 2030 was accepted and counted in the stats.
describe("isNotFutureTrade", () => {
  const now = new Date("2026-11-29T12:00:00Z");

  it("accepts a trade in the past or right now", () => {
    expect(isNotFutureTrade(new Date("2026-11-28T14:00:00Z"), new Date("2026-11-28T14:10:00Z"), now)).toBe(true);
    expect(isNotFutureTrade(now, null, now)).toBe(true);
  });

  it("accepts a few hours ahead (a zone-less clock time from east of UTC)", () => {
    // 15:00 in Muscat (UTC+4) sent without a zone reads as 15:00 UTC — 3h "ahead".
    expect(isNotFutureTrade(new Date("2026-11-29T15:00:00Z"), null, now)).toBe(true);
    // UTC+14 is the furthest any zone gets.
    expect(isNotFutureTrade(new Date(now.getTime() + 14 * 3600_000), null, now)).toBe(true);
  });

  it("rejects an entry or exit past the one-day slack", () => {
    const tooLate = new Date(now.getTime() + TRADE_FUTURE_SLACK_MS + 60_000);
    expect(isNotFutureTrade(tooLate, null, now)).toBe(false);
    expect(isNotFutureTrade(new Date("2026-11-28T14:00:00Z"), tooLate, now)).toBe(false);
  });

  it("rejects the sweep's example (a 2030 trade)", () => {
    expect(isNotFutureTrade(new Date("2030-01-01T14:30:00Z"), new Date("2030-01-01T14:45:00Z"), now)).toBe(false);
  });
});

describe("CSV import skips a future-dated trade", () => {
  it("skips the 2030 row and keeps the real one, with the reason", () => {
    const csv =
      "Symbol,Side,Quantity,Entry Price,Exit Price,Entry Time,Exit Time,Fees,PnL\n" +
      "ES,buy,1,5000,5010,2030-01-01T14:00:00Z,2030-01-01T14:10:00Z,0,500\n" +
      "ES,buy,1,5000,5010,2026-07-01T14:00:00Z,2026-07-01T14:10:00Z,0,500\n";

    const result = ingestCsv(csv, "generic");

    expect(result.trades).toHaveLength(1);
    expect(result.skipped).toBe(1);
    expect(result.errors.some((e) => e.includes("dated in the future"))).toBe(true);
  });
});

describe("CSV import rejects an exit before entry", () => {
  it("skips the bad row and keeps the good one, with an explanatory error", () => {
    const csv =
      "Symbol,Side,Quantity,Entry Price,Exit Price,Entry Time,Exit Time,Fees,PnL\n" +
      "ES,buy,1,5000,5010,2026-07-01T14:00:00Z,2020-01-01T00:00:00Z,0,500\n" +
      "ES,buy,1,5000,5010,2026-07-01T14:00:00Z,2026-07-01T14:10:00Z,0,500\n";

    const result = ingestCsv(csv, "generic");

    expect(result.trades).toHaveLength(1);
    expect(result.skipped).toBe(1);
    expect(result.errors.some((e) => e.includes("exit time is before entry time"))).toBe(true);
  });
});

describe("time_window rule config — impossible clock times", () => {
  it("accepts valid HH:MM times", () => {
    const parsed = TimeWindowConfig.safeParse({ start: "09:30", end: "16:00" });
    expect(parsed.success).toBe(true);
  });

  it("accepts the boundary values 00:00 and 23:59", () => {
    expect(TimeWindowConfig.safeParse({ start: "00:00", end: "23:59" }).success).toBe(true);
  });

  it("rejects impossible hours/minutes like 99:99", () => {
    expect(TimeWindowConfig.safeParse({ start: "99:99", end: "16:00" }).success).toBe(false);
  });

  it("rejects an out-of-range hour (24:00) and minute (12:60)", () => {
    expect(TimeWindowConfig.safeParse({ start: "24:00", end: "16:00" }).success).toBe(false);
    expect(TimeWindowConfig.safeParse({ start: "09:30", end: "12:60" }).success).toBe(false);
  });
});
