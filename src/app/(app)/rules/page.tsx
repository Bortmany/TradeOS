import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, ScrollText, Layers, AlertTriangle } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { PLAN_DEFINITIONS, effectivePlan, getFeatures, withinLimit } from "@/lib/billing/plans";
import {
  getRuleBooksWithStats,
  RULE_TYPE_LABELS,
  type RuleWithStats,
} from "@/lib/rules-data";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ScoreMeter } from "@/components/charts/score-ring";
import {
  NewRuleBookButton,
  RuleBookCardShell,
  RuleBookControls,
  RuleBookNotices,
  AddRuleButton,
  RuleRowActions,
} from "@/components/rules/rule-manager";
import { cn, wrapClass } from "@/lib/utils";
import { ADHERENCE_HOW, adherenceCountsLabel, tradeGradeWeightLabel } from "@/lib/rules/explain";

// Score-band text color — same >=80 / 60-79 / <60 bands as the dashboard's
// ScoreRing/ScoreMeter, using the shared --score-* tokens.
function scoreText(score: number): string {
  if (score >= 80) return "text-score-high";
  if (score >= 60) return "text-score-mid";
  return "text-score-low";
}

export const dynamic = "force-dynamic";

export default async function RulesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { books, adherence, ruleCount, passCount, failCount, accounts, strategies } =
    await getRuleBooksWithStats(user.id);
  // What the rulebook Scope pick-lists offer: own accounts by name, used strategies.
  const scopeOptions = { accounts, strategies };
  // No rule has judged a trade yet: say so rather than printing a perfect-looking 100%.
  const scored = passCount + failCount > 0;
  const activeBooks = books.filter((b) => b.isActive).length;

  // Every plan has the rule engine; the free one is capped. Infinity means the
  // cap is off, and nothing about limits is shown at all.
  const plan = effectivePlan(user);
  const planName = PLAN_DEFINITIONS[plan].name;
  const features = getFeatures(plan);
  const ruleLimit = features.maxRules;
  const bookLimit = features.maxRuleBooks;
  const capped = Number.isFinite(ruleLimit);
  const atRuleLimit = !withinLimit(user, "maxRules", ruleCount);
  const atBookLimit = !withinLimit(user, "maxRuleBooks", books.length);
  // Someone whose trial or subscription lapsed can legitimately own MORE rules
  // than the free plan includes. Their rules keep working; we just never say
  // something nonsensical like "9 of 3 used".
  const overRuleLimit = capped && ruleCount > ruleLimit;
  const overBookLimit = Number.isFinite(bookLimit) && books.length > bookLimit;

  const bookLimitLabel = atBookLimit
    ? `Your plan includes ${bookLimit} rulebook${bookLimit === 1 ? "" : "s"}. Upgrade to Pro for unlimited.`
    : undefined;
  const ruleLimitLabel = `All ${ruleLimit} free rules used.`;

  return (
    <div className="container max-w-7xl space-y-6 py-6">
      <PageHeader
        title="Rule Engine"
        description="No-code rulebooks evaluated deterministically against every trade."
      >
        <NewRuleBookButton
          disabled={atBookLimit}
          limitLabel={bookLimitLabel}
          options={scopeOptions}
        />
      </PageHeader>

      {/* Quiet usage line — only for a plan that actually has a cap. */}
      {capped &&
        (overRuleLimit ? (
          <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-muted px-4 py-2.5 text-sm text-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Your free plan includes {ruleLimit} rules — you have {ruleCount}. Your existing rules
              keep working; <UpgradeLink /> to add more.
            </span>
          </div>
        ) : atRuleLimit ? (
          <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-muted px-4 py-2.5 text-sm text-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              You've used all {ruleLimit} free rules. <UpgradeLink /> for unlimited rules and
              rulebooks.
            </span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            You're using {ruleCount} of {ruleLimit} free rules — Pro is unlimited. <UpgradeLink />
          </p>
        ))}

      {/* "New Rulebook" is greyed out at the cap: say why, next to the way out. */}
      {atBookLimit &&
        (overBookLimit ? (
          <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-muted px-4 py-2.5 text-sm text-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Your {planName} plan includes {bookLimit} rulebook{bookLimit === 1 ? "" : "s"} — you
              have {books.length}. They all keep working; <UpgradeLink /> to add more.
            </span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Your {planName} plan includes {bookLimit} rulebook{bookLimit === 1 ? "" : "s"}, so New
            Rulebook is off. <UpgradeLink /> for unlimited rulebooks.
          </p>
        ))}

      {/* Notices about rulebooks deleted in another tab sit above the list and
          outside it, so the refresh that repaints the list keeps them. */}
      <RuleBookNotices>
      {books.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<ShieldCheck className="h-8 w-8" />}
            title="Codify your trading plan"
            description="Rulebooks turn your plan into deterministic rules that grade every trade — no black box."
            steps={[
              { label: "Create a rulebook (per strategy, account, or all trades)" },
              { label: "Add rules — time windows, risk limits, behavioral guardrails" },
              { label: "Every trade gets graded automatically into your discipline score" },
            ]}
            action={<NewRuleBookButton options={scopeOptions} />}
          />
        </div>
      ) : (
        <>
          {/* Summary strip */}
          {/* Cards sit three-up only where each has room for its figure; on a
              narrow column they wrap onto more rows instead of cutting it off. */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
            <SummaryStat
              label="Rule adherence"
              value={scored ? `${adherence}%` : "Not scored yet"}
              valueClass={scored ? scoreText(adherence) : "text-base text-muted-foreground"}
              hint="Weighted by severity"
              icon={ShieldCheck}
            />
            <SummaryStat
              label="Rulebooks"
              value={`${activeBooks}/${books.length} active`}
              icon={Layers}
            />
            {/* Over the cap (e.g. after a trial) "5 of 3" reads like an error —
                give the plain count, then what the plan allows in words. */}
            <SummaryStat
              label="Rules"
              value={
                overRuleLimit
                  ? `${ruleCount}`
                  : capped
                    ? `${ruleCount} of ${ruleLimit}`
                    : `${ruleCount}`
              }
              hint={
                overRuleLimit
                  ? `${planName} allows ${ruleLimit} — existing rules keep working`
                  : undefined
              }
              icon={ScrollText}
            />
          </div>

          <p className="text-2xs text-muted-foreground">{ADHERENCE_HOW}</p>

          <div className="space-y-4">
            {books.map((book) => (
              <RuleBookCardShell key={book.id} name={book.name}>
                <Card className={cn(!book.isActive && "opacity-70")}>
                  {/* Phone widths: the name gets the card's full width on its own
                      line and the switch / edit / delete sit on the line below
                      (like rule rows). From sm up they share one row again. */}
                  <CardHeader className="gap-2 space-y-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div className="min-w-0 flex-1">
                      {/* The book's name wraps (like rule names) instead of
                          being cut to a few letters ("SWEEP A Mor…"). */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <CardTitle className="min-w-0 break-words">{book.name}</CardTitle>
                        <Badge variant={book.isActive ? "profit" : "secondary"} className="shrink-0">
                          {book.isActive ? "Active" : "Paused"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-2xs uppercase tracking-wide text-muted-foreground">
                        {book.scopeLabel}
                        {book.description ? ` · ${book.description}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0">
                      <RuleBookControls
                        book={{
                          id: book.id,
                          name: book.name,
                          description: book.description,
                          scope: book.scope,
                          scopeValue: book.scopeValue,
                        }}
                        isActive={book.isActive}
                        options={scopeOptions}
                      />
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* Book adherence */}
                    <div className="rounded-lg border border-border bg-surface-raised p-3">
                      <ScoreMeter
                        label="Rule adherence"
                        score={book.adherence}
                        unscored={book.passCount + book.failCount === 0}
                        detail={`${book.passCount} pass · ${book.failCount} fail`}
                      />
                    </div>

                    {/* Rules */}
                    {book.rules.length === 0 ? (
                      <p className="py-4 text-center text-sm text-muted-foreground">
                        No rules in this book yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {book.rules.map((rule) => (
                          <RuleRow key={rule.id} bookId={book.id} rule={rule} />
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-end pt-1">
                      <AddRuleButton
                        bookId={book.id}
                        disabled={atRuleLimit}
                        limitLabel={atRuleLimit ? ruleLimitLabel : undefined}
                      />
                    </div>
                  </CardContent>
                </Card>
              </RuleBookCardShell>
            ))}
          </div>
        </>
      )}
      </RuleBookNotices>
    </div>
  );
}

function UpgradeLink() {
  return (
    <Link href="/settings/billing" className="font-medium underline underline-offset-2">
      Upgrade to Pro
    </Link>
  );
}

function RuleRow({ bookId, rule }: { bookId: string; rule: RuleWithStats }) {
  // Phone widths: the rule's words get their own full-width first line (the
  // name wraps instead of being cut to a few letters), then one line with the
  // type + severity badges and edit/delete (edit/delete drop to the next line,
  // right-aligned, when a long type badge leaves no room), then the pass/fail bar across the
  // bottom. From `sm` up the badge group dissolves (`sm:contents`) and the
  // sm:order-* classes put everything back in the original single row.
  const actionsRule = {
    id: rule.id,
    name: rule.name,
    type: rule.type,
    severity: rule.severity,
    weight: rule.weight,
    config: rule.config,
  };
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-surface-raised px-3 py-2.5",
        !rule.isActive && "opacity-60"
      )}
    >
      <div className="order-1 min-w-0 flex-1 basis-full sm:order-2 sm:min-w-[12rem] sm:basis-0">
        <div className="flex items-center gap-2">
          <p className={`min-w-0 text-sm font-medium ${wrapClass(rule.name)}`}>{rule.name}</p>
          {!rule.isActive && <Badge variant="secondary" className="shrink-0">Off</Badge>}
        </div>
        <p className={`text-2xs text-muted-foreground ${wrapClass(rule.summary)}`}>{rule.summary}</p>
        {/* What actually feeds each number — checkable by hand. */}
        <p className="text-2xs text-muted-foreground">
          {adherenceCountsLabel(rule.severity)} · {tradeGradeWeightLabel(rule.weight)}
        </p>
      </div>

      <div className="order-2 flex w-full min-w-0 flex-wrap items-center gap-2 sm:contents">
        <Badge variant="outline" className="shrink-0 sm:order-1">
          {RULE_TYPE_LABELS[rule.type]}
        </Badge>
        <div className="shrink-0 sm:order-3">
          <SeverityBadge severity={rule.severity} />
        </div>
        <div className="ml-auto shrink-0 sm:order-5 sm:ml-0">
          <RuleRowActions bookId={bookId} rule={actionsRule} />
        </div>
      </div>

      {/* pass/fail + mini bar — full width along the bottom on phones */}
      <div className="order-3 shrink-0 basis-full sm:order-4 sm:w-28 sm:basis-auto">
        <div className="flex items-baseline justify-between text-2xs">
          <span className="text-profit tabular">{rule.passCount}P</span>
          <span className="text-loss tabular">{rule.failCount}F</span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          {rule.passCount + rule.failCount > 0 && <div
            className={cn(
              "h-full rounded-full",
              rule.adherence >= 80
                ? "bg-score-high"
                : rule.adherence >= 60
                  ? "bg-score-mid"
                  : "bg-score-low"
            )}
            style={{ width: `${rule.adherence}%` }}
          />}
        </div>
      </div>
    </div>
  );
}

function SeverityBadge({ severity }: { severity: string }) {
  const variant =
    severity === "high" ? "loss" : severity === "medium" ? "warning" : "secondary";
  return <Badge variant={variant} className="shrink-0">{severity}</Badge>;
}

function SummaryStat({
  label,
  value,
  valueClass,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  valueClass?: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
        </div>
        <p className={cn("mt-2 break-words text-2xl font-semibold tabular", valueClass)}>{value}</p>
        {hint && <p className="mt-1 text-2xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
