// TradeOS — loads what `gradeTrades` needs for one user: their active
// rulebooks (with scope) and active rules, plus which trades have a screenshot.
// Shared by the saved grades (recompute) and every live grading path, so both
// read the rules and their configs exactly the same way. Read-only; no
// "server-only" import because the seed and regrade scripts reach it through
// recompute.

import { prisma } from "@/lib/db";
import type { Severity, RuleType } from "@/lib/types";
import { coerceConfig } from "./config";
import type { EvalContext } from "./engine";
import type { GradingInputs } from "./grade";

export async function loadGradingInputs(userId: string): Promise<GradingInputs> {
  const [ruleBooks, screenshots] = await Promise.all([
    prisma.ruleBook.findMany({
      where: { userId, isActive: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: {
        rules: { where: { isActive: true }, orderBy: [{ order: "asc" }, { id: "asc" }] },
      },
    }),
    // At most a few hundred rows per user (the screenshot quota is 200).
    prisma.attachment.findMany({
      where: { kind: "screenshot", trade: { userId } },
      select: { tradeId: true },
    }),
  ]);

  const ctxByTradeId: Record<string, EvalContext> = {};
  for (const s of screenshots) ctxByTradeId[s.tradeId] = { hasScreenshot: true };

  let activeRuleCount = 0;
  const books = ruleBooks.map((rb) => {
    activeRuleCount += rb.rules.length;
    return {
      id: rb.id,
      scope: rb.scope,
      scopeValue: rb.scopeValue,
      rules: rb.rules.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type as RuleType,
        severity: r.severity as Severity,
        weight: r.weight,
        // The engine validates each config itself; a broken one is reported
        // as "not evaluated" rather than graded against defaults.
        config: coerceConfig(r.config),
      })),
    };
  });

  return { books, ctxByTradeId, activeRuleCount };
}
