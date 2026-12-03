// Fix round 3 from a browser tester's report (21 Nov 2026). Each block pins
// one fix so it can't quietly come back:
//   A. on a phone, the Backtesting tables (and the other wide tables) become
//      stacked cards that show every value and every action;
//   B. "Rule adherence" is ONE number (severity-weighted) on the Dashboard,
//      Rule Engine, period reports, weekly review and coach inputs;
//   C. a rulebook can't be scoped to another user's account;
//   D. replay From after To is refused; zero shows "$0.00" not "-$0.00";
//      a negative starting balance gets the app's own message; a spring-forward
//      time that doesn't exist says so;
//   E. the discipline breakdown's drawdown reads as money.

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";

const { session } = vi.hoisted(() => ({
  session: { current: null as null | Record<string, unknown> },
}));
vi.mock("@/lib/auth", () => ({
  withUser:
    (handler: (user: unknown, ...args: unknown[]) => Promise<Response>) =>
    async (...args: unknown[]) => {
      if (!session.current) return new Response("Unauthorized", { status: 401 });
      return handler(session.current, ...args);
    },
  requireUser: async () => {
    if (!session.current) throw new Error("UNAUTHORIZED");
    return session.current;
  },
  getCurrentUser: async () => session.current,
}));
// The pages embed client components that ask for the router.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: () => {
    throw new Error("REDIRECT");
  },
}));

import { prisma } from "@/lib/db";
import { POST as createTrade } from "@/app/api/trades/route";
import { POST as createAccount } from "@/app/api/accounts/route";
import { POST as createBook, PATCH as patchBook } from "@/app/api/rulebooks/route";
import { POST as createRule } from "@/app/api/rules/route";
import { POST as createBacktest } from "@/app/api/backtests/route";
import { getDashboardData } from "@/lib/data";
import { getRuleBooksWithStats } from "@/lib/rules-data";
import { buildReport, buildWeekReport } from "@/lib/reports";
import { buildCoachingContext } from "@/lib/ai/context";
import { etDateStartUtc, etDateEndUtc } from "@/lib/backtest/time";
import { summarizeAdherence } from "@/lib/rules/adherence";
import { computeDisciplineScore } from "@/lib/discipline/score";
import { formatCurrency, isSkippedWallTime } from "@/lib/utils";
import type { TradeRecord } from "@/lib/types";

if ((process.env.DATABASE_URL ?? "").includes("dev.db")) {
  throw new Error("Refusing to run: DATABASE_URL points at the dev database.");
}

const stamp = Date.now();
const created: string[] = [];
const WEEK = "2026-09-14"; // Mon 14 – Sun 20 Sep 2026, a fixed past week
const DAY = "2026-09-15";
const at = (hhmmEt: string) => `${DAY}T${hhmmEt}:00-04:00`; // EDT

const json = (method: string, body: unknown) =>
  new Request("http://localhost/api/x", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

async function call(res: Response | Promise<Response>) {
  const r = await res;
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
}
async function ok(res: Response | Promise<Response>) {
  const { status, body } = await call(res);
  expect(status, JSON.stringify(body)).toBe(200);
  return body;
}

async function makeUser(tag: string) {
  const u = await prisma.user.create({
    data: {
      email: `round3-${tag}-${stamp}@example.com`,
      passwordHash: "x",
      plan: "pro",
      billingStatus: "active",
      timezone: "America/New_York",
    },
  });
  created.push(u.id);
  signIn(u);
  return u;
}
function signIn(u: { id: string; email: string }) {
  session.current = {
    id: u.id,
    email: u.email,
    displayName: null,
    plan: "pro",
    billingStatus: "active",
    timezone: "America/New_York",
    trialEndsAt: null,
  };
}
async function account(userId: string, name: string) {
  return prisma.tradingAccount.create({ data: { userId, name, startingBalance: 50000 } });
}
async function trade(accountId: string, time: string, quantity: number, pnl: number) {
  const body = await ok(
    createTrade(
      json("POST", {
        accountId,
        symbol: "MES",
        side: "long",
        entryPrice: 5000,
        exitPrice: 5000 + pnl / (5 * quantity),
        quantity,
        entryTime: at(time),
        exitTime: at(time.replace(/:(\d\d)$/, (_, m) => `:${String(Number(m) + 5).padStart(2, "0")}`)),
      })
    )
  );
  return body.id as string;
}

/** The part of the page between a phone-only block's start and the next "sm and up" block. */
function phoneBlocks(html: string): string[] {
  return html
    .split('class="divide-y divide-border sm:hidden"')
    .slice(1)
    .map((chunk) => chunk.split('class="hidden sm:block"')[0]);
}

beforeAll(() => {
  session.current = null;
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
  await prisma.$disconnect();
});

// --------------------------------------------------------------------------
// B. One "Rule adherence"
// --------------------------------------------------------------------------

describe("B. rule adherence is one number everywhere", () => {
  it("the shared definition weights by severity and skips not-applicable checks", () => {
    const a = summarizeAdherence([
      { status: "fail", severity: "high" },
      { status: "pass", severity: "low" },
      { status: "not_applicable", severity: "high" },
    ]);
    expect(a).toEqual({ pct: 25, passCount: 1, failCount: 1, checks: 2, passWeight: 1, totalWeight: 4 });
    expect(summarizeAdherence([]).pct).toBe(100);
    expect(summarizeAdherence([]).checks).toBe(0);
  });

  it("Dashboard, Rule Engine, period report, weekly review and coach agree (mixed severities)", async () => {
    const u = await makeUser("adherence");
    const a = await account(u.id, "Main");
    const rb = (await ok(createBook(json("POST", { name: "Plan", scope: "all" })))).id as string;
    await ok(
      createRule(json("POST", { ruleBookId: rb, name: "Max 1 contract", type: "max_contracts", severity: "high", config: { maxContracts: 1 } }))
    );
    await ok(
      createRule(json("POST", { ruleBookId: rb, name: "Max 10 a day", type: "max_trades", severity: "low", config: { maxPerDay: 10 } }))
    );
    // Two trades of 2 contracts: the high rule fails twice, the low one passes
    // twice. Plain pass count = 50%; weighted = 2 / (2 + 6) = 25%.
    await trade(a.id, "10:00", 2, 50);
    await trade(a.id, "11:00", 2, -25);

    const dash = await getDashboardData(u.id);
    const engine = await getRuleBooksWithStats(u.id);
    const week = await buildWeekReport(u.id, WEEK);
    const day = await buildReport(u.id, "day", undefined, DAY);
    const coach = await buildCoachingContext(u.id, { from: etDateStartUtc(WEEK), to: etDateEndUtc("2026-09-20") });

    expect(dash.discipline.ruleAdherence).toBe(25);
    expect(dash.discipline.breakdown.find((b) => b.label === "Rule adherence")?.score).toBe(25);
    expect(engine.adherence).toBe(25);
    expect(engine.books[0].adherence).toBe(25);
    expect(week.compliance.adherencePct).toBe(25);
    expect(day.compliance.adherencePct).toBe(25);
    expect(coach?.discipline.ruleAdherence).toBe(25);
    // The plain counts are still shown, under their own names.
    expect({ pass: engine.passCount, fail: engine.failCount }).toEqual({ pass: 2, fail: 2 });
    expect(week.compliance.totalFails).toBe(2);
    // One rule has one severity, so its own adherence is its plain pass share.
    const rules = engine.books[0].rules;
    expect(rules.find((r) => r.type === "max_contracts")?.adherence).toBe(0);
    expect(rules.find((r) => r.type === "max_trades")?.adherence).toBe(100);
  });
});

// --------------------------------------------------------------------------
// C. Rulebook scope ownership
// --------------------------------------------------------------------------

describe("C. a rulebook can't be scoped to another user's account", () => {
  it("create and edit with a foreign or made-up account id answer 'Account not found.'", async () => {
    const other = await makeUser("victim");
    const theirs = await account(other.id, "Theirs");
    const me = await makeUser("crafter");
    const mine = await account(me.id, "Mine");

    for (const scopeValue of [theirs.id, "not-a-real-id"]) {
      const res = await call(createBook(json("POST", { name: "Sneaky", scope: "account", scopeValue })));
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({ ok: false, error: "Account not found." });
    }
    expect(await prisma.ruleBook.count({ where: { userId: me.id } })).toBe(0);

    const id = (await ok(createBook(json("POST", { name: "Mine", scope: "account", scopeValue: mine.id })))).id as string;

    // Edit: switching the value, or switching scope while a foreign value is sent.
    const r1 = await call(patchBook(json("PATCH", { id, scopeValue: theirs.id })));
    expect(r1.status).toBe(404);
    expect(r1.body.error).toBe("Account not found.");
    const all = (await ok(createBook(json("POST", { name: "All", scope: "all" })))).id as string;
    const r2 = await call(patchBook(json("PATCH", { id: all, scope: "account", scopeValue: theirs.id })));
    expect(r2.status).toBe(404);

    const saved = await prisma.ruleBook.findMany({ where: { userId: me.id }, orderBy: { createdAt: "asc" } });
    expect(saved.map((b) => [b.scope, b.scopeValue])).toEqual([
      ["account", mine.id],
      ["all", null],
    ]);
    // Renaming without touching the scope still works; a strategy tag is free text.
    await ok(patchBook(json("PATCH", { id, name: "Renamed" })));
    await ok(createBook(json("POST", { name: "ORB", scope: "strategy", scopeValue: "ORB" })));
  });
});

// --------------------------------------------------------------------------
// D. Validation
// --------------------------------------------------------------------------

describe("D1. replay test window", () => {
  it("From after To is refused and records nothing; a same-day window is fine", async () => {
    const u = await makeUser("replay-dates");
    const res = await call(
      createBacktest(json("POST", { kind: "replay", name: "Backwards", from: "2026-09-20", to: "2026-09-10" }))
    );
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ ok: false, error: "From must be before To.", field: "from" });
    expect(await prisma.backtestRun.count({ where: { userId: u.id } })).toBe(0);
    await ok(createBacktest(json("POST", { kind: "replay", name: "One day", from: DAY, to: DAY })));
  });

  it("money that rounds to zero never prints with a minus sign", () => {
    expect(formatCurrency(-0)).toBe("$0.00");
    expect(formatCurrency(-0.004)).toBe("$0.00");
    expect(formatCurrency(-0, { sign: true })).toBe("$0.00");
    expect(formatCurrency(-0.01, { compact: true })).toBe("$0");
    expect(formatCurrency(-0.01)).toBe("-$0.01");
    expect(formatCurrency(-12.5, { sign: true })).toBe("-$12.50");
    expect(formatCurrency(12.5, { sign: true })).toBe("+$12.50");
  });
});

describe("D2. a negative starting balance", () => {
  it("the server names the box, and the form shows that instead of the browser bubble", async () => {
    await makeUser("balance");
    const res = await call(createAccount(json("POST", { name: "Neg", startingBalance: -100 })));
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "Starting balance can't be negative.", field: "startingBalance" });
    // The browser's own check (min=0) would stop the form before the app's
    // message could show; the form turns it off and has no min on that box.
    const src = readFileSync(
      fileURLToPath(new URL("../src/components/accounts/account-dialog.tsx", import.meta.url)),
      "utf8"
    );
    expect(src).toMatch(/<form[^>]*noValidate/);
    expect(src).not.toContain("min={0}");
  });
});

describe("D3. a spring-forward time that doesn't exist", () => {
  it("is spotted, and manual entry says so instead of 'exit before entry'", async () => {
    expect(isSkippedWallTime("2026-03-08T02:30", "America/New_York")).toBe(true);
    expect(isSkippedWallTime("2026-03-08T03:30", "America/New_York")).toBe(false);
    expect(isSkippedWallTime("2026-11-01T01:30", "America/New_York")).toBe(false); // doubled, not skipped
    expect(isSkippedWallTime("2026-03-29T02:30", "Europe/London")).toBe(false); // London skips 01:00-02:00
    expect(isSkippedWallTime("2026-03-29T01:30", "Europe/London")).toBe(true);

    const u = await makeUser("spring");
    const a = await account(u.id, "Main");
    const res = await call(
      createTrade(
        json("POST", {
          accountId: a.id,
          symbol: "MES",
          side: "long",
          entryPrice: 5000,
          exitPrice: 5001,
          quantity: 1,
          entryTime: "2026-03-08T02:30",
          exitTime: "2026-03-08T03:10",
        })
      )
    );
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("entryTime");
    expect(res.body.error).toContain("Entry time 02:30 doesn't exist on that day");
    expect(res.body.error).toContain("clocks go forward");
    expect(String(res.body.error)).not.toContain("before entry");
    expect(await prisma.trade.count({ where: { userId: u.id } })).toBe(0);
  });
});

// --------------------------------------------------------------------------
// E. Drawdown as money
// --------------------------------------------------------------------------

describe("E. the discipline breakdown's drawdown", () => {
  it("reads as money", () => {
    const base = {
      userId: "u",
      accountId: "a",
      symbol: "MES",
      side: "long" as const,
      entryPrice: 1,
      exitPrice: 1,
      quantity: 1,
      fees: 0,
      strategyTag: null,
      notes: null,
      emotions: null,
      source: "manual" as const,
      isWin: null,
    };
    const t = (id: string, day: string, pnl: number): TradeRecord => ({
      ...base,
      id,
      pnl,
      entryTime: new Date(`${day}T14:00:00Z`),
      exitTime: new Date(`${day}T14:05:00Z`),
    });
    const score = computeDisciplineScore({
      trades: [t("1", "2026-09-14", 500), t("2", "2026-09-15", -1100)],
      evaluations: {},
    });
    const risk = score.breakdown.find((b) => b.label === "Risk discipline")!;
    expect(risk.detail).toContain("max drawdown $1,100.");
  });
});

// --------------------------------------------------------------------------
// A. Phone layouts
// --------------------------------------------------------------------------

describe("A. wide tables become stacked cards on a phone", () => {
  it("Backtesting: each recorded test and dataset shows every value and its actions", async () => {
    const u = await makeUser("phone");
    const a = await account(u.id, "Main");
    await trade(a.id, "10:00", 1, 40);
    await trade(a.id, "11:00", 1, -15);
    const runId = (await ok(createBacktest(json("POST", { kind: "replay", name: "Everything" })))).id as string;
    await ok(createBacktest(json("POST", { kind: "replay", name: "Empty window", from: "2020-01-01", to: "2020-01-02" })));
    await prisma.marketDataset.create({
      data: {
        userId: u.id,
        name: "ES 5m",
        symbol: "ES",
        timeframe: "5m",
        candleCount: 0,
        candles: "[]",
      },
    });

    const { default: BacktestPage } = await import("@/app/(app)/backtest/(list)/page");
    const html = renderToStaticMarkup(await BacktestPage());
    const [runs, datasets] = phoneBlocks(html);
    for (const label of ["Trades", "Win rate", "Net P&amp;L", "Created"]) expect(runs).toContain(label);
    expect(runs).toContain("Everything");
    expect(runs).toContain("+$25.00");
    expect(runs).toContain('aria-label="Edit test"');
    expect(runs).toContain('aria-label="Delete test"');
    // The empty test reads $0.00 (never "-$0.00") on both layouts.
    expect(html).not.toContain("-$0.00");
    for (const label of ["Symbol", "Bar size", "Candles", "Range"]) expect(datasets).toContain(label);
    expect(datasets).toContain('aria-label="Delete dataset"');
    // The laptop table is still there, behind sm:.
    expect(html).toContain('class="hidden sm:block"');

    const { default: DetailPage } = await import("@/app/(app)/backtest/[id]/page");
    const detail = renderToStaticMarkup(await DetailPage({ params: Promise.resolve({ id: runId }) }));
    const [kept] = phoneBlocks(detail);
    expect(kept).toContain("MES");
    expect(kept).toContain("+$40.00");
    expect(kept).toContain("-$15.00");
    expect(kept).toContain("Qty 1");
  });

  it("Accounts: the comparison table is laptop-only (the cards above carry every value)", async () => {
    const u = await makeUser("phone-accounts");
    await account(u.id, "Main");
    const { default: AccountsPage } = await import("@/app/(app)/accounts/page");
    const html = renderToStaticMarkup(await AccountsPage());
    expect(html).toMatch(/class="[^"]*hidden sm:block[^"]*"[^>]*>(?:(?!<\/table>).)*Profit factor/s);
  });
});
