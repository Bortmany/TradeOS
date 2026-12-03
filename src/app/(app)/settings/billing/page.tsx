import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Sparkles, Clock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import {
  PLAN_DEFINITIONS,
  effectivePlan,
  formatTrialDate,
  freeTrialState,
  trialEndsSoonLabel,
} from "@/lib/billing/plans";
import { resolveTimeZone } from "@/lib/utils";
import { annualPricingAvailable } from "@/lib/billing/paddle";
import type { Plan } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { PlanCards } from "@/components/settings/plan-cards";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const plan = (user.plan in PLAN_DEFINITIONS ? user.plan : "free") as Plan;
  const effective = effectivePlan(user);
  const planDef = PLAN_DEFINITIONS[plan];
  // A free (Starter) account's own trial. Days are counted in UTC and the trial
  // lasts to the end of its last day — see freeTrialState. A paid account is
  // never "on a trial" here, whatever its provider's trial dates say.
  const trial = freeTrialState(user);
  // On a trial of a higher plan than the one saved on the account (Starter
  // trialing gets Pro): say so, rather than "You're on Starter".
  const onTrialUpgrade = trial.kind === "active" && effective !== plan;
  const trialEnded = trial.kind === "ended";
  const trialDaysLeft = trial.kind === "active" ? trial.daysLeft : null;

  // A paid Pro / Elite plan that is in force: no trial offer, no upsell.
  const paying = plan !== "free" && effective === plan;
  // A paid plan saved on the account that the access rule no longer honours
  // (cancelled, or payment overdue): the account only has Starter access.
  const lapsed = plan !== "free" && effective === "free";
  const lapsedCanceled = lapsed && user.billingStatus === "canceled";
  // On the trial's last day, the exact moment access stops, in the trader's zone.
  const trialEndsLabel =
    trial.kind === "active" && trial.daysLeft === 0
      ? trialEndsSoonLabel(trial.endsOn, resolveTimeZone(user.timezone))
      : null;

  const statusLabel = trialEnded ? "trial ended" : user.billingStatus.replace("_", " ");

  const headline = onTrialUpgrade
    ? "Your free trial gives you Pro access"
    : lapsedCanceled
      ? `Your ${planDef?.name ?? plan} plan has ended`
      : trialEnded
        ? trial.endedOn
          ? `Your trial ended on ${formatTrialDate(trial.endedOn)}`
          : "Your free trial has ended"
        : `You're on ${planDef?.name ?? plan}`;

  const detail = onTrialUpgrade
    ? `You're on the ${planDef?.name ?? plan} plan. Until the trial ends (end of ${formatTrialDate(trial.endsOn)}, UTC) you can use every Pro feature. Pick a plan below to keep it.`
    : lapsedCanceled
      ? `You're on Starter now. Everything you made is kept — resubscribe below to use the ${planDef?.name ?? plan} features again.`
      : trialEnded
        ? "You're on Starter now. Everything you made during the trial is kept — upgrade to Pro below to use the Pro features again."
        : effective !== plan
          ? `Currently getting ${PLAN_DEFINITIONS[effective].name}-level access.`
          : planDef?.tagline;

  return (
    <div className="container max-w-7xl space-y-6 py-6">
      <PageHeader title="Billing" description="Your plan, trial status, and upgrades.">
        <Link
          href="/settings"
          className="flex items-center gap-1 text-sm text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Settings
        </Link>
      </PageHeader>

      {/* Current plan / trial banner */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-raised p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 text-primary" />
          <div>
            {/* A div, not a p: the status badge is a div, and a div inside a p
                makes the browser rebuild the markup (React hydration error). */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
              <span>{headline}</span>
              <Badge variant={trialEnded ? "secondary" : "info"} className="capitalize">
                {statusLabel}
              </Badge>
            </div>
            <p className="text-2xs text-muted-foreground">{detail}</p>
          </div>
        </div>
        {trialDaysLeft !== null && (
          <div className="flex items-center gap-2 rounded-md bg-warning-muted px-3 py-1.5 text-sm text-warning">
            <Clock className="h-4 w-4" />
            {trialDaysLeft === 0
              ? (trialEndsLabel ?? "Trial ends today")
              : `${trialDaysLeft} day${trialDaysLeft === 1 ? "" : "s"} left in trial`}
          </div>
        )}
      </div>

      {/* Whether a year can be bought is decided on the server; the browser is
          only ever told yes or no, never the payment provider's price ids. */}
      <PlanCards
        currentPlan={plan}
        trialPlan={onTrialUpgrade ? effective : undefined}
        trialEnded={trialEnded}
        paying={paying}
        lapsedPlan={lapsed ? plan : undefined}
        lapsedCanceled={lapsedCanceled}
        annualAvailable={annualPricingAvailable()}
      />

      <p className="pt-2 text-center text-2xs text-muted-foreground">
        Payments are processed securely by Paddle, our reseller and merchant of record.
        Cancel anytime — see our{" "}
        <Link href="/refunds" className="text-primary underline-offset-2 hover:underline">
          refund policy
        </Link>
        .
      </p>
    </div>
  );
}
