// The backtest routes never pass an internal error's own text to the browser.
// When the simulation engine (or anything unexpected) throws, the trader gets a
// short plain-English message, the failed run stores that same message, and
// the raw detail goes to the server log only.

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";

const SECRET_DETAIL = "INTERNAL-DETAIL /srv/app/node_modules/engine.js:42 candle[17] undefined";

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
}));
vi.mock("@/lib/backtest", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/backtest")>();
  return {
    ...real,
    runSimulation: () => {
      throw new Error(SECRET_DETAIL);
    },
  };
});

import { POST as createRun } from "@/app/api/backtests/route";
import { PATCH as updateRun } from "@/app/api/backtests/[id]/route";
import { prisma } from "@/lib/db";

if ((process.env.DATABASE_URL ?? "").includes("dev.db")) {
  throw new Error("Refusing to run: DATABASE_URL points at the dev database.");
}

const stamp = Date.now();
let userId = "";
let datasetId = "";

const json = (method: string, body: unknown) =>
  new Request("http://localhost/api/backtests", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  const u = await prisma.user.create({
    data: { email: `bt-err-${stamp}@example.com`, passwordHash: "x", plan: "pro", billingStatus: "active" },
  });
  userId = u.id;
  const ds = await prisma.marketDataset.create({
    data: {
      userId,
      name: "ES 5m",
      symbol: "ES",
      candleCount: 1,
      candles: JSON.stringify([{ t: 1751808600, o: 1, h: 2, l: 0.5, c: 1.5 }]),
    },
  });
  datasetId = ds.id;
  session.current = { id: userId, email: u.email, displayName: null, plan: "pro", billingStatus: "active", timezone: "UTC", trialEndsAt: null };
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: userId } });
  await prisma.$disconnect();
});

describe("backtest error text", () => {
  it("an engine failure answers a plain message and stores no internal detail", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await createRun(
        json("POST", { kind: "simulation", name: "ORB", datasetId, strategy: "opening_range_breakout" })
      );
      expect(res.status).toBe(400);
      const text = await res.text();
      expect(text).not.toContain("INTERNAL-DETAIL");
      expect(JSON.parse(text).error).toMatch(/couldn't run on that data/);

      const run = await prisma.backtestRun.findFirst({ where: { userId, status: "failed" } });
      expect(run?.results).not.toContain("INTERNAL-DETAIL");
      // The detail is kept for the operator, server-side.
      expect(logged.mock.calls.flat().map(String).join(" ")).toContain("INTERNAL-DETAIL");
    } finally {
      logged.mockRestore();
    }
  });

  it("a broken request body gets the repo's plain JSON message, not the parser's text", async () => {
    const bad = new Request("http://localhost/api/backtests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ not json",
    });
    const res = await createRun(bad);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("The request body was not valid JSON.");

    const patch = await updateRun(
      new Request("http://localhost/x", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{ nope" }),
      { params: Promise.resolve({ id: "missing" }) }
    );
    expect([400, 404]).toContain(patch.status);
    expect(JSON.stringify(await patch.json())).not.toMatch(/Unexpected|JSON at position|token/i);
  });
});
