// TradeOS — plans & feature gating. This is the monetization core.
// Everything that differs between tiers is declared here so gating is a single
// lookup, and pricing/limits can be tuned without hunting through the codebase.

import type { Plan, PlanFeatures } from "@/lib/types";

export interface PlanDefinition {
  id: Plan;
  name: string;
  priceMonthly: number; // USD
  // USD for a whole year, paid up front. 0 means "this plan is not sold
  // annually" (the free tier). Deliberately priced at ten months of the monthly
  // price, so a year costs two months less.
  priceAnnual: number;
  tagline: string;
  highlighted?: boolean;
  features: PlanFeatures;
  // Marketing bullet list shown on the pricing page.
  bullets: string[];
}

// NOTE: nothing about the payment provider lives in this file — which price id
// belongs to which plan is decided in `src/lib/billing/paddle.ts`, the one
// module that knows the provider exists. This file is safe to import from
// client components; that one is not.

export const PLAN_DEFINITIONS: Record<Plan, PlanDefinition> = {
  free: {
    id: "free",
    name: "Starter",
    priceMonthly: 0,
    priceAnnual: 0, // nothing to bill — the free tier has no annual price
    tagline: "Build the journaling habit.",
    features: {
      maxAccounts: 1,
      maxTradesPerImport: 200,
      historyDays: 30,
      maxRuleBooks: 1,
      maxRules: 3,
      // The rule engine is NOT a paid gate any more: every tier has it, so a
      // free trader's discipline score is graded against real rules of their
      // own. What Pro buys is the cap coming off (maxRuleBooks / maxRules).
      ruleEngine: true,
      propFirmModule: false,
      reports: false,
      advancedAnalytics: false,
      backtesting: false,
      aiCoaching: true,
    },
    bullets: [
      "1 trading account",
      "Manual + CSV import (up to 200 trades)",
      "Core dashboard & equity curve",
      "Rule engine: 1 rulebook, up to 3 rules",
      "Discipline score graded on every trade",
      "30 days of history",
      "AI coach: 3 notes a day",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceMonthly: 29,
    priceAnnual: 290, // ten months' worth — two months free
    tagline: "Every trade graded, every limit watched.",
    highlighted: true,
    features: {
      maxAccounts: Infinity,
      maxTradesPerImport: 10_000,
      historyDays: Infinity,
      maxRuleBooks: Infinity,
      maxRules: Infinity,
      ruleEngine: true,
      propFirmModule: true,
      reports: true,
      advancedAnalytics: true,
      backtesting: true,
      aiCoaching: true,
    },
    bullets: [
      "Unlimited accounts",
      "Unlimited rulebooks & rules (no-code engine)",
      "Full analytics (by time, session, strategy, weekday)",
      "Strategy backtesting + testing portal",
      "Unlimited history",
      "Daily / weekly / monthly reports",
      "Prop-firm tracker (Topstep, Apex, TPT presets)",
      "Live drawdown and daily-loss-limit guardrails, plus consistency and profit-target monitoring",
      "AI coach: 10 notes a day",
    ],
  },
  elite: {
    id: "elite",
    name: "Elite",
    priceMonthly: 59,
    priceAnnual: 590, // ten months' worth — two months free
    tagline: "For heavy importers and early adopters.",
    features: {
      maxAccounts: Infinity,
      maxTradesPerImport: 100_000,
      historyDays: Infinity,
      maxRuleBooks: Infinity,
      maxRules: Infinity,
      ruleEngine: true,
      propFirmModule: true,
      reports: true,
      advancedAnalytics: true,
      backtesting: true,
      aiCoaching: true,
    },
    bullets: [
      "Everything in Pro",
      "Import up to 100,000 trades at once (Pro: 10,000)",
      "Priority support",
      "AI coach: 25 notes a day",
    ],
  },
};

export const TRIAL_DAYS = 14;

export function getFeatures(plan: Plan): PlanFeatures {
  return PLAN_DEFINITIONS[plan].features;
}

/**
 * What paying for a year saves, worked out from the table above rather than
 * written into the copy twice. `months` is that saving expressed in months of
 * the monthly price — the "two months free" line every screen shows.
 * Both numbers are 0 for a plan that isn't sold annually.
 */
export function annualSavings(plan: Plan): { amount: number; months: number } {
  const { priceMonthly, priceAnnual } = PLAN_DEFINITIONS[plan];
  if (priceAnnual <= 0 || priceMonthly <= 0) return { amount: 0, months: 0 };
  const amount = priceMonthly * 12 - priceAnnual;
  return { amount, months: Math.round(amount / priceMonthly) };
}

/* ------------------------------------------------------------------------ */
/* Trials and who gets which plan                                            */
/* ------------------------------------------------------------------------ */

/**
 * The account fields every access decision reads. A signed-in SessionUser fits
 * as-is. `trialEndsAt` is REQUIRED on purpose, so no caller can forget it and
 * quietly hand out a trial that never ends. A free trial with no recorded end
 * date counts as ENDED (every sign-up records one, so a missing date is never a
 * reason to give Pro away).
 */
export interface BillingSubject {
  plan: string;
  billingStatus: string;
  trialEndsAt: Date | string | null;
}

/**
 * THE ONE TIME ZONE FOR TRIAL DATES: UTC. A trial runs to the END of the UTC
 * calendar day its end date falls on — access stops at 00:00 UTC the next day —
 * and every "days left" / "ended on" line counts and prints days in UTC too, so
 * the countdown, the gate and the date shown can never disagree. (Using the
 * trader's own saved zone would let anyone stretch a trial by changing it.)
 */
export const TRIAL_TIME_ZONE = "UTC";

const DAY_MS = 86_400_000;

function utcDayStart(at: Date): number {
  return Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function savedPlan(plan: string): Plan {
  return plan in PLAN_DEFINITIONS ? (plan as Plan) : "free";
}

/** The moment trial access stops: 00:00 UTC on the day after the end date. */
export function trialAccessEndsAt(trialEndsAt: Date): Date {
  return new Date(utcDayStart(trialEndsAt) + DAY_MS);
}

/**
 * Where a FREE account's trial stands. Only a free (Starter) account on
 * "trialing" has a free trial: a paid Pro/Elite account whose payment provider
 * says "trialing" is paying, so its trial dates change nothing ("none").
 *  - active: Pro access; `daysLeft` 0 means the last day (UTC) is today.
 *  - ended:  Starter access from now on; `endedOn` is the last trial day (null
 *            when no end date was ever recorded).
 */
export type FreeTrialState =
  | { kind: "none" }
  | { kind: "active"; daysLeft: number; endsOn: Date }
  | { kind: "ended"; endedOn: Date | null };

export function freeTrialState(subject: BillingSubject, now: Date = new Date()): FreeTrialState {
  if (subject.billingStatus !== "trialing" || savedPlan(subject.plan) !== "free") {
    return { kind: "none" };
  }
  const endsOn = toDate(subject.trialEndsAt);
  if (!endsOn) return { kind: "ended", endedOn: null };
  if (now.getTime() >= trialAccessEndsAt(endsOn).getTime()) return { kind: "ended", endedOn: endsOn };
  const daysLeft = Math.max(0, Math.round((utcDayStart(endsOn) - utcDayStart(now)) / DAY_MS));
  return { kind: "active", daysLeft, endsOn };
}

/** "21 Nov 2026" — a trial date printed in the trial time zone (UTC). */
export function formatTrialDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TRIAL_TIME_ZONE,
  }).format(date);
}

/**
 * The last-day countdown with the exact moment access stops, in the trader's
 * OWN time zone — e.g. "Trial ends today at 04:00" for a Muscat trader whose
 * trial stops at 00:00 UTC. The moment itself is still the UTC rule above
 * (trialAccessEndsAt); only how it is printed follows the trader's zone. When
 * that moment falls on the trader's next calendar day (e.g. late evening in
 * Muscat), it says "tomorrow" rather than claiming "today".
 */
export function trialEndsSoonLabel(endsOn: Date, timeZone: string, now: Date = new Date()): string {
  const stop = trialAccessEndsAt(endsOn);
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(stop);
  const today = day.format(now);
  const tomorrow = day.format(new Date(now.getTime() + DAY_MS));
  const stopDay = day.format(stop);
  const when = stopDay === today ? "today" : stopDay === tomorrow ? "tomorrow" : formatTrialDate(stop);
  return `Trial ends ${when} at ${time}`;
}

/**
 * The plan whose features this account gets RIGHT NOW. The single place access
 * is decided — every page, API route and limit goes through here.
 *  - A free account in an unexpired trial gets Pro, so they experience the value.
 *  - A free account whose trial has ended gets Starter. Nothing is deleted: what
 *    they made on Pro stays (see the downgrade note in docs/CONTRACTS.md), only
 *    new Pro-only actions are refused.
 *  - A paid account that is active or "trialing" (a provider-side trial on a
 *    paid plan) keeps its plan whatever the trial dates say.
 *  - past_due / canceled fall back to Starter.
 */
export function effectivePlan(subject: BillingSubject, now: Date = new Date()): Plan {
  const plan = savedPlan(subject.plan);
  if (subject.billingStatus === "trialing") {
    if (plan !== "free") return plan;
    return freeTrialState(subject, now).kind === "active" ? "pro" : "free";
  }
  if (subject.billingStatus === "active") return plan;
  return "free";
}

export type FeatureKey = keyof PlanFeatures;

export function hasFeature(
  subject: BillingSubject,
  feature: FeatureKey,
  now: Date = new Date()
): boolean {
  const value = getFeatures(effectivePlan(subject, now))[feature];
  return typeof value === "boolean" ? value : value > 0;
}

export function withinLimit(
  subject: BillingSubject,
  feature: FeatureKey,
  current: number,
  now: Date = new Date()
): boolean {
  const limit = getFeatures(effectivePlan(subject, now))[feature];
  if (typeof limit === "boolean") return limit;
  return current < limit;
}
