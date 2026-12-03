// One grader, every page. The Dashboard used to grade trades live while
// ignoring rulebook scope and screenshot presence, so a strategy-only or
// account-only rulebook (or a "screenshot required" rule) gave different
// pass/fail counts and discipline scores than the Rule Engine page's saved
// grades. Every page now grades through `gradeTrades`. Each case below goes
// through the REAL routes (manual entry, rules, rulebooks, screenshots,
// accounts) and asserts that Dashboard == Rule Engine == saved grades == trade
// page == journal rows == weekly report == coach inputs, before and after an edit.

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
}));

const storageDir = mkdtempSync(join(tmpdir(), "tradeos-grading-"));
process.env.LOCAL_STORAGE_DIR = storageDir;

import { prisma } from "@/lib/db";
import { POST as createTrade } from "@/app/api/trades/route";
import { PATCH as patchTrade } from "@/app/api/trades/[id]/route";
import { POST as createBook, PATCH as patchBook } from "@/app/api/rulebooks/route";
import { POST as createRule, PATCH as patchRule } from "@/app/api/rules/route";
import { POST as uploadShot } from "@/app/api/trades/[id]/attachments/route";
import { DELETE as deleteShot } from "@/app/api/attachments/[id]/route";
import { DELETE as deleteAccount } from "@/app/api/accounts/route";
import { getDashboardData, getTradesPage } from "@/lib/data";
import { getRuleBooksWithStats } from "@/lib/rules-data";
import { getTradeDetail } from "@/lib/journal";
import { buildWeekReport } from "@/lib/reports";
import { buildCoachingContext } from "@/lib/ai/context";
import { etDateStartUtc, etDateEndUtc } from "@/lib/backtest/time";

if ((process.env.DATABASE_URL ?? "").includes("dev.db")) {
  throw new Error("Refusing to run: DATABASE_URL points at the dev database.");
}

const stamp = Date.now();
const created: string[] = [];
// A fixed past week (Mon 14 – Sun 20 Sep 2026). Nothing here depends on
// "now", so these dates cannot expire.
const WEEK = "2026-09-14";
const DAY = "2026-09-15";
const at = (hhmmEt: string) => `${DAY}T${hhmmEt}:00-04:00`; // EDT

const json = (method: string, body: unknown) =>
  new Request("http://localhost/api/x", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function ok(res: Response | Promise<Response>): Promise<Record<string, unknown>> {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  expect(r.status, JSON.stringify(body)).toBe(200);
  return body;
}

async function makeUser(tag: string) {
  const u = await prisma.user.create({
    data: {
      email: `grade-${tag}-${stamp}@example.com`,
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

async function trade(accountId: string, time: string, quantity: number, strategyTag: string | null, pnl = 50) {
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
        strategyTag,
      })
    )
  );
  return body.id as string;
}

async function book(scope: "all" | "strategy" | "account", scopeValue: string | null) {
  return (await ok(createBook(json("POST", { name: `Book ${scope}`, scope, scopeValue })))).id as string;
}

async function rule(ruleBookId: string, name: string, type: string, config: unknown) {
  return (await ok(createRule(json("POST", { ruleBookId, name, type, severity: "high", config })))).id as string;
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function pngChunk(type: string, data: Buffer = Buffer.alloc(0)): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, "latin1"), data, Buffer.from([1, 2, 3, 4])]);
}
const PNG = Buffer.concat([
  PNG_SIG,
  pngChunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0])),
  pngChunk("IDAT", Buffer.alloc(8, 7)),
  pngChunk("IEND"),
]);
async function addShot(tradeId: string): Promise<string> {
  const form = new FormData();
  form.append("file", new File([new Uint8Array(PNG)], "shot.png", { type: "image/png" }));
  const encoded = new Response(form);
  const bodyBytes = Buffer.from(await encoded.arrayBuffer());
  const req = new Request(`http://localhost/api/trades/${tradeId}/attachments`, {
    method: "POST",
    headers: { "content-type": encoded.headers.get("content-type")!, "content-length": String(bodyBytes.length) },
    body: new Uint8Array(bodyBytes),
  });
  return (await ok(uploadShot(req, ctx(tradeId)))).id as string;
}

/**
 * Read every page's numbers for this user and assert they all agree.
 * Returns the agreed figures so a case can pin what they should be.
 */
async function agreed(userId: string) {
  const dash = await getDashboardData(userId);
  const engine = await getRuleBooksWithStats(userId);

  // Dashboard pass/fail counts, overall and per rule.
  let pass = 0;
  let fail = 0;
  const perRule = new Map<string, { pass: number; fail: number }>();
  for (const evals of Object.values(dash.evaluations)) {
    for (const e of evals) {
      const c = perRule.get(e.ruleId) ?? { pass: 0, fail: 0 };
      if (e.status === "pass") (pass++, c.pass++);
      if (e.status === "fail") (fail++, c.fail++);
      perRule.set(e.ruleId, c);
    }
  }

  // Rule Engine page.
  expect({ pass: engine.passCount, fail: engine.failCount }).toEqual({ pass, fail });
  for (const b of engine.books) {
    for (const r of b.rules) {
      expect({ pass: r.passCount, fail: r.failCount }).toEqual(perRule.get(r.id) ?? { pass: 0, fail: 0 });
    }
  }

  // Saved grades (what the alerts and discipline history read).
  const saved = await prisma.ruleEvaluation.groupBy({ by: ["status"], where: { userId }, _count: { _all: true } });
  const savedCount = (s: string) => saved.find((g) => g.status === s)?._count._all ?? 0;
  expect({ pass: savedCount("pass"), fail: savedCount("fail") }).toEqual({ pass, fail });
  const snap = await prisma.disciplineSnapshot.findFirst({ where: { userId, period: "all" } });
  expect(snap?.overall).toBe(dash.discipline.overall);
  expect(snap?.ruleAdherence).toBe(dash.discipline.ruleAdherence);

  // Trade page and journal rows, trade by trade, against the saved copy too.
  const savedTrades = await prisma.trade.findMany({ where: { userId } });
  const page = await getTradesPage(userId, { limit: 100 });
  for (const t of savedTrades) {
    const detail = (await getTradeDetail(userId, t.id))!;
    const dashStatuses = (dash.evaluations[t.id] ?? []).map((e) => `${e.ruleId}:${e.status}`).sort();
    expect(detail.evaluations.map((e) => `${e.ruleId}:${e.status}`).sort()).toEqual(dashStatuses);
    expect(detail.trade.complianceScore).toBe(t.complianceScore);
    expect(detail.trade.violationCount).toBe(t.violationCount);
    const row = page.rows.find((r) => r.id === t.id)!;
    expect(row.complianceScore).toBe(t.complianceScore);
    expect(row.violationCount).toBe(t.violationCount);
  }

  // Weekly review and coach inputs (every trade here is in that one week).
  const week = await buildWeekReport(userId, WEEK);
  expect(week.compliance.totalFails).toBe(fail);
  const coach = await buildCoachingContext(userId, {
    from: etDateStartUtc(WEEK),
    to: etDateEndUtc("2026-09-20"),
  });
  if (coach) {
    expect(coach.discipline.overall).toBe(dash.discipline.overall);
    expect(coach.violations.length).toBe(fail);
    expect(coach.discipline.ruleAdherence).toBe(dash.discipline.ruleAdherence);
  }

  // "Rule adherence" is one number on every page (rules/adherence.ts).
  expect(engine.adherence).toBe(dash.discipline.ruleAdherence);
  expect(week.compliance.adherencePct).toBe(dash.discipline.ruleAdherence);

  return { pass, fail, overall: dash.discipline.overall, scored: dash.discipline.scored };
}

beforeAll(() => {
  session.current = null;
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
  await prisma.$disconnect();
  rmSync(storageDir, { recursive: true, force: true });
});

describe("a strategy-only rulebook", () => {
  it("grades only that strategy's trades, the same on every page, before and after an edit", async () => {
    const u = await makeUser("strategy");
    const a = await account(u.id, "Main");
    const rb = await book("strategy", "ORB");
    await rule(rb, "Max 2 contracts", "max_contracts", { maxContracts: 2 });
    await rule(rb, "One ORB trade a day", "max_trades", { maxPerDay: 1 });

    const vwap = await trade(a.id, "09:45", 5, "VWAP Reclaim"); // out of scope: never graded
    await trade(a.id, "10:00", 1, "ORB"); // ORB #1: passes both
    await trade(a.id, "10:30", 3, "ORB"); // ORB #2: too big, and the 2nd ORB trade

    // Two ORB trades x two rules = 4 checks, 2 failing. Grading the VWAP trade
    // (the old Dashboard behaviour) would have added 2 more checks and fails.
    expect(await agreed(u.id)).toMatchObject({ pass: 2, fail: 2, scored: true });

    // Edit: the VWAP trade is re-tagged ORB, so it joins the scope and is now
    // the day's FIRST ORB trade (too big, though).
    await ok(patchTrade(json("PATCH", { strategyTag: "ORB" }), ctx(vwap)));
    expect(await agreed(u.id)).toMatchObject({ pass: 2, fail: 4 });

    // Edit the rule: 5 contracts allowed.
    const engine = await getRuleBooksWithStats(u.id);
    const sizeRule = engine.books[0].rules.find((r) => r.type === "max_contracts")!;
    await ok(patchRule(json("PATCH", { id: sizeRule.id, config: { maxContracts: 5 } })));
    expect(await agreed(u.id)).toMatchObject({ pass: 4, fail: 2 });
  });
});

describe("an account-only rulebook", () => {
  it("grades only that account's trades, the same on every page, before and after an edit", async () => {
    const u = await makeUser("account");
    const a1 = await account(u.id, "Funded");
    const a2 = await account(u.id, "Evaluation");
    const rb = await book("account", a1.id);
    await rule(rb, "Max 2 contracts", "max_contracts", { maxContracts: 2 });

    await trade(a1.id, "10:00", 3, null); // in scope: fails
    await trade(a1.id, "10:30", 1, null); // in scope: passes
    await trade(a2.id, "10:15", 4, null); // other account: never graded

    expect(await agreed(u.id)).toMatchObject({ pass: 1, fail: 1 });

    // Edit the rulebook: it now covers the other account.
    await ok(patchBook(json("PATCH", { id: rb, scopeValue: a2.id })));
    expect(await agreed(u.id)).toMatchObject({ pass: 0, fail: 1 });

    // Delete the account the book covers: its trades go, and every page and
    // the saved grades drop them (this path used to skip the refresh).
    await ok(deleteAccount(json("DELETE", { id: a2.id })));
    expect(await agreed(u.id)).toMatchObject({ pass: 0, fail: 0, scored: false });
  });
});

describe("a screenshot-required rule", () => {
  it("counts a saved screenshot, the same on every page, before and after adding and removing one", async () => {
    const u = await makeUser("shot");
    const a = await account(u.id, "Main");
    const rb = await book("all", null);
    await rule(rb, "Screenshot every trade", "setup_validation", {
      requireStrategyTag: false,
      requireScreenshot: true,
    });

    const t1 = await trade(a.id, "10:00", 1, "ORB");
    const t2 = await trade(a.id, "11:00", 1, "ORB");
    const shot = await addShot(t1);

    // t1 has its screenshot (pass); t2 does not (fail). The old Dashboard
    // ignored screenshots and failed both.
    expect(await agreed(u.id)).toMatchObject({ pass: 1, fail: 1 });

    await addShot(t2);
    expect(await agreed(u.id)).toMatchObject({ pass: 2, fail: 0 });

    const del = await deleteShot(new Request("http://localhost/x", { method: "DELETE" }), ctx(shot));
    expect(del.status).toBe(200);
    expect(await agreed(u.id)).toMatchObject({ pass: 1, fail: 1 });
  });
});
