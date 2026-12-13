import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, AlertTriangle, Layers, TrendingUp, Wallet } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getAccountsWithStats } from "@/lib/accounts-data";
import { PLAN_DEFINITIONS, withinLimit, getFeatures, effectivePlan } from "@/lib/billing/plans";
import { PageHeader } from "@/components/page-header";
import { AccountDialog } from "@/components/accounts/account-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { figureSize } from "@/components/ui/stat";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, formatCurrency, formatPercent, pnlColor } from "@/lib/utils";
import { accountDisplay } from "@/lib/account-display";

export const dynamic = "force-dynamic";

function pf(v: number): string {
  return isFinite(v) ? v.toFixed(2) : "∞";
}

export default async function AccountsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const accounts = await getAccountsWithStats(user.id);
  const totalPnl = accounts.reduce((sum, a) => sum + a.stats.netPnl, 0);
  const totalTrades = accounts.reduce((sum, a) => sum + a.stats.tradeCount, 0);

  const plan = effectivePlan(user);
  const planName = PLAN_DEFINITIONS[plan].name;
  const limit = getFeatures(plan).maxAccounts;
  const atLimit = !withinLimit(user, "maxAccounts", accounts.length);
  // After a trial or a lapsed subscription a trader can own MORE accounts than
  // the plan includes. They all keep working; only adding more is refused.
  const overLimit = isFinite(limit) && accounts.length > limit;
  const limitText = isFinite(limit)
    ? `${accounts.length} of ${limit} account${limit === 1 ? "" : "s"} used on your plan.`
    : "Unlimited accounts on your plan.";
  const limitLabel = atLimit
    ? "You've reached your plan's account limit. Upgrade to add more."
    : limitText;

  return (
    <div className="container max-w-7xl space-y-6 py-6">
      <PageHeader
        title="Accounts"
        description="Every trading account you track, with realized performance at a glance."
      >
        <AccountDialog disabled={atLimit} limitLabel={limitLabel} />
      </PageHeader>

      {/* "Add account" is greyed out at the cap: say why, next to the way out
          (worded like the Rules page). */}
      {atLimit && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-muted px-4 py-2.5 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {overLimit
              ? `Your ${planName} plan includes ${limit} account${limit === 1 ? "" : "s"} — you have ${accounts.length}. They all keep working; `
              : `Your ${planName} plan includes ${limit} account${limit === 1 ? "" : "s"}, so Add account is off. `}
            <Link href="/settings/billing" className="font-medium underline underline-offset-2">
              Upgrade to Pro
            </Link>{" "}
            {overLimit ? "to add more." : "for unlimited accounts."}
          </span>
        </div>
      )}

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-8 w-8" />}
          title="No accounts yet"
          description="Accounts are where your trades live — live, prop, or paper."
          steps={[
            { label: "Add a trading account with its starting balance" },
            { label: "Import trades into it from the Import page" },
            { label: "Track realized P&L and discipline per account" },
          ]}
        />
      ) : (
        <>
          {/* Summary strip — computed from the stats already fetched */}
          {/* Cards sit three-up only where each has room for a six-figure
              amount on one line; on a narrow column they wrap onto more rows. */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(13rem,100%),1fr))] gap-3">
            <SummaryStat
              label="Combined Net P&L"
              value={formatCurrency(totalPnl, { sign: true })}
              valueClass={pnlColor(totalPnl)}
              icon={TrendingUp}
            />
            <SummaryStat label="Accounts" value={String(accounts.length)} icon={Layers} />
            <SummaryStat label="Closed Trades" value={String(totalTrades)} icon={Activity} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((a) => {
              const shown = accountDisplay(a);
              return (
              <Card key={a.id} className="overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: a.color }}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{shown.name}</p>
                        <p className="text-2xs text-muted-foreground">{shown.broker}</p>
                      </div>
                    </div>
                    <Badge variant={shown.statusVariant}>{shown.status}</Badge>
                  </div>

                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="text-2xs uppercase tracking-wide text-muted-foreground">
                        Net P&L
                      </p>
                      <p className={`text-xl font-semibold tabular ${pnlColor(a.stats.netPnl)}`}>
                        {formatCurrency(a.stats.netPnl, { sign: true })}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xs uppercase tracking-wide text-muted-foreground">
                        Starting balance
                      </p>
                      <p className="tabular text-sm text-muted-foreground">
                        {formatCurrency(a.startingBalance)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3">
                    <Metric label="Trades" value={String(a.stats.tradeCount)} />
                    <Metric label="Win rate" value={formatPercent(a.stats.winRate)} />
                    <Metric label="Profit factor" value={pf(a.stats.profitFactor)} />
                  </div>
                </CardContent>
              </Card>
              );
            })}
          </div>

          {/* The comparison table repeats the cards above, so on a phone (where
              it would need sideways scrolling) the cards alone carry it. */}
          <Card className="hidden sm:block">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Net P&L</TableHead>
                      <TableHead className="text-right">Win rate</TableHead>
                      <TableHead className="text-right">Profit factor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accounts.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: a.color }}
                            />
                            <span className="font-medium">{a.name}</span>
                            <span className="text-2xs uppercase tracking-wide text-muted-foreground">
                              {accountDisplay(a).status}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className={`text-right tabular ${pnlColor(a.stats.netPnl)}`}>
                          {formatCurrency(a.stats.netPnl, { sign: true })}
                        </TableCell>
                        <TableCell className="text-right tabular">
                          {formatPercent(a.stats.winRate)}
                        </TableCell>
                        <TableCell className="text-right tabular">{pf(a.stats.profitFactor)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-2xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="tabular text-sm font-medium">{value}</p>
    </div>
  );
}

function SummaryStat({
  label,
  value,
  valueClass,
  icon: Icon,
  className,
}: {
  className?: string;
  label: string;
  value: string;
  valueClass?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
        </div>
        {/* Long figures (a seven-figure P&L) step down a size so they fit the card. */}
        <p
          className={cn(
            "mt-2 whitespace-nowrap font-semibold tabular",
            figureSize(value, "text-xl sm:text-2xl"),
            valueClass
          )}
        >
          {value}
        </p>
      </CardContent>
    </Card>
  );
}
