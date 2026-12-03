// TradeOS — Rule adherence: THE one definition.
// Pure, deterministic. "Rule adherence" everywhere in the product (Dashboard
// discipline breakdown, Rule Engine overall / per-rulebook / per-rule, period
// reports, the weekly review and the coach inputs) is this number: the share of
// applicable rule checks that passed, weighted by rule severity
// (low 1, medium 2, high 3). `not_applicable` checks are skipped. With no
// applicable check it reads 100 (nothing to violate) and `checks` is 0, which
// screens show as "Not scored yet". For a single rule (one severity) it equals
// the plain pass count share.

import type { Severity } from "@/lib/types";

/** Severity -> weight used for the adherence roll-up. */
export const SEVERITY_WEIGHT: Record<Severity, number> = { low: 1, medium: 2, high: 3 };

export interface AdherenceSummary {
  /** 0..100, whole number, severity-weighted pass share (100 when checks = 0). */
  pct: number;
  passCount: number;
  failCount: number;
  /** Applicable checks (pass + fail). */
  checks: number;
  passWeight: number;
  totalWeight: number;
}

export interface AdherenceInput {
  status: string;
  severity: Severity;
}

export function summarizeAdherence(evals: Iterable<AdherenceInput>): AdherenceSummary {
  let passWeight = 0;
  let totalWeight = 0;
  let passCount = 0;
  let failCount = 0;
  for (const e of evals) {
    if (e.status === "not_applicable") continue;
    const w = SEVERITY_WEIGHT[e.severity];
    totalWeight += w;
    if (e.status === "pass") {
      passWeight += w;
      passCount += 1;
    } else {
      failCount += 1;
    }
  }
  const checks = passCount + failCount;
  const pct = checks === 0 ? 100 : Math.round(Math.min(100, Math.max(0, (100 * passWeight) / totalWeight)));
  return { pct, passCount, failCount, checks, passWeight, totalWeight };
}

/** Flattens a per-trade evaluation map into one list for `summarizeAdherence`. */
export function allEvals<T>(byTrade: Record<string, T[]>): T[] {
  return Object.values(byTrade).flat();
}
