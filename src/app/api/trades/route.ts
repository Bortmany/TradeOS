import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { withUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SIDES, MAX_TRADE_PRICE, MAX_TRADE_QUANTITY, MAX_TRADE_FEES } from "@/lib/types";
import { pointMultiplier } from "@/lib/ingestion/symbols";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { recomputeCompliance } from "@/lib/rules/recompute-compliance";
import { apiErrorResponse } from "@/lib/api-error";
import {
  isValidTradeTimeOrder,
  TRADE_TIME_ORDER_ERROR,
  isNotFutureTrade,
  TRADE_FUTURE_ERROR,
} from "@/lib/validation";
import { refuseDemo } from "@/lib/demo-guard";
import { isSkippedWallTime, parseTradeTimeInput, resolveTimeZone } from "@/lib/utils";

// Plain-English field names: a failed check answers "Quantity must be more
// than 0." (and which box it was), not a generic "check the fields".
const TRADE_FIELD_LABELS: Record<string, string> = {
  accountId: "Account",
  symbol: "Symbol",
  side: "Side",
  entryPrice: "Entry price",
  exitPrice: "Exit price",
  quantity: "Quantity",
  entryTime: "Entry time",
  exitTime: "Exit time",
  fees: "Fees",
  strategyTag: "Strategy tag",
  notes: "Notes",
  whyEntered: "Why I entered",
  emotions: "Emotion",
  tags: "Tags",
};

/**
 * A trade time from the form. The manual-entry boxes send a wall-clock reading
 * with no zone ("2026-11-19T10:00"); it is read in the trader's zone from
 * Settings — never the browser's or the server's own clock — so 10:00 typed by
 * a New York-set trader is 10:00 ET whatever computer it came from.
 */
function tradeTime(zone: string, label: string) {
  return z
    .string({ required_error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(40)
    .transform((v, ctx) => {
      // The spring-forward hour never appears on the clock: say so, rather
      // than moving it an hour on and then (confusingly) reporting the exit
      // as before the entry.
      if (isSkippedWallTime(v, zone)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} ${v.slice(11, 16)} doesn't exist on that day — the clocks go forward an hour then. Pick a time outside the skipped hour.`,
        });
        return z.NEVER;
      }
      const d = parseTradeTimeInput(v, zone);
      if (!d) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${label} isn't a valid date and time.` });
        return z.NEVER;
      }
      return d;
    });
}

const buildSchema = (zone: string) => z
  .object({
    accountId: z.string().min(1),
    symbol: z.string().min(1).max(40),
    side: z.enum(SIDES),
    // `.finite()` rejects Infinity/NaN before they ever reach the database; the
    // upper bounds reject absurd values that could overflow a later multiplication.
    entryPrice: z.coerce.number().finite().min(-MAX_TRADE_PRICE).max(MAX_TRADE_PRICE),
    exitPrice: z.coerce.number().finite().min(-MAX_TRADE_PRICE).max(MAX_TRADE_PRICE).optional().nullable(),
    quantity: z.coerce.number().finite().positive().max(MAX_TRADE_QUANTITY),
    entryTime: tradeTime(zone, "Entry time"),
    // An empty exit box means the trade is still open.
    exitTime: z.preprocess(
      (v) => (v === "" ? null : v),
      tradeTime(zone, "Exit time").optional().nullable()
    ),
    fees: z.coerce.number().finite().min(-MAX_TRADE_FEES).max(MAX_TRADE_FEES).default(0),
    strategyTag: z.string().max(120).optional().nullable(),
    // Match the length caps the PATCH route already enforces.
    notes: z.string().max(5000).optional().nullable(),
    whyEntered: z.string().max(2000).optional().nullable(),
    emotions: z.string().max(500).optional().nullable(),
    tags: z.string().max(500).optional().nullable(),
    // Optional caller-supplied dedupe token. Retrying the same create with the
    // same key returns the original trade instead of inserting a duplicate — so
    // 5 parallel identical submits produce ONE row, not five.
    idempotencyKey: z.string().min(1).max(200).optional(),
  })
  // A trade can't exit before it entered — reject the impossible instead of
  // silently persisting a negative-duration trade.
  .refine((d) => isValidTradeTimeOrder(d.entryTime, d.exitTime), {
    message: TRADE_TIME_ORDER_ERROR,
    path: ["exitTime"],
  });

export const POST = withUser(async (user, req: Request) => {
  const demoRefused = refuseDemo(user);
  if (demoRefused) return demoRefused;
  const limited = enforceUserRateLimit("trades:create", user.id);
  if (limited) return limited;

  try {
    const d = buildSchema(resolveTimeZone(user.timezone)).parse(await req.json());
    // A trade from the future (e.g. a 2030 typo) would be counted in every stat
    // and score — refuse it with a message that says what to fix.
    if (!isNotFutureTrade(d.entryTime, d.exitTime)) {
      return NextResponse.json({ ok: false, error: TRADE_FUTURE_ERROR }, { status: 400 });
    }
    const account = await prisma.tradingAccount.findFirst({
      where: { id: d.accountId, userId: user.id },
    });
    if (!account) return NextResponse.json({ ok: false, error: "Account not found." }, { status: 404 });

    // Compute pnl if the trade is closed.
    let pnl = 0;
    let isWin: boolean | null = null;
    if (d.exitPrice != null && d.exitTime != null) {
      const mult = pointMultiplier(d.symbol);
      const gross =
        d.side === "long"
          ? (d.exitPrice - d.entryPrice) * d.quantity * mult
          : (d.entryPrice - d.exitPrice) * d.quantity * mult;
      pnl = gross - d.fees;
      isWin = pnl > 0;
    }

    // When an idempotency key is supplied we store it as the trade's externalId
    // (namespaced so it can't collide with a real broker order id). The schema's
    // @@unique([accountId, externalId]) then guarantees at most one row per key.
    const externalId = d.idempotencyKey ? `idmp:${d.idempotencyKey}` : null;

    let tradeId: string;
    try {
      const trade = await prisma.trade.create({
        data: {
          userId: user.id,
          accountId: account.id,
          symbol: d.symbol.toUpperCase(),
          side: d.side,
          entryPrice: d.entryPrice,
          exitPrice: d.exitPrice ?? null,
          quantity: d.quantity,
          entryTime: d.entryTime,
          exitTime: d.exitTime ?? null,
          fees: d.fees,
          pnl,
          strategyTag: d.strategyTag || null,
          notes: d.notes || null,
          whyEntered: d.whyEntered?.trim() || null,
          emotions: d.emotions || null,
          tags: d.tags || null,
          source: "manual",
          externalId,
          isWin,
        },
      });
      tradeId = trade.id;
    } catch (err) {
      // A concurrent create with the same idempotency key hit the unique index —
      // return the trade that won the race so the retry is a no-op success.
      if (
        externalId &&
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const existing = await prisma.trade.findFirst({
          where: { accountId: account.id, externalId },
          select: { id: true },
        });
        if (existing) return NextResponse.json({ ok: true, id: existing.id });
      }
      throw err;
    }

    await recomputeCompliance(user.id);

    return NextResponse.json({ ok: true, id: tradeId });
  } catch (err) {
    return apiErrorResponse(err, { validationMessage: "Please check the trade fields.",
      fieldLabels: TRADE_FIELD_LABELS,
    });
  }
});
