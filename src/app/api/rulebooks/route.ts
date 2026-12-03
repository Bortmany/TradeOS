import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { effectivePlan, getFeatures, withinLimit } from "@/lib/billing/plans";
import { apiErrorResponse } from "@/lib/api-error";
import { refuseDemo } from "@/lib/demo-guard";
import { recomputeCompliance } from "@/lib/rules/recompute-compliance";

const SCOPES = ["all", "strategy", "account"] as const;

const createSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional().nullable(),
  scope: z.enum(SCOPES).optional(),
  scopeValue: z.string().max(200).optional().nullable(),
});

const patchSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
  scope: z.enum(SCOPES).optional(),
  scopeValue: z.string().max(200).optional().nullable(),
});

const deleteSchema = z.object({ id: z.string().min(1) });

async function auth() {
  try {
    return await requireUser();
  } catch {
    return null;
  }
}

// Shared best-effort refresh of the saved grades (logs a failure).
const recompute = recomputeCompliance;

// An account-scoped rulebook must point at one of the signed-in trader's own
// accounts. Another user's account id answers exactly like a missing one.
async function accountScopeRefused(
  userId: string,
  scope: string,
  scopeValue: string | null
): Promise<NextResponse | null> {
  if (scope !== "account" || !scopeValue) return null;
  const account = await prisma.tradingAccount.findFirst({
    where: { id: scopeValue, userId },
    select: { id: true },
  });
  if (account) return null;
  return NextResponse.json(
    { ok: false, error: "Account not found.", field: "scopeValue" },
    { status: 404 }
  );
}

// Only an account or strategy scope carries a value; "All trades" stores none.
function storedScopeValue(scope: string, value: string | null): string | null {
  return scope === "all" ? null : value;
}

export async function POST(req: Request) {
  const user = await auth();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const demoRefused = refuseDemo(user);
  if (demoRefused) return demoRefused;
  const limited = enforceUserRateLimit("rulebooks:write", user.id);
  if (limited) return limited;
  try {
    const d = createSchema.parse(await req.json());
    const scope = d.scope ?? "all";
    const scopeValue = storedScopeValue(scope, d.scopeValue || null);
    const refused = await accountScopeRefused(user.id, scope, scopeValue);
    if (refused) return refused;

    // Server-side cap: every plan has the rule engine, but the free tier only
    // gets one rulebook. Counting then creating can in theory race with a second
    // request from the same person, exactly like the existing account limit —
    // the worst case is one extra row, so no transaction is taken for it.
    const bookCount = await prisma.ruleBook.count({ where: { userId: user.id } });
    if (!withinLimit(user, "maxRuleBooks", bookCount)) {
      const limit = getFeatures(effectivePlan(user)).maxRuleBooks;
      return NextResponse.json(
        {
          ok: false,
          error: `Your plan includes ${limit} rulebook${limit === 1 ? "" : "s"}. Upgrade to Pro for unlimited rulebooks.`,
        },
        { status: 403 }
      );
    }

    const book = await prisma.ruleBook.create({
      data: {
        userId: user.id,
        name: d.name,
        description: d.description || null,
        scope,
        scopeValue,
      },
    });
    await recompute(user.id);
    return NextResponse.json({ ok: true, id: book.id });
  } catch (err) {
    return apiErrorResponse(err, { validationMessage: "Please check the rulebook fields." });
  }
}

export async function PATCH(req: Request) {
  const user = await auth();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const demoRefused = refuseDemo(user);
  if (demoRefused) return demoRefused;
  const limited = enforceUserRateLimit("rulebooks:write", user.id);
  if (limited) return limited;
  try {
    const d = patchSchema.parse(await req.json());
    const existing = await prisma.ruleBook.findFirst({ where: { id: d.id, userId: user.id } });
    if (!existing) return NextResponse.json({ ok: false, error: "Rulebook not found." }, { status: 404 });
    // The scope the rulebook ends up with, and the value stored with it: an
    // "All trades" book never keeps an account id or tag, and switching scope
    // without sending a new value drops the old one.
    const scopeTouched = d.scope !== undefined || d.scopeValue !== undefined;
    const scope = d.scope ?? existing.scope;
    const scopeValue = storedScopeValue(
      scope,
      d.scopeValue !== undefined
        ? d.scopeValue || null
        : d.scope !== undefined && d.scope !== existing.scope
          ? null
          : existing.scopeValue
    );
    if (scopeTouched) {
      const refused = await accountScopeRefused(user.id, scope, scopeValue);
      if (refused) return refused;
    }

    await prisma.ruleBook.update({
      where: { id: d.id },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.description !== undefined ? { description: d.description || null } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        ...(scopeTouched ? { scope, scopeValue } : {}),
      },
    });
    await recompute(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err, { validationMessage: "Please check the rulebook fields." });
  }
}

export async function DELETE(req: Request) {
  const user = await auth();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const demoRefused = refuseDemo(user);
  if (demoRefused) return demoRefused;
  const limited = enforceUserRateLimit("rulebooks:write", user.id);
  if (limited) return limited;
  try {
    const d = deleteSchema.parse(await req.json());
    const existing = await prisma.ruleBook.findFirst({ where: { id: d.id, userId: user.id } });
    if (!existing) return NextResponse.json({ ok: false, error: "Rulebook not found." }, { status: 404 });

    await prisma.ruleBook.delete({ where: { id: d.id } });
    await recompute(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err, { validationMessage: "Please check the rulebook fields." });
  }
}
