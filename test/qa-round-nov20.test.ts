// Fix round from a browser tester's report (20 Nov 2026). Each block pins one
// fix so it can't quietly come back:
//   1. manual-entry times are read in the trader's Settings zone (not the
//      browser's or server's clock), through daylight-saving changes, and the
//      saved trade grades correctly against "Trade the open";
//   2. "Load sample data" places trades in New York market time on any server clock;
//   3. max drawdown % is measured against the peak BALANCE, and the Dashboard
//      and Analytics share one display rule;
//   4. a relative SQLite address is pinned to prisma/, and the health check
//      reports an empty (un-set-up) database as not ok;
//   5. validation messages name the field and the problem.

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import path from "node:path";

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

import { prisma } from "@/lib/db";
import { POST as createTrade } from "@/app/api/trades/route";
import { PATCH as patchTrade } from "@/app/api/trades/[id]/route";
import { POST as createAccount } from "@/app/api/accounts/route";
import { GET as health } from "@/app/api/health/route";
import { zonedWallTimeToUtc, parseTradeTimeInput, formatTime } from "@/lib/utils";
import { evaluateTrades, etClock } from "@/lib/rules/engine";
import { classifySession } from "@/lib/analytics/buckets";
import { computeMetrics } from "@/lib/analytics/metrics";
import { drawdownTile } from "@/lib/analytics/drawdown-display";
import { resolveDatabaseUrl } from "@/lib/db-url";
import { loadSampleData } from "@/lib/demo";
import { getDashboardData } from "@/lib/data";
import type { TradeRecord } from "@/lib/types";

if ((process.env.DATABASE_URL ?? "").includes("dev.db")) {
  throw new Error("Refusing to run: DATABASE_URL points at the dev database.");
}

const stamp = Date.now();
const created: string[] = [];
const ORIGINAL_TZ = process.env.TZ;

async function makeUser(tag: string, timezone: string) {
  const u = await prisma.user.create({
    data: {
      email: `qa-nov20-${tag}-${stamp}@example.com`,
      passwordHash: "x",
      plan: "pro",
      billingStatus: "active",
      timezone,
    },
  });
  created.push(u.id);
  return u;
}

function signIn(u: { id: string; email: string; timezone: string }) {
  session.current = {
    id: u.id,
    email: u.email,
    displayName: null,
    plan: "pro",
    billingStatus: "active",
    timezone: u.timezone,
    trialEndsAt: null,
  };
}

function post(body: unknown): Request {
  return new Request("http://localhost/api/trades", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
  vi.restoreAllMocks();
});

afterAll(async () => {
  session.current = null;
  if (created.length) await prisma.user.deleteMany({ where: { id: { in: created } } });
});

// ── 1. Wall-clock times in the trader's zone ────────────────────────────────

describe("zonedWallTimeToUtc", () => {
  it("reads 10:00 in New York as 10:00 ET in winter and summer", () => {
    expect(zonedWallTimeToUtc("2026-11-19T10:00", "America/New_York")?.toISOString()).toBe(
      "2026-11-19T15:00:00.000Z"
    );
    expect(zonedWallTimeToUtc("2026-07-01T10:00", "America/New_York")?.toISOString()).toBe(
      "2026-07-01T14:00:00.000Z"
    );
  });

  it("reads Muscat and London readings in their own zones", () => {
    expect(zonedWallTimeToUtc("2026-11-19T19:00", "Asia/Muscat")?.toISOString()).toBe(
      "2026-11-19T15:00:00.000Z"
    );
    expect(zonedWallTimeToUtc("2026-07-01T15:00", "Europe/London")?.toISOString()).toBe(
      "2026-07-01T14:00:00.000Z"
    );
  });

  it("is the same whatever the computer's own zone is", () => {
    process.env.TZ = "Asia/Muscat";
    const a = zonedWallTimeToUtc("2026-11-19T10:00", "America/New_York")?.toISOString();
    process.env.TZ = "UTC";
    const b = zonedWallTimeToUtc("2026-11-19T10:00", "America/New_York")?.toISOString();
    expect(a).toBe("2026-11-19T15:00:00.000Z");
    expect(b).toBe(a);
  });

  it("handles the daylight-saving days: the missing hour moves forward, the doubled hour takes the first", () => {
    // 8 Mar 2026: New York clocks jump 02:00 → 03:00. 02:30 doesn't exist → 03:30 EDT.
    expect(zonedWallTimeToUtc("2026-03-08T02:30", "America/New_York")?.toISOString()).toBe(
      "2026-03-08T07:30:00.000Z"
    );
    // 1 Nov 2026: 01:30 happens twice (EDT then EST) → the first, 05:30Z.
    expect(zonedWallTimeToUtc("2026-11-01T01:30", "America/New_York")?.toISOString()).toBe(
      "2026-11-01T05:30:00.000Z"
    );
    // Berlin falls back 25 Oct 2026: 02:30 happens twice → the first (CEST), 00:30Z.
    expect(zonedWallTimeToUtc("2026-10-25T02:30", "Europe/Berlin")?.toISOString()).toBe(
      "2026-10-25T00:30:00.000Z"
    );
    // The morning after the US change: 10:00 is plain EDT.
    expect(zonedWallTimeToUtc("2026-03-09T10:00", "America/New_York")?.toISOString()).toBe(
      "2026-03-09T14:00:00.000Z"
    );
  });

  it("rejects impossible readings and keeps zoned timestamps as given", () => {
    expect(zonedWallTimeToUtc("2026-02-30T10:00", "America/New_York")).toBeNull();
    expect(zonedWallTimeToUtc("2026-11-19T25:00", "America/New_York")).toBeNull();
    expect(parseTradeTimeInput("yesterday", "America/New_York")).toBeNull();
    expect(parseTradeTimeInput("2026-11-19T15:00:00.000Z", "Asia/Muscat")?.toISOString()).toBe(
      "2026-11-19T15:00:00.000Z"
    );
  });
});

describe("manual trade entry reads times in the Settings zone", () => {
  let nyUser: Awaited<ReturnType<typeof makeUser>>;
  let muscatUser: Awaited<ReturnType<typeof makeUser>>;
  let nyAccount: string;
  let muscatAccount: string;

  beforeAll(async () => {
    nyUser = await makeUser("ny", "America/New_York");
    muscatUser = await makeUser("muscat", "Asia/Muscat");
    nyAccount = (await prisma.tradingAccount.create({ data: { userId: nyUser.id, name: "NY" } })).id;
    muscatAccount = (await prisma.tradingAccount.create({ data: { userId: muscatUser.id, name: "M" } })).id;
  });

  const base = { symbol: "ES", side: "long", quantity: "1", entryPrice: "5000", exitPrice: "5002" };

  it("10:00–10:30 typed by a New York-set trader on a Muscat computer is 10:00 ET and passes 'Trade the open'", async () => {
    process.env.TZ = "Asia/Muscat";
    signIn(nyUser);
    const res = await createTrade(
      post({ ...base, accountId: nyAccount, entryTime: "2026-11-19T10:00", exitTime: "2026-11-19T10:30" })
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    const t = await prisma.trade.findUniqueOrThrow({ where: { id: json.id } });
    expect(t.entryTime.toISOString()).toBe("2026-11-19T15:00:00.000Z");
    expect(t.exitTime?.toISOString()).toBe("2026-11-19T15:30:00.000Z");
    expect(formatTime(t.entryTime, "America/New_York")).toBe("10:00\u00a0AM\u00a0ET");
    expect(etClock(t.entryTime).label).toBe("10:00");

    const record = {
      id: t.id,
      entryTime: t.entryTime,
      exitTime: t.exitTime,
      quantity: t.quantity,
      pnl: t.pnl,
      symbol: t.symbol,
      side: "long",
    } as unknown as TradeRecord;
    const evals = evaluateTrades([record], [
      {
        id: "r1",
        name: "Trade the open",
        type: "time_window",
        severity: "high",
        weight: 1,
        config: { start: "09:30", end: "11:30" },
      },
    ]);
    expect(evals[t.id][0].status).toBe("pass");
  });

  it("a Muscat-set trader typing 19:00 means 19:00 Muscat = 10:00 ET", async () => {
    process.env.TZ = "UTC";
    signIn(muscatUser);
    const res = await createTrade(
      post({ ...base, accountId: muscatAccount, entryTime: "2026-11-19T19:00", exitTime: "" })
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    const t = await prisma.trade.findUniqueOrThrow({ where: { id: json.id } });
    expect(t.entryTime.toISOString()).toBe("2026-11-19T15:00:00.000Z");
    expect(t.exitTime).toBeNull();
  });

  it("names the field and the problem: negative quantity, exit before entry, notes too long, bad time", async () => {
    signIn(nyUser);
    const good = { ...base, accountId: nyAccount, entryTime: "2026-11-19T10:00", exitTime: "2026-11-19T10:30" };

    let res = await createTrade(post({ ...good, quantity: "-2" }));
    let json = await res.json();
    expect(res.status).toBe(400);
    expect(json).toMatchObject({ ok: false, field: "quantity", error: "Quantity must be more than 0." });

    res = await createTrade(post({ ...good, exitTime: "2026-11-19T09:00" }));
    json = await res.json();
    expect(json).toMatchObject({ field: "exitTime", error: "Exit time can't be before entry time." });

    res = await createTrade(post({ ...good, notes: "x".repeat(5001) }));
    json = await res.json();
    expect(json).toMatchObject({ field: "notes", error: "Notes can be at most 5,000 characters." });

    res = await createTrade(post({ ...good, entryTime: "not a time" }));
    json = await res.json();
    expect(json).toMatchObject({ field: "entryTime", error: "Entry time isn't a valid date and time." });
  });

  it("journal save over the notes limit says so, beside the Notes box", async () => {
    signIn(nyUser);
    const t = await prisma.trade.create({
      data: {
        userId: nyUser.id,
        accountId: nyAccount,
        symbol: "ES",
        side: "long",
        entryPrice: 1,
        quantity: 1,
        entryTime: new Date("2026-11-18T15:00:00Z"),
      },
    });
    const res = await patchTrade(
      new Request(`http://localhost/api/trades/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: "x".repeat(5001) }),
      }),
      { params: Promise.resolve({ id: t.id }) }
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      field: "notes",
      error: "Notes can be at most 5,000 characters.",
    });
  });

  it("a negative starting balance says so, beside the Starting balance box", async () => {
    signIn(nyUser);
    const res = await createAccount(
      new Request("http://localhost/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Bad", startingBalance: -100 }),
      })
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      field: "startingBalance",
      error: "Starting balance can't be negative.",
    });
  });
});

// ── 2. Sample data lands in New York market time ────────────────────────────

describe("Load sample data", () => {
  it.each(["Asia/Muscat", "UTC", "America/Los_Angeles"])(
    "places every entry 09:35–10:59 ET, in the morning session, when the server clock is %s",
    async (tz) => {
      process.env.TZ = tz;
      const u = await makeUser(`sample-${tz.replace("/", "-")}`, "America/New_York");
      const r = await loadSampleData(u.id);
      expect(r.created).toBeGreaterThan(0);
      const trades = await prisma.trade.findMany({ where: { userId: u.id } });
      for (const t of trades) {
        const { minutes } = etClock(t.entryTime);
        expect(minutes).toBeGreaterThanOrEqual(9 * 60 + 35);
        expect(minutes).toBeLessThanOrEqual(10 * 60 + 59);
        expect(classifySession(t.entryTime)).toBe("rth_am");
      }
    }
  );
});

// ── 3. Drawdown % against the peak balance ──────────────────────────────────

function closed(id: string, pnl: number, minute: number): TradeRecord {
  const at = new Date(Date.UTC(2026, 10, 2, 15, minute));
  return { id, pnl, fees: 0, entryTime: at, exitTime: at } as unknown as TradeRecord;
}

describe("max drawdown percentage", () => {
  // Up $153, then down $869 — on a $50,000 account.
  const trades = [closed("a", 153, 1), closed("b", -869, 2)];

  it("is the fall as a share of the peak balance (~1.7%), not of the $153 profit (568%)", () => {
    const m = computeMetrics(trades, 50_000);
    expect(m.maxDrawdown).toBeCloseTo(869, 6);
    expect(m.maxDrawdownPct).toBeCloseTo(869 / 50_153, 6);
    expect(drawdownTile(m.maxDrawdown, m.maxDrawdownPct, "balance")).toEqual({
      value: "1.7%",
      hint: "of peak balance · -$869.00",
    });
  });

  it("without a starting balance the old 568% never prints: the tile shows dollars", () => {
    const m = computeMetrics(trades);
    expect(m.maxDrawdownPct).toBeGreaterThan(1);
    expect(drawdownTile(m.maxDrawdown, m.maxDrawdownPct).value).toBe("-$869.00");
  });

  it("a loss on the very first trade counts as a fall from the starting balance", () => {
    const m = computeMetrics([closed("x", -500, 1)], 10_000);
    expect(m.maxDrawdown).toBeCloseTo(500, 6);
    expect(m.maxDrawdownPct).toBeCloseTo(0.05, 6);
  });

  it("All accounts uses only the signed-in trader's own starting balances", async () => {
    const a = await makeUser("dd-a", "America/New_York");
    const b = await makeUser("dd-b", "America/New_York");
    const acct = await prisma.tradingAccount.create({
      data: { userId: a.id, name: "A", startingBalance: 50_000 },
    });
    // Another trader's huge balance must not shrink A's percentage.
    await prisma.tradingAccount.create({ data: { userId: b.id, name: "B", startingBalance: 9_000_000 } });
    for (const [i, pnl] of [153, -869].entries()) {
      const at = new Date(Date.UTC(2026, 10, 2, 15, i));
      await prisma.trade.create({
        data: {
          userId: a.id,
          accountId: acct.id,
          symbol: "ES",
          side: "long",
          entryPrice: 1,
          quantity: 1,
          entryTime: at,
          exitTime: at,
          pnl,
        },
      });
    }
    const all = await getDashboardData(a.id);
    const one = await getDashboardData(a.id, acct.id);
    expect(all.drawdownBase).toBe("balance");
    expect(all.metrics.maxDrawdownPct).toBeCloseTo(869 / 50_153, 6);
    expect(one.metrics.maxDrawdownPct).toBeCloseTo(all.metrics.maxDrawdownPct, 9);
  });
});

// ── 4. Local database path and an honest health check ───────────────────────

describe("database address", () => {
  const root = "/srv/tradeos";
  it("pins a relative SQLite file to the prisma/ folder", () => {
    expect(resolveDatabaseUrl("file:./dev.db", root)).toBe(`file:${path.resolve(root, "prisma", "dev.db")}`);
    expect(resolveDatabaseUrl("file:dev.db?connection_limit=1", root)).toBe(
      `file:${path.resolve(root, "prisma", "dev.db")}?connection_limit=1`
    );
  });
  it("leaves Postgres, absolute files and an unset address alone", () => {
    const pg = "postgresql://u:p@db.example.com:5432/postgres?pgbouncer=true";
    expect(resolveDatabaseUrl(pg, root)).toBe(pg);
    expect(resolveDatabaseUrl("file:/var/data/app.db", root)).toBe("file:/var/data/app.db");
    expect(resolveDatabaseUrl(undefined, root)).toBeUndefined();
  });
});

describe("health check", () => {
  it("is ok when the tables exist", async () => {
    const res = await health();
    const json = await res.json();
    expect(json.checks.database).toBe("ok");
  });

  it("reports an empty database (no tables) as not ok", async () => {
    vi.spyOn(prisma.user, "findFirst").mockRejectedValueOnce(
      new Error("The table `main.User` does not exist in the current database.")
    );
    const res = await health();
    const json = await res.json();
    expect(res.status).toBe(503);
    expect(json.ok).toBe(false);
    expect(json.checks.database).toBe("not-set-up");
  });
});
