// TradeOS — single backtest-run mutations: rename / edit notes, and delete.
// Ownership-checked. Deleting has no plan gate, so a downgraded user can always
// remove their own recorded runs. Editing is a Pro action: once backtesting
// access ends (trial over / plan lapsed) saved tests are read-only — viewable
// and deletable, not editable (see the downgrade rule in docs/CONTRACTS.md).

import { NextResponse } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/auth";
import { hasFeature } from "@/lib/billing/plans";
import { prisma } from "@/lib/db";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { refuseDemo } from "@/lib/demo-guard";
import { apiErrorResponse } from "@/lib/api-error";

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  notes: z.string().max(5000).optional().nullable(),
});

export const PATCH = withUser(async (
  user,
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const demoRefused = refuseDemo(user);
  if (demoRefused) return demoRefused;
  const limited = enforceUserRateLimit("backtests:update", user.id);
  if (limited) return limited;

  try {
    const { id } = await params;
    const owned = await prisma.backtestRun.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ ok: false, error: "Backtest not found." }, { status: 404 });
    }
    if (!hasFeature(user, "backtesting")) {
      return NextResponse.json(
        {
          ok: false,
          error: "Saved tests are read-only on your plan. Upgrade to Pro to edit them and run new tests.",
        },
        { status: 403 }
      );
    }

    const d = patchSchema.parse(await req.json());
    const data: Record<string, string | null> = {};
    if (d.name !== undefined) data.name = d.name;
    if ("notes" in d) data.notes = d.notes ? d.notes : null;

    await prisma.backtestRun.update({ where: { id }, data });
    return NextResponse.json({ ok: true });
  } catch (err) {
    // Plain message out, raw detail logged on the server (never echoed).
    return apiErrorResponse(err, { validationMessage: "Please check the backtest fields." });
  }
});

export const DELETE = withUser(async (
  user,
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const demoRefused = refuseDemo(user);
  if (demoRefused) return demoRefused;
  const limited = enforceUserRateLimit("backtests:delete", user.id);
  if (limited) return limited;

  try {
    const { id } = await params;
    const owned = await prisma.backtestRun.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ ok: false, error: "Backtest not found." }, { status: 404 });
    }

    await prisma.backtestRun.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
});
