// TradeOS — which trades count towards the figures.
//
// Trades saved before the future-date guard existed (e.g. a 2030 typo) stay in
// the journal, where they are flagged "dated in the future — not counted", but
// are left out of every figure: stats, equity curve, reports, prop progress
// and alerts. Uses the same slack as the save-time guard, so "refused when
// saved" and "not counted" always agree. Pure — no server-only imports, so the
// live poller and tests can use it too.

import type { Prisma } from "@prisma/client";
import { TRADE_FUTURE_SLACK_MS, isNotFutureTrade } from "@/lib/validation";

/** The latest moment a trade's entry or exit may sit at and still count. */
export function countableCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() + TRADE_FUTURE_SLACK_MS);
}

/** Prisma filter: neither entry nor exit later than the cutoff above. */
export function notFutureTradeWhere(now: Date = new Date()): Prisma.TradeWhereInput {
  const cutoff = countableCutoff(now);
  return {
    entryTime: { lte: cutoff },
    OR: [{ exitTime: null }, { exitTime: { lte: cutoff } }],
  };
}

/** True when a trade is dated in the future and so is left out of the figures. */
export function isFutureDatedTrade(
  entryTime: Date,
  exitTime: Date | null | undefined,
  now: Date = new Date()
): boolean {
  return !isNotFutureTrade(entryTime, exitTime, now);
}
