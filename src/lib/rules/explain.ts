// TradeOS — plain-words explanations of the two rule numbers, so a trader can
// check either one by hand from what the screen shows. Pure; labels are built
// from the same multipliers the maths uses, so the words can't drift from it.
//
// Two different numbers, two different weightings (see docs/CONTRACTS.md):
//   • Rule adherence (`summarizeAdherence`) — each check counts by the rule's
//     SEVERITY: Low ×1, Medium ×2, High ×3. The rule's Weight is not used.
//   • A trade's compliance score (`tradeCompliance`) — each rule counts by its
//     WEIGHT field. Severity is not used.

import { SEVERITY_WEIGHT } from "@/lib/rules/adherence";
import type { Severity } from "@/lib/types";

const SEVERITY_NAMES: Record<Severity, string> = { low: "Low", medium: "Medium", high: "High" };

function isSeverity(s: string): s is Severity {
  return s === "low" || s === "medium" || s === "high";
}

/** "Counts ×3 in Rule adherence (High)" — what a rule's severity does. */
export function adherenceCountsLabel(severity: string): string {
  const s: Severity = isSeverity(severity) ? severity : "medium";
  return `Counts ×${SEVERITY_WEIGHT[s]} in Rule adherence (${SEVERITY_NAMES[s]})`;
}

/** "Weight in trade grade: 1" — what a rule's Weight field does. */
export function tradeGradeWeightLabel(weight: number): string {
  return `Weight in trade grade: ${weight}`;
}

/** One line beside Rule adherence. */
export const ADHERENCE_HOW =
  `How this is worked out: every rule check that applied counts by its severity — ` +
  `Low ×${SEVERITY_WEIGHT.low}, Medium ×${SEVERITY_WEIGHT.medium}, High ×${SEVERITY_WEIGHT.high}. ` +
  `Rule adherence is the passed checks' share of that total. A rule's Weight does not change it.`;

/** One line beside a trade's compliance score. */
export const TRADE_GRADE_HOW =
  "How this is worked out: each rule that applied to this trade counts by its Weight " +
  "(set when you edit the rule). The score is the weight of the rules it passed out of " +
  "the weight of all rules that applied. Severity does not change it.";
