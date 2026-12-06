// TradeOS — single trade mutations. Owner-checked PATCH (journal fields) and
// DELETE. Both best-effort recompute compliance afterward so denormalized
// scores/snapshots stay in sync.

import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { withUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { recomputeCompliance } from "@/lib/rules/recompute-compliance";
import { apiErrorResponse } from "@/lib/api-error";
import { purgeStoredFiles } from "@/lib/attachments";
import { refuseDemo } from "@/lib/demo-guard";

const patchSchema = z.object({
  notes: z.string().max(5000).optional().nullable(),
  whyEntered: z.string().max(2000).optional().nullable(),
  emotions: z.string().max(500).optional().nullable(),
  strategyTag: z.string().max(120).optional().nullable(),
  tags: z.string().max(500).optional().nullable(),
});

// Plain-English field names so a failed save says which box and why
// ("Notes can be at most 5,000 characters.").
const JOURNAL_FIELD_LABELS: Record<string, string> = {
  notes: "Notes",
  whyEntered: "Why I entered",
  emotions: "Emotions",
  strategyTag: "Strategy tag",
  tags: "Tags",
};

export const PATCH = withUser(async (
  user,
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const demoRefused = refuseDemo(user);
  if (demoRefused) return demoRefused;
  const limited = enforceUserRateLimit("trades:update", user.id);
  if (limited) return limited;

  try {
    const { id } = await params;
    const owned = await prisma.trade.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ ok: false, error: "Trade not found." }, { status: 404 });
    }

    const d = patchSchema.parse(await req.json());
    const data: Record<string, string | null> = {};
    if ("notes" in d) data.notes = d.notes ? d.notes : null;
    if ("whyEntered" in d) data.whyEntered = d.whyEntered?.trim() ? d.whyEntered.trim() : null;
    if ("emotions" in d) data.emotions = d.emotions ? d.emotions : null;
    if ("strategyTag" in d) data.strategyTag = d.strategyTag ? d.strategyTag : null;
    if ("tags" in d) data.tags = d.tags ? d.tags : null;

    await prisma.trade.update({ where: { id }, data });
    await recomputeCompliance(user.id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err, { validationMessage: "Please check the journal fields.",
      fieldLabels: JOURNAL_FIELD_LABELS,
    });
  }
});

export const DELETE = withUser(async (
  user,
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) => {
  const demoRefused = refuseDemo(user);
  if (demoRefused) return demoRefused;
  const limited = enforceUserRateLimit("trades:delete", user.id);
  if (limited) return limited;

  try {
    const { id } = await params;
    const owned = await prisma.trade.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ ok: false, error: "Trade not found." }, { status: 404 });
    }

    // Remove the trade's stored screenshots first; the rows go with the trade.
    await purgeStoredFiles({ tradeId: id });
    try {
      await prisma.trade.delete({ where: { id } });
    } catch (err) {
      // Two deletes raced and the row is already gone. The end state the caller
      // wanted (trade removed) is true, so treat it as a clean success rather
      // than leaking the raw Prisma "record not found" error.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
        return NextResponse.json({ ok: true });
      }
      throw err;
    }
    await recomputeCompliance(user.id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
});
