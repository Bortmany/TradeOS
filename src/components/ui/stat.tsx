import * as React from "react";
import { cn } from "@/lib/utils";

export interface StatProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  delta?: React.ReactNode;
  hint?: string;
  accent?: "profit" | "loss" | "neutral" | "muted";
}

/**
 * The grid every row of Stat figures sits in. A figure never wraps, so each
 * column is kept wide enough for a six-figure amount ("-$123,456.78") at the
 * figure's own size: 8.5rem while figures print small on phones, 11rem from
 * the `sm` width up where they print at text-2xl. Columns are added or dropped
 * to fit the real width of the card (one column on the narrowest phones).
 */
export const STAT_GRID =
  "grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-x-6 gap-y-5 sm:grid-cols-[repeat(auto-fit,minmax(min(11rem,100%),1fr))]";

const accentMap: Record<NonNullable<StatProps["accent"]>, string> = {
  profit: "text-profit",
  loss: "text-loss",
  neutral: "text-foreground",
  muted: "text-muted-foreground",
};

/** A Stat accent for a P&L figure — the same colours as `pnlColor` in utils. */
export function pnlAccent(value: number): NonNullable<StatProps["accent"]> {
  if (value > 0) return "profit";
  if (value < 0) return "loss";
  return "muted";
}

/** The size a figure prints at normally: one size down on phones. */
export const FIGURE_SIZE = "text-lg sm:text-2xl";

/**
 * Figure size, stepped down for long figures so a seven- or eight-figure
 * amount ("-$1,148,148.14", 14 characters) still fits a column sized for a
 * six-figure one (12 characters). Decided by the printed length, so it is the
 * same on the server and in the browser. Up to 12 characters — and anything
 * that is not plain text or a number — keeps `normal`. Pass a figure's text,
 * not a wrapped element, or it is never shrunk.
 */
export function figureSize(value: React.ReactNode, normal: string = FIGURE_SIZE): string {
  const length = typeof value === "string" || typeof value === "number" ? String(value).length : 0;
  if (length >= 15) return "text-sm sm:text-lg";
  if (length >= 13) return "text-base sm:text-xl";
  return normal;
}

/**
 * The classes on a Stat's figure. The tight line spacing comes AFTER the size
 * classes: the class merger treats a font size as also setting line height, so
 * a line-height class placed before a size would be dropped.
 */
export function figureClasses(value: React.ReactNode, accent: NonNullable<StatProps["accent"]> = "neutral"): string {
  return cn(
    // Figures stay on one line (a money amount split over two lines reads as
    // two numbers); STAT_GRID leaves room for them.
    "whitespace-nowrap tabular font-semibold",
    figureSize(value),
    "leading-tight",
    accentMap[accent]
  );
}

const Stat = React.forwardRef<HTMLDivElement, StatProps>(
  (
    { label, value, delta, hint, accent = "neutral", className, ...props },
    ref
  ) => (
    <div ref={ref} className={cn("flex min-w-0 flex-col gap-1", className)} {...props}>
      <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className={figureClasses(value, accent)}>
        {value}
      </span>
      {delta != null && (
        <span className="tabular text-xs text-muted-foreground">{delta}</span>
      )}
      {hint && <span className="text-2xs text-muted-foreground">{hint}</span>}
    </div>
  )
);
Stat.displayName = "Stat";

export { Stat };
