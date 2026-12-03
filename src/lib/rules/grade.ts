// TradeOS — the ONE grading function (Package B).
// Every screen that shows a rule result or a discipline score grades through
// `gradeTrades`: the saved grades (`recomputeUserCompliance`) and the live
// grading done on page load (Dashboard, Analytics, Rule Engine, trade page,
// journal rows, reports / weekly review, coach inputs). It respects each
// rulebook's scope (all | strategy | account) and the per-trade screenshot
// context, so the same trades always give the same pass/fail counts and
// discipline score on every page. Pure and deterministic, no DB access.

import type { TradeRecord } from "@/lib/types";
import { evaluateTrades, type RuleLike, type EvalResult, type EvalContext } from "./engine";

/** One active rulebook with its active rules, as the grader needs it. */
export interface GradingBook {
  id: string;
  scope: string; // all | strategy | account
  scopeValue: string | null;
  rules: RuleLike[];
}

/** Everything grading reads besides the trades themselves. */
export interface GradingInputs {
  books: GradingBook[];
  /** Per-trade context (screenshot presence), keyed by trade id. */
  ctxByTradeId: Record<string, EvalContext>;
  /** Active rules across the active rulebooks (0 = no rulebook yet). */
  activeRuleCount: number;
}

/** Filter trades by rulebook scope. */
export function scopeTrades(
  trades: TradeRecord[],
  scope: string,
  scopeValue: string | null
): TradeRecord[] {
  switch (scope) {
    case "strategy":
      return scopeValue ? trades.filter((t) => t.strategyTag === scopeValue) : [];
    case "account":
      return scopeValue ? trades.filter((t) => t.accountId === scopeValue) : [];
    case "all":
    default:
      return trades;
  }
}

/**
 * Grade `trades` against every active rulebook, each on its own scoped trades
 * (so day-context rules such as max_trades count only that book's trades).
 * Keyed by trade id; a trade no rulebook applies to has no entry. `trades`
 * must hold complete account + ET days (the engine groups by them).
 */
export function gradeTrades(
  trades: TradeRecord[],
  books: GradingBook[],
  ctxByTradeId: Record<string, EvalContext> = {}
): Record<string, EvalResult[]> {
  const out: Record<string, EvalResult[]> = {};
  for (const book of books) {
    if (book.rules.length === 0) continue;
    const scoped = scopeTrades(trades, book.scope, book.scopeValue);
    if (scoped.length === 0) continue;
    const results = evaluateTrades(scoped, book.rules, ctxByTradeId);
    for (const [tradeId, evals] of Object.entries(results)) {
      (out[tradeId] ??= []).push(...evals);
    }
  }
  return out;
}

/** rule id -> rule weight, for the per-trade compliance score. */
export function ruleWeights(books: GradingBook[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const b of books) for (const r of b.rules) m.set(r.id, r.weight);
  return m;
}

/**
 * The per-trade compliance figures shown in the journal and on the trade page
 * (and saved to Trade.complianceScore / violationCount): rule-weight-weighted
 * pass rate over applicable checks, 100 when nothing applied.
 */
export function tradeCompliance(
  evals: EvalResult[] | undefined,
  weights: Map<string, number>
): { complianceScore: number; violationCount: number } {
  const list = evals ?? [];
  const violationCount = list.filter((e) => e.status === "fail").length;
  let passW = 0;
  let totalW = 0;
  for (const e of list) {
    if (e.status === "not_applicable") continue;
    const w = weights.get(e.ruleId) ?? 1;
    totalW += w;
    if (e.status === "pass") passW += w;
  }
  const complianceScore = totalW > 0 ? Math.round((100 * passW) / totalW) : 100;
  return { complianceScore, violationCount };
}
