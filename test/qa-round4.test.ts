// Fix round 4 (21 Nov 2026). Each block pins one fix so it can't quietly come
// back (the phone navigation fix is pinned in nav-destinations.test.ts):
//   A. a rulebook's Account scope is picked from the trader's own accounts and
//      always shows the account's NAME (or "account removed"), never an id; an
//      "All trades" rulebook never stores an account id;
//   B. every rule shows what really feeds each number — severity for Rule
//      adherence, Weight for the trade grade — and the words reproduce the maths.

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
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
import { POST as createBook, PATCH as patchBook } from "@/app/api/rulebooks/route";
import { POST as createRule } from "@/app/api/rules/route";
import { getRuleBooksWithStats, describeScope } from "@/lib/rules-data";
import { getTradeDetail } from "@/lib/journal";
import { summarizeAdherence, SEVERITY_WEIGHT } from "@/lib/rules/adherence";
import { tradeCompliance } from "@/lib/rules/grade";
import {
  adherenceCountsLabel,
  tradeGradeWeightLabel,
  ADHERENCE_HOW,
  TRADE_GRADE_HOW,
} from "@/lib/rules/explain";
import RulesPage from "@/app/(app)/rules/page";
import type { EvalResult } from "@/lib/rules/engine";

if ((process.env.DATABASE_URL ?? "").includes("dev.db")) {
  throw new Error("Refusing to run: DATABASE_URL points at the dev database.");
}

const stamp = Date.now();
const created: string[] = [];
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
      email: `round4-${tag}-${stamp}@example.com`,
      passwordHash: "x",
      plan: "pro",
      billingStatus: "active",
      timezone: "America/New_York",
    },
  });
  created.push(u.id);
  session.current = {
    id: u.id,
    email: u.email,
    displayName: null,
    plan: "pro",
    billingStatus: "active",
    timezone: "America/New_York",
    trialEndsAt: null,
  };
  return u;
}
async function account(userId: string, name: string) {
  return prisma.tradingAccount.create({ data: { userId, name, startingBalance: 50000 } });
}
async function trade(accountId: string, time: string, quantity: number, strategyTag?: string) {
  const body = await ok(
    createTrade(
      json("POST", {
        accountId,
        symbol: "MES",
        side: "long",
        entryPrice: 5000,
        exitPrice: 5010,
        quantity,
        entryTime: at(time),
        exitTime: at(time.replace(/:(\d\d)$/, (_, m) => `:${String(Number(m) + 5).padStart(2, "0")}`)),
        ...(strategyTag ? { strategyTag } : {}),
      })
    )
  );
  return body.id as string;
}

beforeAll(() => {
  session.current = null;
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
  await prisma.$disconnect();
});

// --------------------------------------------------------------------------
// A. Account picker and scope labels
// --------------------------------------------------------------------------

describe("A. rulebook scope shows names, never ids", () => {
  it("an 'All trades' rulebook never stores an account id, and switching scope drops the old value", async () => {
    const other = await makeUser("other");
    const theirs = await account(other.id, "Theirs");
    const me = await makeUser("me");
    const mine = await account(me.id, "Mine");

    // Create "All trades" with a stray id: saved without it.
    const all = (await ok(createBook(json("POST", { name: "All", scope: "all", scopeValue: mine.id })))).id as string;
    // Edit that changes only the id on an "All trades" book: still nothing stored.
    await ok(patchBook(json("PATCH", { id: all, scopeValue: theirs.id })));
    await ok(patchBook(json("PATCH", { id: all, scopeValue: mine.id })));
    expect((await prisma.ruleBook.findUnique({ where: { id: all } }))?.scopeValue).toBeNull();

    // An account book switched to "All trades" or to a strategy without a new value.
    const acct = (await ok(createBook(json("POST", { name: "Acct", scope: "account", scopeValue: mine.id })))).id as string;
    await ok(patchBook(json("PATCH", { id: acct, scope: "strategy" })));
    expect(await prisma.ruleBook.findUnique({ where: { id: acct } })).toMatchObject({ scope: "strategy", scopeValue: null });
    await ok(patchBook(json("PATCH", { id: acct, scope: "account", scopeValue: mine.id })));
    await ok(patchBook(json("PATCH", { id: acct, scope: "all" })));
    expect(await prisma.ruleBook.findUnique({ where: { id: acct } })).toMatchObject({ scope: "all", scopeValue: null });

    // Ownership is still checked whenever an account scope gets a value.
    const res = await call(patchBook(json("PATCH", { id: acct, scope: "account", scopeValue: theirs.id })));
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Account not found.");

    // Description can now be edited too.
    await ok(patchBook(json("PATCH", { id: acct, description: "Morning only" })));
    expect((await prisma.ruleBook.findUnique({ where: { id: acct } }))?.description).toBe("Morning only");
  });

  it("the Rule Engine lists own accounts and used strategies, and labels the scope by name", async () => {
    const other = await makeUser("other2");
    await account(other.id, "Someone else's account");
    const me = await makeUser("me2");
    const main = await account(me.id, "Topstep 50K");
    const spare = await account(me.id, "Spare");
    await trade(main.id, "10:00", 1, "ORB");
    await trade(main.id, "11:00", 1, "VWAP reclaim");
    await trade(main.id, "12:00", 1);

    await ok(createBook(json("POST", { name: "Main book", scope: "account", scopeValue: main.id })));
    await ok(createBook(json("POST", { name: "Spare book", scope: "account", scopeValue: spare.id })));
    await ok(createBook(json("POST", { name: "ORB book", scope: "strategy", scopeValue: "ORB" })));
    await prisma.tradingAccount.delete({ where: { id: spare.id } });

    const engine = await getRuleBooksWithStats(me.id);
    expect(engine.accounts).toEqual([{ id: main.id, name: "Topstep 50K" }]);
    expect(engine.strategies).toEqual(["ORB", "VWAP reclaim"]);
    expect(engine.books.map((b) => b.scopeLabel)).toEqual([
      "Account: Topstep 50K",
      "Account: account removed",
      "Strategy: ORB",
    ]);

    // The rendered page shows the name and never the raw id.
    const html = renderToStaticMarkup(await RulesPage());
    expect(html).toContain("Account: Topstep 50K");
    expect(html).toContain("Account: account removed");
    expect(html).not.toContain(main.id);
    expect(html).not.toContain(spare.id);
  });

  it("describeScope covers every case", () => {
    const names = new Map([["a1", "Main"]]);
    expect(describeScope("all", null, names)).toBe("All trades");
    expect(describeScope("account", "a1", names)).toBe("Account: Main");
    expect(describeScope("account", "gone", names)).toBe("Account: account removed");
    expect(describeScope("account", null, names)).toBe("Account: none picked");
    expect(describeScope("strategy", "ORB", names)).toBe("Strategy: ORB");
  });
});

// --------------------------------------------------------------------------
// B. Severity vs Weight, explained truthfully
// --------------------------------------------------------------------------

describe("B. every rule shows what feeds each number", () => {
  it("labels are built from the real multipliers", () => {
    expect(adherenceCountsLabel("high")).toBe(`Counts ×${SEVERITY_WEIGHT.high} in Rule adherence (High)`);
    expect(adherenceCountsLabel("medium")).toBe("Counts ×2 in Rule adherence (Medium)");
    expect(adherenceCountsLabel("low")).toBe("Counts ×1 in Rule adherence (Low)");
    expect(tradeGradeWeightLabel(4)).toBe("Weight in trade grade: 4");
    expect(ADHERENCE_HOW).toContain("Low ×1, Medium ×2, High ×3");
    expect(TRADE_GRADE_HOW).toContain("Weight");
  });

  it("a hand check from the on-screen numbers matches both calculations", () => {
    // Rule A: high, weight 1, fails. Rule B: low, weight 4, passes.
    const evals: EvalResult[] = [
      { ruleId: "A", ruleName: "A", status: "fail", severity: "high", explanation: "" },
      { ruleId: "B", ruleName: "B", status: "pass", severity: "low", explanation: "" },
    ];
    const weights = new Map([["A", 1], ["B", 4]]);
    const num = (label: string) => Number(label.match(/(\d+)/)![1]);
    // Rule adherence by the "Counts ×N" labels: 1 / (3 + 1) = 25%.
    const sevA = num(adherenceCountsLabel("high"));
    const sevB = num(adherenceCountsLabel("low"));
    expect(Math.round((100 * sevB) / (sevA + sevB))).toBe(summarizeAdherence(evals).pct);
    expect(summarizeAdherence(evals).pct).toBe(25);
    // Trade grade by the "Weight in trade grade" labels: 4 / (1 + 4) = 80.
    const wA = num(tradeGradeWeightLabel(1));
    const wB = num(tradeGradeWeightLabel(4));
    expect(Math.round((100 * wB) / (wA + wB))).toBe(tradeCompliance(evals, weights).complianceScore);
    expect(tradeCompliance(evals, weights).complianceScore).toBe(80);
  });

  it("the trade page gets each rule's real weight, and the Rule Engine shows both labels", async () => {
    const me = await makeUser("weights");
    const a = await account(me.id, "Main");
    const rb = (await ok(createBook(json("POST", { name: "Book", scope: "all" })))).id as string;
    await ok(
      createRule(json("POST", { ruleBookId: rb, name: "Max 1 contract", type: "max_contracts", severity: "high", weight: 1, config: { maxContracts: 1 } }))
    );
    await ok(
      createRule(json("POST", { ruleBookId: rb, name: "Max 10 a day", type: "max_trades", severity: "low", weight: 4, config: { maxPerDay: 10 } }))
    );
    const t = await trade(a.id, "10:00", 2);

    const detail = await getTradeDetail(me.id, t);
    const byName = Object.fromEntries(detail!.evaluations.map((e) => [e.ruleName, e]));
    expect(byName["Max 1 contract"]).toMatchObject({ status: "fail", weight: 1, severity: "high" });
    expect(byName["Max 10 a day"]).toMatchObject({ status: "pass", weight: 4, severity: "low" });
    // Score unchanged: weight 4 passed of weight 5 applied.
    expect(detail!.trade.complianceScore).toBe(80);
    // Rule adherence unchanged: severity 1 passed of 4.
    expect((await getRuleBooksWithStats(me.id)).adherence).toBe(25);

    const html = renderToStaticMarkup(await RulesPage());
    expect(html).toContain("Counts ×3 in Rule adherence (High)");
    expect(html).toContain("Weight in trade grade: 1");
    expect(html).toContain("Counts ×1 in Rule adherence (Low)");
    expect(html).toContain("Weight in trade grade: 4");
    expect(html).toContain("How this is worked out");
    expect(html).not.toMatch(/>Weight<\/p>/);
  });
});
