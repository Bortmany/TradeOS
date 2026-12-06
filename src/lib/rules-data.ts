// TradeOS — Rule Engine data-access layer.
// Loads a user's rulebooks (active + inactive) with their rules, and joins in
// pass/fail counts per rule to derive per-rule, per-book, and overall
// adherence (severity-weighted, via the shared `summarizeAdherence`). The counts come from grading the trader's trades live through the
// one shared grader (`gradeTrades`, rulebook scope + screenshots) — the same
// call the Dashboard makes — so the two pages always agree and the counts can
// never lag behind an edit. Also exposes `describeRuleConfig`, a pure
// helper that renders a rule's opaque JSON `config` blob into a compact,
// human-readable summary for the UI.

import "server-only";
import { prisma } from "@/lib/db";
import { coerceConfig } from "@/lib/rules/config";
import { gradeTrades } from "@/lib/rules/grade";
import { summarizeAdherence, allEvals } from "@/lib/rules/adherence";
import type { EvalResult } from "@/lib/rules/engine";
import { loadGradingInputs } from "@/lib/rules/grading-inputs";
import { getTrades } from "@/lib/data";
import { RULE_TYPES, type RuleType } from "@/lib/types";

// --------------------------------------------------------------------------
// Shapes returned to the UI
// --------------------------------------------------------------------------

export interface RuleWithStats {
  id: string;
  name: string;
  type: RuleType;
  severity: string;
  weight: number;
  isActive: boolean;
  order: number;
  config: string; // raw JSON string (as stored)
  summary: string; // describeRuleConfig(type, config)
  passCount: number;
  failCount: number;
  adherence: number; // 0-100 (100 when nothing evaluated yet)
}

export interface RuleBookWithStats {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  scope: string;
  scopeValue: string | null;
  /** What the scope reads as on screen — an account's NAME, never its id. */
  scopeLabel: string;
  rules: RuleWithStats[];
  passCount: number;
  failCount: number;
  adherence: number; // 0-100
}

export interface RuleBooksResult {
  books: RuleBookWithStats[];
  passCount: number;
  failCount: number;
  adherence: number; // overall, 0-100
  ruleCount: number;
  /** The trader's own accounts (by name) — the Account scope pick-list. */
  accounts: { id: string; name: string }[];
  /** Strategy tags already on the trader's trades — the Strategy suggestions. */
  strategies: string[];
}

/**
 * How a rulebook's scope reads on screen. An account scope shows the account's
 * name (or "account removed" once it no longer exists) — never the raw id.
 */
export function describeScope(
  scope: string,
  scopeValue: string | null,
  accountNames: ReadonlyMap<string, string>
): string {
  if (scope === "strategy") return `Strategy: ${scopeValue || "none picked"}`;
  if (scope === "account") {
    if (!scopeValue) return "Account: none picked";
    return `Account: ${accountNames.get(scopeValue) ?? "account removed"}`;
  }
  return "All trades";
}

// --------------------------------------------------------------------------
// Human-readable labels for rule types (shared with the UI)
// --------------------------------------------------------------------------

export const RULE_TYPE_LABELS: Record<RuleType, string> = {
  time_window: "Time Window",
  risk_limit: "Risk Limit",
  max_trades: "Max Trades",
  max_contracts: "Max Contracts",
  max_daily_loss: "Daily Loss",
  indicator: "Indicator",
  behavioral: "Behavioral",
  setup_validation: "Setup",
};

function isRuleType(t: string): t is RuleType {
  return (RULE_TYPES as readonly string[]).includes(t);
}


// --------------------------------------------------------------------------
// getRuleBooksWithStats — the page's single data call.
// --------------------------------------------------------------------------

export async function getRuleBooksWithStats(userId: string): Promise<RuleBooksResult> {
  const [books, trades, grading, accounts, strategyRows] = await Promise.all([
    prisma.ruleBook.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      include: { rules: { orderBy: { order: "asc" } } },
    }),
    getTrades(userId),
    loadGradingInputs(userId),
    prisma.tradingAccount.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
    prisma.trade.groupBy({
      by: ["strategyTag"],
      where: { userId, strategyTag: { not: null } },
      orderBy: { strategyTag: "asc" },
    }),
  ]);
  const accountNames = new Map(accounts.map((a) => [a.id, a.name]));

  // ruleId -> its evaluations (inactive rules and rulebooks are not graded).
  // Every adherence figure below comes from the one shared definition
  // (`summarizeAdherence`, severity-weighted), the same one the Dashboard's
  // discipline score uses, so the pages always show the same number.
  const byRule = new Map<string, EvalResult[]>();
  const evaluations = gradeTrades(trades, grading.books, grading.ctxByTradeId);
  for (const e of allEvals(evaluations)) {
    const list = byRule.get(e.ruleId) ?? [];
    list.push(e);
    byRule.set(e.ruleId, list);
  }
  const overall = summarizeAdherence(allEvals(evaluations));

  let ruleCount = 0;

  const mapped: RuleBookWithStats[] = books.map((book) => {
    const bookEvals: EvalResult[] = [];

    const rules: RuleWithStats[] = book.rules.map((r) => {
      const evals = byRule.get(r.id) ?? [];
      bookEvals.push(...evals);
      const c = summarizeAdherence(evals);
      ruleCount += 1;
      const type = isRuleType(r.type) ? r.type : "time_window";
      return {
        id: r.id,
        name: r.name,
        type,
        severity: r.severity,
        weight: r.weight,
        isActive: r.isActive,
        order: r.order,
        config: r.config,
        summary: describeRuleConfig(type, r.config),
        passCount: c.passCount,
        failCount: c.failCount,
        adherence: c.pct,
      };
    });

    const b = summarizeAdherence(bookEvals);

    return {
      id: book.id,
      name: book.name,
      description: book.description,
      isActive: book.isActive,
      scope: book.scope,
      scopeValue: book.scopeValue,
      scopeLabel: describeScope(book.scope, book.scopeValue, accountNames),
      rules,
      passCount: b.passCount,
      failCount: b.failCount,
      adherence: b.pct,
    };
  });

  return {
    books: mapped,
    passCount: overall.passCount,
    failCount: overall.failCount,
    adherence: overall.pct,
    ruleCount,
    accounts,
    strategies: strategyRows.map((r) => r.strategyTag).filter((t): t is string => !!t),
  };
}

// --------------------------------------------------------------------------
// describeRuleConfig — render a config blob into a one-line summary.
// Never throws: a malformed config degrades to the type label.
// --------------------------------------------------------------------------

const TZ_ABBR: Record<string, string> = {
  "America/New_York": "ET",
  "America/Chicago": "CT",
  "America/Denver": "MT",
  "America/Los_Angeles": "PT",
  UTC: "UTC",
};

function money(n: unknown): string {
  const v = Number(n);
  if (!isFinite(v)) return "$0";
  return `$${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** "1 contract" / "3 contracts" — a count word that agrees with its number. */
function countOf(n: unknown, word: string): string {
  return `${n} ${word}${Number(n) === 1 ? "" : "s"}`;
}

export function describeRuleConfig(type: RuleType, configJson: string): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = coerceConfig(configJson) as any;
  try {
    switch (type) {
      case "time_window": {
        if (!c.start || !c.end) return "Time window";
        const tz = TZ_ABBR[c.timezone] ?? c.timezone ?? "";
        return `${c.start}–${c.end}${tz ? ` ${tz}` : ""}`;
      }
      case "risk_limit": {
        const parts: string[] = [];
        if (c.maxLossPerTrade != null) parts.push(`Max loss ${money(c.maxLossPerTrade)}/trade`);
        if (c.maxRiskPct != null) parts.push(`Max risk ${c.maxRiskPct}%`);
        return parts.length ? parts.join(" · ") : "Risk limit";
      }
      case "max_trades":
        return c.maxPerDay != null ? `Max ${countOf(c.maxPerDay, "trade")}/day` : "Max trades/day";
      case "max_contracts":
        return c.maxContracts != null ? `Max ${countOf(c.maxContracts, "contract")}` : "Max contracts";
      case "max_daily_loss":
        return c.maxDailyLoss != null ? `Max daily loss ${money(c.maxDailyLoss)}` : "Max daily loss";
      case "behavioral": {
        if (c.kind === "overtrading") {
          return `Max ${countOf(c.threshold ?? 3, "trade")} within ${c.windowMinutes ?? 15}m`;
        }
        return `No revenge trade within ${c.withinMinutes ?? 5}m`;
      }
      case "indicator":
        return c.requireTag ? `Requires "${c.requireTag}" tag` : "Requires setup tag";
      case "setup_validation": {
        const reqs: string[] = [];
        if (c.requireStrategyTag) reqs.push("strategy tag");
        if (c.requireNotes) reqs.push("notes");
        if (c.requireScreenshot) reqs.push("screenshot");
        return reqs.length ? `Requires ${reqs.join(", ")}` : "No requirements";
      }
      default:
        return "Rule";
    }
  } catch {
    return RULE_TYPE_LABELS[type] ?? "Rule";
  }
}
