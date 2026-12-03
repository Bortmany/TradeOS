// TradeOS — how the dashboard's Max Drawdown tile reads.
//
// Display only: the stored numbers (maxDrawdown, maxDrawdownPct) are untouched.
//
// maxDrawdownPct is "the biggest fall as a share of the peak balance" when the
// account has a starting balance (computeMetrics' startingBalance), else "as a
// share of the best profit at that moment". The share is only printed while it
// is a sensible 0-100%; otherwise (a tiny or never-positive profit peak) the
// tile shows the dollar fall instead.

import { formatCurrency, formatPercent } from "@/lib/utils";

export interface DrawdownTile {
  /** The big number. */
  value: string;
  /** The small line under it. */
  hint: string;
}

/**
 * What the percentage was measured against: "balance" when the account(s) have
 * a starting balance (the share of the peak balance — the normal case), else
 * "profit" (the share of the best profit so far).
 */
export type DrawdownBase = "balance" | "profit";

/**
 * The one display rule for max drawdown — the Dashboard tile AND the Analytics
 * Drawdown card both call this, so the two pages always print the same thing.
 */
export function drawdownTile(
  maxDrawdown: number,
  maxDrawdownPct: number,
  base: DrawdownBase = "profit"
): DrawdownTile {
  const dollars = formatCurrency(-Math.abs(maxDrawdown));
  const peak = base === "balance" ? "peak balance" : "peak profit";
  if (!(maxDrawdown > 0)) {
    return {
      value: formatCurrency(0),
      hint: base === "balance" ? "No fall from your peak balance yet" : "No fall from your best profit yet",
    };
  }
  if (Number.isFinite(maxDrawdownPct) && maxDrawdownPct > 0 && maxDrawdownPct <= 1) {
    return { value: formatPercent(maxDrawdownPct), hint: `of ${peak} · ${dollars}` };
  }
  return {
    value: dollars,
    hint: base === "balance" ? "biggest fall from your peak balance" : "biggest fall from your best profit",
  };
}

/**
 * The small caption under the analytics Drawdown card's dollar figure. Same
 * rule as the dashboard tile: the share of peak profit is only printed while it
 * is a real 0-100% share; past that ("599.7%") it says what the figure is.
 */
export function drawdownCaption(maxDrawdown: number, maxDrawdownPct: number): string {
  if (!(maxDrawdown > 0)) return "No fall yet";
  if (Number.isFinite(maxDrawdownPct) && maxDrawdownPct > 0 && maxDrawdownPct <= 1) {
    return `Max · ${formatPercent(maxDrawdownPct)} of peak profit`;
  }
  return "Max fall from best profit";
}
