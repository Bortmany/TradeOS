import * as React from "react";
import { cn } from "@/lib/utils";

export interface StatProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  delta?: React.ReactNode;
  hint?: string;
  accent?: "profit" | "loss" | "neutral";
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
};

/**
 * Figure size, stepped down for long figures so a seven- or eight-figure
 * amount ("-$1,148,148.14") still fits the column STAT_GRID sizes for a
 * six-figure one. Decided by the printed length, so it is the same on the
 * server and in the browser.
 */
function figureSize(value: React.ReactNode): string {
  const length = typeof value === "string" || typeof value === "number" ? String(value).length : 0;
  if (length >= 15) return "text-sm sm:text-lg";
  if (length >= 13) return "text-base sm:text-xl";
  return "text-lg sm:text-2xl";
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
      <span
        className={cn(
          // Figures stay on one line (a money amount split over two lines
          // reads as two numbers); STAT_GRID leaves room for them. One size
          // down on phones, and smaller again for very long figures.
          "whitespace-nowrap tabular font-semibold leading-tight",
          figureSize(value),
          accentMap[accent]
        )}
      >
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
