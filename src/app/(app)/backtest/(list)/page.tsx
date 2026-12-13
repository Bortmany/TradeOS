// TradeOS — the Testing Portal. Every strategy test the user runs is recorded
// here: replay tests over their own history and simulations over uploaded
// candle data, with the datasets managed alongside.

import Link from "next/link";
import { redirect } from "next/navigation";
import { Database, FlaskConical, Lock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { hasFeature } from "@/lib/billing/plans";
import {
  getBacktestRuns,
  getMarketDatasets,
  getReplayFormOptions,
} from "@/lib/backtest-data";
import type { BacktestRunListItem } from "@/lib/backtest-data";
import { BACKTEST_KIND_LABELS } from "@/lib/backtest/labels";
import {
  formatCurrency,
  formatDate,
  formatNumber,
  formatPercent,
  pnlColor,
  resolveTimeZone,
} from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { SimulatedDisclaimer } from "@/components/backtest/simulated-disclaimer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  NewReplayDialog,
  NewSimulationDialog,
  NewDatasetDialog,
  DatasetDeleteButton,
  RunRowActions,
} from "@/components/backtest/backtest-manager";

export const dynamic = "force-dynamic";

export default async function BacktestPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const tz = resolveTimeZone(user.timezone);

  const gated = !hasFeature(user, "backtesting");
  if (gated) {
    // Tests saved on Pro or during the free trial are never deleted when access
    // ends: they stay listed and open read-only (results visible, no editing);
    // only running new tests needs Pro again.
    const runs = await getBacktestRuns(user.id);
    const saved = runs.length;
    if (saved > 0) {
      return (
        <div className="container max-w-7xl space-y-6 py-6">
          <PageHeader
            title="Backtesting"
            description="Test strategies on your past sessions and record every run."
          />
          <SimulatedDisclaimer />
          <div className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning-muted px-4 py-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Your {saved} saved test{saved === 1 ? " is" : "s are"} kept — open{" "}
                {saved === 1 ? "it" : "them"} below to see the results. Running new tests and
                editing saved ones is a Pro feature.
              </span>
            </div>
            <Button asChild size="sm" className="shrink-0 self-start sm:self-auto">
              <Link href="/settings/billing">Upgrade to Pro</Link>
            </Button>
          </div>
          <RecordedTests runs={runs} tz={tz} canEdit={false} />
        </div>
      );
    }
    return (
      <div className="container max-w-7xl py-6">
        <PageHeader
          title="Backtesting"
          description="Test strategies on your past sessions and record every run."
        />
        <div className="mt-4">
          <SimulatedDisclaimer />
        </div>
        <div className="mt-10">
          <EmptyState
            icon={<Lock className="h-8 w-8" />}
            title="Backtesting is a Pro feature"
            description="Upgrade to replay your history with what-if filters, simulate strategies on market data, and keep every test recorded in one portal."
            action={
              <Button asChild>
                <Link href="/settings/billing">Upgrade to Pro</Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const [runs, datasets, options] = await Promise.all([
    getBacktestRuns(user.id),
    getMarketDatasets(user.id),
    getReplayFormOptions(user.id),
  ]);

  return (
    <div className="container max-w-7xl space-y-6 py-6">
      <PageHeader
        title="Backtesting"
        description="Test strategies on your past sessions — every run is recorded here."
      >
        <div className="flex flex-wrap items-center gap-2">
          <NewDatasetDialog />
          <NewSimulationDialog
            datasets={datasets.map((d) => ({ id: d.id, name: d.name, symbol: d.symbol }))}
          />
          <NewReplayDialog options={options} />
        </div>
      </PageHeader>

      <SimulatedDisclaimer />

      {runs.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<FlaskConical className="h-8 w-8" />}
            title="Run your first strategy test"
            description="Replay your recorded trades with what-if filters, or simulate a strategy on uploaded market data. Results are saved here so you can compare tests side by side."
            steps={[
              { label: "Import trades so there is history to replay", done: options.strategyTags.length > 0 },
              { label: "Run a replay test — pick a strategy, sessions, or a rulebook" },
              { label: "Upload a candle CSV to simulate strategies on market data" },
            ]}
            action={<NewReplayDialog options={options} />}
          />
        </div>
      ) : (
        <RecordedTests runs={runs} tz={tz} canEdit />
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Market datasets</CardTitle>
          <NewDatasetDialog />
        </CardHeader>
        <CardContent>
          {datasets.length === 0 ? (
            <EmptyState
              icon={<Database className="h-8 w-8" />}
              title="No market data yet"
              description="Upload a candle CSV export (TradingView, NinjaTrader) to run strategy simulations. Replay tests need no market data."
              action={<NewDatasetDialog />}
            />
          ) : (
            <>
            {/* Phone layout: one stacked card per dataset with its delete button. */}
            <ul className="divide-y divide-border sm:hidden">
              {datasets.map((ds) => (
                <li key={ds.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="break-words font-medium">{ds.name}</p>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <PhoneStat label="Symbol" value={ds.symbol} />
                      <PhoneStat label="Bar size" value={ds.timeframe} muted />
                      <PhoneStat label="Candles" value={formatNumber(ds.candleCount)} />
                      <PhoneStat
                        label="Range"
                        value={
                          ds.firstTime && ds.lastTime
                            ? `${formatDate(ds.firstTime, tz)} – ${formatDate(ds.lastTime, tz)}`
                            : "—"
                        }
                        muted
                      />
                    </dl>
                  </div>
                  <div className="shrink-0">
                    <DatasetDeleteButton id={ds.id} name={ds.name} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Bar size</TableHead>
                  <TableHead className="text-right">Candles</TableHead>
                  <TableHead>Range</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {datasets.map((ds) => (
                  <TableRow key={ds.id}>
                    <TableCell className="font-medium">{ds.name}</TableCell>
                    <TableCell className="tabular">{ds.symbol}</TableCell>
                    <TableCell className="text-muted-foreground">{ds.timeframe}</TableCell>
                    <TableCell className="text-right tabular">
                      {formatNumber(ds.candleCount)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {ds.firstTime && ds.lastTime
                        ? `${formatDate(ds.firstTime, tz)} – ${formatDate(ds.lastTime, tz)}`
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <DatasetDeleteButton id={ds.id} name={ds.name} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** The saved tests, as phone cards and an sm-and-up table. `canEdit` false is
 *  the read-only view after backtesting access ends: each test still opens and
 *  can be deleted, but not edited. */
function RecordedTests({
  runs,
  tz,
  canEdit,
}: {
  runs: BacktestRunListItem[];
  tz: string;
  canEdit: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Recorded tests</CardTitle>
        <p className="text-2xs uppercase tracking-wide text-muted-foreground">
          {runs.length} run{runs.length === 1 ? "" : "s"}
        </p>
      </CardHeader>
      <CardContent>
        {/* Phone layout: one stacked card per test, every value labelled
            and both actions in reach (the table needs ~574px). */}
        <ul className="divide-y divide-border sm:hidden">
          {runs.map((run) => (
            <li key={run.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
              {/* Name + actions share the top line; the figures get the card's
                  full width below so money amounts never get squeezed. */}
              <div className="flex items-start gap-3">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <Link
                    href={`/backtest/${run.id}`}
                    className="break-words font-medium hover:text-primary hover:underline"
                  >
                    {run.name}
                  </Link>
                  <Badge variant={run.kind === "replay" ? "info" : "secondary"}>
                    {BACKTEST_KIND_LABELS[run.kind as "replay" | "simulation"] ?? run.kind}
                  </Badge>
                  {run.status === "failed" && <Badge variant="loss">Failed</Badge>}
                </div>
                <div className="shrink-0">
                  <RunRowActions id={run.id} name={run.name} notes={run.notes} canEdit={canEdit} />
                </div>
              </div>
              <dl className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-x-4 gap-y-2 text-sm">
                <PhoneStat label="Trades" value={String(run.tradeCount ?? "—")} />
                <PhoneStat
                  label="Win rate"
                  value={run.winRate !== null ? formatPercent(run.winRate) : "—"}
                />
                <PhoneStat
                  label="Net P&L"
                  value={run.netPnl !== null ? formatCurrency(run.netPnl, { sign: true }) : "—"}
                  valueClass={`whitespace-nowrap ${run.netPnl !== null ? pnlColor(run.netPnl) : ""}`}
                />
                <PhoneStat label="Created" value={formatDate(run.createdAt, tz)} muted />
              </dl>
            </li>
          ))}
        </ul>

        {/* sm and up: the full table. */}
        <div className="hidden sm:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead className="text-right">Trades</TableHead>
              <TableHead className="text-right">Win rate</TableHead>
              <TableHead className="text-right">Net P&L</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.map((run) => (
              <TableRow key={run.id}>
                <TableCell>
                  <Link
                    href={`/backtest/${run.id}`}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {run.name}
                  </Link>
                  {run.status === "failed" && (
                    <Badge variant="loss" className="ml-2">
                      Failed
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={run.kind === "replay" ? "info" : "secondary"}>
                    {BACKTEST_KIND_LABELS[run.kind as "replay" | "simulation"] ?? run.kind}
                  </Badge>
                </TableCell>
                <TableCell className="text-right tabular">
                  {run.tradeCount ?? "—"}
                </TableCell>
                <TableCell className="text-right tabular">
                  {run.winRate !== null ? formatPercent(run.winRate) : "—"}
                </TableCell>
                <TableCell
                  className={`text-right tabular ${run.netPnl !== null ? pnlColor(run.netPnl) : ""}`}
                >
                  {run.netPnl !== null ? formatCurrency(run.netPnl, { sign: true }) : "—"}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {formatDate(run.createdAt, tz)}
                </TableCell>
                <TableCell>
                  <RunRowActions id={run.id} name={run.name} notes={run.notes} canEdit={canEdit} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
      </CardContent>
    </Card>
  );
}

/** One labelled value in a phone card (the table's column header goes with it). */
function PhoneStat({
  label,
  value,
  valueClass,
  muted,
}: {
  label: string;
  value: string;
  valueClass?: string;
  muted?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-2xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd
        className={`tabular ${muted ? "text-muted-foreground" : ""} ${valueClass ?? ""}`}
      >
        {value}
      </dd>
    </div>
  );
}
