import * as React from "react";
import { cn } from "@/lib/utils";

export interface StatProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  delta?: React.ReactNode;
  hint?: string;
  accent?: "profit" | "loss" | "neutral";
  /** Keep the value on one line (money figures). The surrounding grid must
   *  leave room for it — e.g. an auto-fit grid with a minimum column width. */
  nowrap?: boolean;
}

const accentMap: Record<NonNullable<StatProps["accent"]>, string> = {
  profit: "text-profit",
  loss: "text-loss",
  neutral: "text-foreground",
};

const Stat = React.forwardRef<HTMLDivElement, StatProps>(
  (
    { label, value, delta, hint, accent = "neutral", nowrap, className, ...props },
    ref
  ) => (
    <div ref={ref} className={cn("flex min-w-0 flex-col gap-1", className)} {...props}>
      <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          // One size down on phones so money figures fit a two-up grid.
          "break-words tabular text-lg font-semibold leading-tight sm:text-2xl",
          nowrap && "whitespace-nowrap",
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
