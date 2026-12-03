import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getTradeDetail } from "@/lib/journal";
import { TradeContextChart } from "@/components/journal/trade-context-chart";
import { TradeReplay } from "@/components/journal/trade-replay";
import { TradeEditor } from "@/components/journal/trade-editor";
import { WhyReadout } from "@/components/journal/why-readout";
import { isCoachingEnabled } from "@/lib/ai";
import { TradeCoachCard } from "@/components/coach/trade-coach-card";
import { isDemoDesk } from "@/lib/demo-desk";
import { storageEnabled } from "@/lib/storage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { pointMultiplier } from "@/lib/ingestion/symbols";
import { pipsFromPrices } from "@/lib/instruments";
import { formatPrice } from "@/lib/instruments/format";
import {
  formatCurrency,
  formatNumber,
  formatDuration,
  formatDateTime,
  pnlColor,
  resolveTimeZone,
  wrapClass,
} from "@/lib/utils";
import { accountDisplay } from "@/lib/account-display";
import { isFutureDatedTrade } from "@/lib/countable-trades";
import type { EvalStatus } from "@/lib/types";
import { TRADE_GRADE_HOW, adherenceCountsLabel, tradeGradeWeightLabel } from "@/lib/rules/explain";

export const dynamic = "force-dynamic";

/** Score-band text color — same bands as the dashboard ring (>=80/60-79/<60). */
function scoreTextClass(score: number): string {
  if (score >= 80) return "text-score-high";
  if (score >= 60) return "text-score-mid";
  return "text-score-low";
}
function scoreBarClass(score: number): string {
  if (score >= 80) return "bg-score-high";
  if (score >= 60) return "bg-score-mid";
  return "bg-score-low";
}

export default async function TradeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;

  const detail = await getTradeDetail(user.id, id);
  if (!detail) notFound();

  const { trade, account, evaluations, whyEntered, screenshots } = detail;
  const shownAccount = account ? accountDisplay(account, trade.source) : null;
  // Display zone only — the rule verdicts below keep the engine's own "ET".
  const tz = resolveTimeZone(user.timezone);
  const open = trade.exitTime === null || trade.exitPrice === null;
  // Saved before the future-date guard existed: shown here, left out of every figure.
  const futureDated = isFutureDatedTrade(trade.entryTime, trade.exitTime);

  const holdMinutes =
    trade.exitTime !== null
      ? (trade.exitTime.getTime() - trade.entryTime.getTime()) / 60000
      : NaN;

  const mult = pointMultiplier(trade.symbol);
  const grossPnl = trade.pnlGross ?? trade.pnl + trade.fees;
  const points = !open && mult > 0 && trade.quantity > 0 ? grossPnl / (trade.quantity * mult) : null;

  // Forex / CFD trades are read in pips and lots; futures keep points and contracts.
  const isFx = trade.assetClass === "forex" || trade.assetClass === "cfd";
  let pips: number | null = null;
  if (isFx && !open) {
    try {
      pips = pipsFromPrices(trade.symbol, trade.side, trade.entryPrice, trade.exitPrice as number);
    } catch {
      pips = null; // unknown symbol or odd prices: show a dash, never a guess
    }
  }

  // R-multiple approximation using a 1%-of-account risk convention (only
  // derivable when the account has a starting balance).
  const riskUnit = account && account.startingBalance > 0 ? account.startingBalance * 0.01 : null;
  const rMultiple = !open && riskUnit ? trade.pnl / riskUnit : null;

  const failCount = evaluations.filter((e) => e.status === "fail").length;
  const passCount = evaluations.filter((e) => e.status === "pass").length;
  const applicable = passCount + failCount;

  return (
    <div className="container max-w-7xl space-y-6 py-6">
      <Link
        href="/journal"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to journal
      </Link>

      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        {/* min-w-0 + wrapping: a long symbol (up to 40 characters) breaks onto
            more lines instead of pushing P&L and Compliance off the screen. */}
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className={`min-w-0 text-2xl font-semibold tracking-tight ${wrapClass(trade.symbol)}`}>{trade.symbol}</h1>
          <Badge variant={trade.side === "long" ? "profit" : "loss"} className="shrink-0">{trade.side}</Badge>
          {shownAccount && (
            <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="truncate">
                {shownAccount.name} · {shownAccount.broker}
              </span>
              <Badge variant={shownAccount.statusVariant}>{shownAccount.status}</Badge>
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-6">
          <div className="text-right">
            <p className="text-2xs uppercase tracking-wide text-muted-foreground">Net P&amp;L</p>
            <p className={`text-xl font-semibold tabular ${pnlColor(trade.pnl)}`}>
              {open ? "Open" : formatCurrency(trade.pnl, { sign: true })}
            </p>
          </div>
          <div className="hidden h-9 w-px bg-border sm:block" />
          <div className="text-right">
            <p className="text-2xs uppercase tracking-wide text-muted-foreground">Compliance</p>
            {trade.complianceScore == null || evaluations.length === 0 ? (
              // No rule judged this trade: say so (the stored number, if any,
              // is untouched) instead of printing a perfect-looking 100.
              <p className="text-sm font-medium text-muted-foreground">Not scored yet</p>
            ) : (
              <p
                className={`text-xl font-semibold tabular ${scoreTextClass(trade.complianceScore)}`}
              >
                {trade.complianceScore}
              </p>
            )}
          </div>
        </div>
      </div>

      {futureDated && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-muted px-4 py-2.5 text-sm text-warning"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong className="font-semibold">Dated in the future — not counted.</strong> This trade
            is dated {formatDateTime(trade.exitTime ?? trade.entryTime, tz, { withYear: true })}, so
            it is left out of your stats, equity curve, reports and prop progress. Delete it below,
            or re-enter it with the right date.
          </span>
        </div>
      )}

      <WhyReadout text={whyEntered} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column — the chart workspace */}
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Price Action</CardTitle>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Illustrative path around your fills — synthesized from this trade&apos;s prices
                  &amp; times, not live market data.
                </p>
              </div>
              <div className="hidden text-right sm:block">
                <p className={`text-lg font-semibold tabular ${open ? "text-warning" : pnlColor(trade.pnl)}`}>
                  {open ? "Open" : formatCurrency(trade.pnl, { sign: true })}
                </p>
                <p className="text-2xs uppercase tracking-wide text-muted-foreground">
                  {open ? "Position live" : `Held ${formatDuration(holdMinutes)}`}
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="context">
                <TabsList className="mb-4">
                  <TabsTrigger value="context">Context</TabsTrigger>
                  <TabsTrigger value="replay">Replay</TabsTrigger>
                </TabsList>
                <TabsContent value="context">
                  <TradeContextChart
                    symbol={trade.symbol}
                    assetClass={trade.assetClass}
                    tradeId={trade.id}
                    side={trade.side}
                    entryPrice={trade.entryPrice}
                    exitPrice={trade.exitPrice}
                    isWin={trade.isWin}
                    pnl={trade.pnl}
                  />
                </TabsContent>
                <TabsContent value="replay">
                  <TradeReplay
                    id={trade.id}
                    symbol={trade.symbol}
                    side={trade.side}
                    entryPrice={trade.entryPrice}
                    exitPrice={trade.exitPrice}
                    entryTime={trade.entryTime}
                    exitTime={trade.exitTime}
                    quantity={trade.quantity}
                    pnl={trade.pnl}
                    assetClass={trade.assetClass}
                  />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Trade Facts</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                <Fact label="Entry" value={formatPrice(trade.entryPrice, trade.symbol, trade.assetClass)} sub={formatDateTime(trade.entryTime, tz, { withYear: true })} />
                <Fact
                  label="Exit"
                  value={open ? "Open" : formatPrice(trade.exitPrice as number, trade.symbol, trade.assetClass)}
                  sub={open ? "Position still open" : formatDateTime(trade.exitTime as Date, tz, { withYear: true })}
                />
                {isFx ? (
                  <Fact
                    label="Lots"
                    value={formatNumber(trade.quantity, 2)}
                    sub="1 lot = standard size"
                    title="1.00 lot is the standard size, 0.10 is a mini, 0.01 is a micro"
                  />
                ) : (
                  <Fact label="Quantity" value={formatNumber(trade.quantity)} sub={`${mult}× point mult`} />
                )}
                <Fact
                  label="Net P&L"
                  value={open ? "—" : formatCurrency(trade.pnl, { sign: true })}
                  valueClass={open ? undefined : pnlColor(trade.pnl)}
                />
                <Fact label="Gross P&L" value={open ? "—" : formatCurrency(grossPnl, { sign: true })} />
                <Fact label="Fees" value={formatCurrency(trade.fees)} />
                <Fact label="Hold time" value={formatDuration(holdMinutes)} />
                {isFx ? (
                  <Fact
                    label="Pips"
                    value={pips == null ? "—" : `${pips >= 0 ? "+" : ""}${formatNumber(pips, 1)}`}
                    valueClass={pips == null ? undefined : pnlColor(pips)}
                  />
                ) : (
                  <Fact
                    label="Points"
                    value={points == null ? "—" : `${points >= 0 ? "+" : ""}${formatNumber(points, 2)}`}
                    valueClass={points == null ? undefined : pnlColor(points)}
                  />
                )}
                <Fact
                  label="R ≈ (1% risk)"
                  value={rMultiple == null ? "—" : `${rMultiple >= 0 ? "+" : ""}${formatNumber(rMultiple, 2)}R`}
                  valueClass={rMultiple == null ? undefined : pnlColor(rMultiple)}
                />
              </dl>
            </CardContent>
          </Card>
        </div>

        {/* Right column — the graded-trade breakdown is the star */}
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Rule Evaluations</CardTitle>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {failCount > 0
                    ? `What went wrong here — ${failCount} of ${applicable} ${applicable === 1 ? "rule" : "rules"} broken on this trade.`
                    : "This trade, graded against your rulebook."}
                </p>
              </div>
              {applicable > 0 && (
                <Badge variant={failCount > 0 ? "loss" : "profit"} className="tabular">
                  {failCount > 0 ? `${failCount} failed` : "Clean"}
                </Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-2">
              {trade.complianceScore != null && evaluations.length > 0 && (
                <div className="mb-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xs uppercase tracking-wide text-muted-foreground">
                      Compliance score
                    </span>
                    <span
                      className={`text-sm font-semibold tabular ${scoreTextClass(trade.complianceScore)}`}
                    >
                      {trade.complianceScore} / 100
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${scoreBarClass(trade.complianceScore)}`}
                      style={{ width: `${Math.max(0, Math.min(100, trade.complianceScore))}%` }}
                    />
                  </div>
                  <p className="mt-1 text-2xs tabular text-muted-foreground">
                    {passCount} of {applicable} applicable rules passed
                  </p>
                  <p className="mt-1 text-2xs text-muted-foreground">{TRADE_GRADE_HOW}</p>
                </div>
              )}
              {evaluations.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck className="h-6 w-6" />}
                  title="No rules evaluated this trade"
                  description="Define your rulebook and every trade gets a pass/fail breakdown here."
                  className="py-6"
                  action={
                    <Button asChild variant="secondary" size="sm">
                      <Link href="/rules">Open the Rulebook</Link>
                    </Button>
                  }
                />
              ) : (
                evaluations.map((e) => (
                  <EvalRow
                    key={e.id}
                    status={e.status}
                    name={e.ruleName}
                    severity={e.severity}
                    weight={e.weight}
                    explanation={e.explanation}
                  />
                ))
              )}
            </CardContent>
          </Card>

          <TradeCoachCard
            tradeId={detail.trade.id}
            enabled={isCoachingEnabled()}
            demo={isDemoDesk(user.email)}
          />

          <Card>
            <CardHeader>
              <CardTitle>Journal</CardTitle>
            </CardHeader>
            <CardContent>
              <TradeEditor
                tradeId={trade.id}
                notes={trade.notes}
                emotions={trade.emotions}
                strategyTag={trade.strategyTag}
                whyEntered={whyEntered}
                symbol={trade.symbol}
                side={trade.side}
                startingBalance={account?.startingBalance ?? null}
                accountCurrency={account?.currency ?? "USD"}
                quantity={trade.quantity}
                isOpen={trade.exitTime === null}
                demo={isDemoDesk(user.email)}
                screenshotIds={screenshots.map((s) => s.id)}
                screenshotsEnabled={storageEnabled()}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Fact({
  label,
  value,
  sub,
  valueClass,
  title,
}: {
  label: string;
  value: string;
  sub?: string;
  valueClass?: string;
  title?: string;
}) {
  return (
    <div title={title}>
      <dt className="text-2xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`mt-0.5 text-sm font-medium tabular ${valueClass ?? ""}`}>{value}</dd>
      {sub && <dd className="text-2xs text-muted-foreground">{sub}</dd>}
    </div>
  );
}

function EvalRow({
  status,
  name,
  severity,
  weight,
  explanation,
}: {
  status: EvalStatus;
  name: string;
  severity: string;
  weight: number;
  explanation: string;
}) {
  const pass = status === "pass";
  const fail = status === "fail";
  // Same graded-trade chip treatment as the landing page's discipline card,
  // using the profit/loss-muted pairs so it reads in both themes.
  const chip = pass
    ? "bg-profit-muted text-profit"
    : fail
      ? "bg-loss-muted text-loss"
      : "bg-surface-overlay text-muted-foreground";
  const chipLabel = pass ? "Pass" : fail ? "Broke it" : "N/A";
  const sevDot =
    severity === "high" ? "bg-loss" : severity === "medium" ? "bg-warning" : "bg-muted-foreground";
  // A broken rule is the part of this page a trader has to actually read, so it
  // gets the loss framing, a full-size sentence, and how much it matters.
  const sevWords =
    severity === "high"
      ? "One of your high-severity rules"
      : severity === "medium"
        ? "A medium-severity rule"
        : "A low-severity rule";

  return (
    <div
      className={`rounded-lg border px-3 py-2.5 ${
        fail ? "border-loss/30 bg-loss-muted/40" : "border-border bg-surface-raised"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${sevDot}`} title={`${severity} severity`} />
          {/* The full rule name wraps — a cut-off "SWEEP …" told the trader nothing. */}
          <p className={`min-w-0 flex-1 text-sm font-medium ${wrapClass(name)}`}>{name}</p>
        </div>
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-2xs font-semibold uppercase ${chip}`}
        >
          {chipLabel}
        </span>
      </div>
      {fail ? (
        <>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground">{explanation}</p>
          <p className="mt-1 text-2xs uppercase tracking-wide text-muted-foreground">
            {sevWords} — it pulled this trade&apos;s compliance score down.
          </p>
        </>
      ) : (
        <p className="mt-1 text-2xs text-muted-foreground">{explanation}</p>
      )}
      {status !== "not_applicable" && (
        <p className="mt-1 text-2xs text-muted-foreground">
          {tradeGradeWeightLabel(weight)} · {adherenceCountsLabel(severity)}
        </p>
      )}
    </div>
  );
}
