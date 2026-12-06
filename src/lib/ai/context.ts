// TradeOS — builds the CoachingContext the provider is given. Read-only: the
// rule engine runs IN MEMORY (never recomputeUserCompliance, which writes).
// Grading goes through `gradeInContext` -> the shared `gradeTrades`.
// The deterministic core never imports from here.

import { getTrades, gradeInContext, withLiveCompliance } from "@/lib/data";
import { computeMetrics } from "@/lib/analytics";
import { computeDisciplineScore } from "@/lib/discipline/score";
import type { CoachingContext } from "./types";

export async function buildCoachingContext(
  userId: string,
  range: { from: Date; to: Date }
): Promise<CoachingContext | null> {
  const loaded = await getTrades(userId, { from: range.from, to: range.to });
  if (loaded.length === 0) return null;
  // The one shared grader (rulebook scope + screenshots, whole account days),
  // so the coach sees the same rule results as every page.
  const grades = await gradeInContext(userId, loaded);
  const evaluations = grades.evaluations;
  const trades = withLiveCompliance(loaded, grades);
  const violations = Object.values(evaluations)
    .flat()
    .filter((e) => e.status === "fail")
    .map((e) => ({ ruleName: e.ruleName, explanation: e.explanation, severity: e.severity }));
  return {
    userId,
    trades,
    metrics: computeMetrics(trades),
    discipline: computeDisciplineScore({ trades, evaluations }),
    violations,
    timeframe: { from: range.from, to: range.to },
  };
}
