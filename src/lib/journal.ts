// TradeOS — Trade Journal data-access. Loads a single trade with its owning
// account and its rule results, scoped to the requesting user so one trader can
// never read another's journal. The rule results are graded live through the
// one shared grader (`gradeInContext` -> `gradeTrades`), so they always match
// the Dashboard and the Rule Engine page and can never be a stale saved copy.

import "server-only";
import { prisma } from "@/lib/db";
import { mapTrade, gradeInContext, withLiveCompliance } from "@/lib/data";
import type { TradeRecord, EvalStatus, Severity } from "@/lib/types";

export interface TradeEvaluation {
  id: string;
  ruleId: string;
  ruleName: string;
  status: EvalStatus;
  severity: Severity;
  /** The rule's Weight — what it counts for in this trade's compliance score. */
  weight: number;
  explanation: string;
}

export interface TradeDetail {
  trade: TradeRecord;
  account: {
    id: string;
    name: string;
    kind: string;
    broker: string;
    currency: string;
    startingBalance: number;
  } | null;
  evaluations: TradeEvaluation[];
  /** The trader's own "why I entered" text (not part of the normalized TradeRecord). */
  whyEntered: string | null;
  /** This trade's screenshots, oldest first. Only ids: pictures load through /api/attachments/[id]. */
  screenshots: { id: string }[];
}

/**
 * Load a trade the user owns, its account, and its rule evaluations.
 * Returns `null` when the trade does not exist or is not owned by `userId`.
 */
/** True when this user owns a trade with this id. A cheap check the trade
 *  page's layout runs before its loading screen streams, so a missing (or
 *  someone else's) trade answers with a real 404 status instead of a 200. */
export async function userHasTrade(userId: string, tradeId: string): Promise<boolean> {
  const row = await prisma.trade.findFirst({
    where: { id: tradeId, userId },
    select: { id: true },
  });
  return row !== null;
}

export async function getTradeDetail(
  userId: string,
  tradeId: string
): Promise<TradeDetail | null> {
  const row = await prisma.trade.findFirst({
    where: { id: tradeId, userId },
    include: {
      account: true,
      attachments: {
        where: { kind: "screenshot" },
        select: { id: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!row) return null;

  const base = mapTrade(row);
  const grades = await gradeInContext(userId, [base]);
  const [trade] = withLiveCompliance([base], grades);
  const evaluations: TradeEvaluation[] = (grades.evaluations[row.id] ?? []).map((e) => ({
    id: `${row.id}:${e.ruleId}`,
    ruleId: e.ruleId,
    ruleName: e.ruleName,
    status: e.status as EvalStatus,
    severity: e.severity as Severity,
    weight: grades.weights[e.ruleId] ?? 1,
    explanation: e.explanation,
  }));

  const account = row.account
    ? {
        id: row.account.id,
        name: row.account.name,
        kind: row.account.kind,
        broker: row.account.broker,
        currency: row.account.currency,
        startingBalance: row.account.startingBalance,
      }
    : null;

  return {
    trade,
    account,
    evaluations,
    whyEntered: row.whyEntered ?? null,
    screenshots: row.attachments.map((a) => ({ id: a.id })),
  };
}
