import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import {
  PLAN_DEFINITIONS,
  effectivePlan,
  freeTrialState,
  trialEndsSoonLabel,
} from "@/lib/billing/plans";
import type { Plan } from "@/lib/types";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { TimeZoneProvider } from "@/components/time-zone-provider";
import { resolveTimeZone } from "@/lib/utils";
import { isDemoDesk } from "@/lib/demo-desk";
import { DemoBanner } from "@/components/demo-banner";
import { ServiceWorkerRegister } from "@/components/live/service-worker-register";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // The countdown belongs to a FREE trial only. A paid Pro/Elite account whose
  // provider still says "trialing" is paying: its menu says "Pro plan", so the
  // top bar shows no countdown either. Once a free trial has ended (end of its
  // last day, UTC — see freeTrialState) there is no countdown at all.
  const trial = freeTrialState(user);
  const trialDaysLeft = trial.kind === "active" ? trial.daysLeft : null;
  // On the last day, the exact moment access stops, in the trader's own zone
  // ("Trial ends today at 04:00" in Muscat for a trial ending 00:00 UTC).
  const tz = resolveTimeZone(user.timezone);
  const trialEndsLabel =
    trial.kind === "active" && trial.daysLeft === 0 ? trialEndsSoonLabel(trial.endsOn, tz) : null;

  // The account menu's plan label, worded like the Billing page: a free
  // account on its trial has Pro access, so it reads "Pro trial" (not "Free
  // plan") beside the top bar's "days left in trial". Display only — access is
  // still decided by effectivePlan() wherever a feature is gated. An ended
  // trial reads "Starter plan" — what the account really has now.
  const plan = (user.plan in PLAN_DEFINITIONS ? user.plan : "free") as Plan;
  const effective = effectivePlan(user);
  const planBadge =
    trial.kind === "active"
      ? { label: `${PLAN_DEFINITIONS[effective].name} trial`, tone: "trial" as const }
      : { label: `${PLAN_DEFINITIONS[plan].name} plan`, tone: plan === "free" ? ("free" as const) : ("paid" as const) };

  // The sidebar's "Upgrade your edge" card is for accounts without a paid
  // plan (Starter, a free trial, or a lapsed subscription) — never for a
  // paying Pro / Elite account.
  const paying = plan !== "free" && effective === plan;

  // One display zone for the whole app: server pages resolve the same saved
  // zone themselves, client pieces read it from this provider.
  return (
    <TimeZoneProvider timeZone={tz}>
    <ServiceWorkerRegister />
    <div className="flex min-h-screen">
      <Sidebar showUpgrade={!paying} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={{
            email: user.email,
            displayName: user.displayName,
          }}
          planBadge={planBadge}
          trialDaysLeft={trialDaysLeft}
          trialEndsLabel={trialEndsLabel}
        />
        {/* Under md the fixed bottom bar (64px + the phone's safe-area inset)
            covers the end of the page, so the page ends with that much space
            plus a 16px gap. Desktop has no bar and no extra space. */}
        <main className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
          {isDemoDesk(user.email) && <DemoBanner />}
          {children}
        </main>
        {/* Persistent legal footer — visible in-app on every screen. The bottom
            margin keeps it clear of the fixed mobile nav; print keeps reports clean. */}
        <footer className="mb-[calc(5rem+env(safe-area-inset-bottom))] flex flex-col items-center justify-between gap-1.5 border-t border-border px-4 py-3 text-center text-2xs text-muted-foreground sm:flex-row md:mb-0 md:px-6 print:hidden">
          <p>For educational analytics only. Not financial advice.</p>
          <nav className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/refunds" className="hover:text-foreground">Refunds</Link>
          </nav>
        </footer>
        <MobileNav />
      </div>
    </div>
    </TimeZoneProvider>
  );
}
