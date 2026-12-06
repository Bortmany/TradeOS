"use client";

// TradeOS — Rule Engine interactive layer.
// Small client components the (server) /rules page drops in for every mutation:
//   • NewRuleBookButton      — create-rulebook dialog
//   • EditRuleBookButton     — edit a book (name, notes, scope)
//   • RuleBookActiveToggle   — flip a book active/inactive
//   • RuleBookDeleteButton   — delete a book
//   • RuleBookControls       — the three above, side by side, for a book card
//   • RuleBookNotices        — page-level "deleted elsewhere" notices above the list
//   • AddRuleButton          — add a rule to a book (type-driven config form)
//   • RuleRowActions         — edit / delete a single rule
// All call the JSON APIs then router.refresh() to re-render server data.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info, Loader2, Plus, Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { RULE_TYPES, SEVERITIES, type RuleType, type Severity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { adherenceCountsLabel } from "@/lib/rules/explain";

const RULE_TYPE_LABELS: Record<RuleType, string> = {
  time_window: "Time Window",
  risk_limit: "Risk Limit",
  max_trades: "Max Trades",
  max_contracts: "Max Contracts",
  max_daily_loss: "Daily Loss",
  indicator: "Indicator",
  behavioral: "Behavioral",
  setup_validation: "Setup Validation",
};

const SEVERITY_LABELS: Record<Severity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

const SCOPES = [
  { value: "all", label: "All trades" },
  { value: "strategy", label: "Strategy" },
  { value: "account", label: "Account" },
] as const;

// --------------------------------------------------------------------------
// shared fetch helper
// --------------------------------------------------------------------------

// `gone` is true when the server answered 404 — the rulebook or rule was
// already deleted (another tab, another device). Callers show the server's
// message and refresh the page so the stale item disappears.
async function mutate(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body: unknown
): Promise<{ ok: boolean; error?: string; gone?: boolean }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: typeof data?.error === "string" ? data.error : "Request failed.",
        gone: res.status === 404,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error. Check your connection and try again." };
  }
}

/** The server's "not found" message plus what most likely happened. */
function goneMessage(error: string | undefined): string {
  return `${error ?? "Not found."} It may have been deleted in another tab or on another device.`;
}

// --------------------------------------------------------------------------
// New / edit rulebook
// --------------------------------------------------------------------------

/** The trader's own accounts and the strategy tags already on their trades —
 *  what the Scope pick-lists offer (loaded by `getRuleBooksWithStats`). */
export interface ScopeOptions {
  accounts: { id: string; name: string }[];
  strategies: string[];
}

export interface RuleBookInit {
  id: string;
  name: string;
  description: string | null;
  scope: string;
  scopeValue: string | null;
}

// `disabled` + `limitLabel` mirror AccountDialog: when the plan's cap is
// reached the button explains why instead of letting the server refuse.
export function NewRuleBookButton({
  disabled = false,
  limitLabel,
  options,
}: {
  disabled?: boolean;
  limitLabel?: string;
  options: ScopeOptions;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> New Rulebook
      </Button>
      <RuleBookFormDialog
        open={open}
        onOpenChange={setOpen}
        options={options}
        description={limitLabel}
      />
    </>
  );
}

export function EditRuleBookButton({ book, options }: { book: RuleBookInit; options: ScopeOptions }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 text-muted-foreground hover:text-foreground sm:h-7 sm:w-7"
              aria-label="Edit rulebook"
              onClick={() => setOpen(true)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Edit rulebook</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <RuleBookFormDialog open={open} onOpenChange={setOpen} options={options} book={book} />
    </>
  );
}

function RuleBookFormDialog({
  open,
  onOpenChange,
  options,
  book,
  description: headerNote,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  options: ScopeOptions;
  book?: RuleBookInit;
  description?: string;
}) {
  const router = useRouter();
  const editing = !!book;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(book?.name ?? "");
  const [description, setDescription] = useState(book?.description ?? "");
  const [scope, setScope] = useState<string>(book?.scope ?? "all");
  const [scopeValue, setScopeValue] = useState(book?.scopeValue ?? "");
  // Set when the server said the rulebook (or picked account) no longer
  // exists; closing the dialog then refreshes the page so it disappears.
  const [stale, setStale] = useState(false);

  function reset() {
    setName(book?.name ?? "");
    setDescription(book?.description ?? "");
    setScope(book?.scope ?? "all");
    setScopeValue(book?.scopeValue ?? "");
    setError(null);
  }

  // An account the trader has since deleted is not offered (they must pick again).
  const accountPicked = options.accounts.some((a) => a.id === scopeValue);
  const noAccounts = scope === "account" && options.accounts.length === 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (scope === "account" && !accountPicked) return setError("Pick one of your accounts.");
    if (scope === "strategy" && !scopeValue.trim()) return setError("Pick or type a strategy.");
    setLoading(true);
    setError(null);
    const body = {
      name,
      description: description || null,
      scope,
      // Only an account / strategy scope carries a value — never a stale one.
      scopeValue: scope === "all" ? null : scopeValue || null,
    };
    const res = editing
      ? await mutate("/api/rulebooks", "PATCH", { id: book!.id, ...body })
      : await mutate("/api/rulebooks", "POST", body);
    setLoading(false);
    if (!res.ok) {
      if (res.gone) setStale(true);
      return setError(res.gone && editing ? goneMessage(res.error) : (res.error ?? "Failed."));
    }
    onOpenChange(false);
    if (!editing) reset();
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          reset();
          if (stale) {
            setStale(false);
            router.refresh();
          }
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit rulebook" : "New rulebook"}</DialogTitle>
          <DialogDescription>
            {headerNote ?? "Group related rules. Scope decides which trades it applies to."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rb-name">Name</Label>
            <Input
              id="rb-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Morning session discipline"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rb-desc">Description</Label>
            <Textarea
              id="rb-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional notes about this rulebook."
              className="min-h-[60px]"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rb-scope">Scope</Label>
              <Select
                value={scope}
                onValueChange={(v) => {
                  setScope(v);
                  // A value only makes sense for the scope it was picked for.
                  setScopeValue(v === (book?.scope ?? "all") ? (book?.scopeValue ?? "") : "");
                  setError(null);
                }}
              >
                <SelectTrigger id="rb-scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCOPES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {scope === "account" && !noAccounts && (
              <div className="space-y-1.5">
                <Label htmlFor="rb-account">Account</Label>
                <Select value={accountPicked ? scopeValue : ""} onValueChange={setScopeValue}>
                  <SelectTrigger id="rb-account">
                    <SelectValue placeholder="Pick an account" />
                  </SelectTrigger>
                  <SelectContent>
                    {options.accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {editing && book?.scope === "account" && book.scopeValue && !options.accounts.some((a) => a.id === book.scopeValue) && (
                  <p className="text-2xs text-warning">The account this rulebook used was removed. Pick another.</p>
                )}
              </div>
            )}
            {scope === "strategy" && (
              <div className="space-y-1.5">
                <Label htmlFor="rb-strategy">Strategy</Label>
                <Input
                  id="rb-strategy"
                  list="rb-strategy-options"
                  value={scopeValue}
                  onChange={(e) => setScopeValue(e.target.value)}
                  placeholder="vwap_reclaim"
                  autoComplete="off"
                  maxLength={200}
                />
                <datalist id="rb-strategy-options">
                  {options.strategies.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <p className="text-2xs text-muted-foreground">
                  {options.strategies.length > 0
                    ? "Pick one you've tagged trades with, or type a new one."
                    : "Type the strategy tag you put on your trades."}
                </p>
              </div>
            )}
          </div>
          {noAccounts && (
            <div className="rounded-lg border border-border bg-surface-raised p-3 text-sm">
              <p className="font-medium">You don&apos;t have a trading account yet.</p>
              <p className="mt-1 text-muted-foreground">
                Add one first, then come back to point this rulebook at it.{" "}
                <Link href="/accounts" className="font-medium text-primary underline underline-offset-2">
                  Go to Accounts
                </Link>
              </p>
            </div>
          )}
          {error && <FormError message={error} />}
          <DialogFooter>
            <Button type="submit" disabled={loading || noAccounts}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Create rulebook"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// --------------------------------------------------------------------------
// Rulebook active toggle & delete
// --------------------------------------------------------------------------

/** Lets a rulebook's controls take its whole card off the page. */
const RuleBookGoneContext = createContext<(() => void) | null>(null);

/** Posts a page-level "this rulebook was deleted elsewhere" notice. */
const RuleBookNoticeContext = createContext<((name: string) => void) | null>(null);

/** How long a "deleted elsewhere" notice stays up unless dismissed sooner. */
const GONE_NOTICE_MS = 6000;

/**
 * Wraps the Rules page's whole list. When a rulebook turns out to have been
 * deleted in another tab or on another device, its card is removed and a
 * notice explaining why appears here, ABOVE the list and outside it, for a few
 * seconds (or until dismissed). It has to live outside the cards: the page
 * refresh that follows repaints the list, and a note inside the vanished card
 * used to disappear with it after a few milliseconds. This provider sits at
 * the same place in the page on every render, so the refresh keeps its state.
 * The live region is always present, so screen readers announce each notice.
 */
export function RuleBookNotices({ children }: { children: React.ReactNode }) {
  const [notices, setNotices] = useState<{ id: number; name: string }[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setNotices((list) => list.filter((n) => n.id !== id));
  }, []);

  const post = useCallback(
    (name: string) => {
      const id = ++nextId.current;
      setNotices((list) => [...list.filter((n) => n.name !== name), { id, name }]);
      timers.current.set(id, setTimeout(() => dismiss(id), GONE_NOTICE_MS));
    },
    [dismiss]
  );

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  return (
    <RuleBookNoticeContext.Provider value={post}>
      <div>
      {/* Sticky just under the top bar, so the notice stays in view even when
          the vanished card was far down the page. Empty, it takes no space. */}
      <div
        role="status"
        aria-live="polite"
        className="sticky top-16 z-20 space-y-2 [&:not(:empty)]:mb-6"
      >
        {notices.map((n) => (
          <div
            key={n.id}
            className="flex items-start gap-3 rounded-lg border border-info/40 bg-surface-raised px-4 py-3 text-sm text-foreground shadow-md"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden />
            <p className="min-w-0 flex-1 break-words">
              &ldquo;{n.name}&rdquo; was deleted in another tab or on another device, so it has
              been removed from this list.
            </p>
            <button
              type="button"
              onClick={() => dismiss(n.id)}
              aria-label="Dismiss"
              className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-70 sm:h-8 sm:w-8"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="space-y-6">{children}</div>
      </div>
    </RuleBookNoticeContext.Provider>
  );
}

/**
 * Wraps one rulebook card. When a control finds the rulebook already deleted
 * (in another tab or on another device), the card is taken off the page AT
 * ONCE and the page-level notice (RuleBookNotices) says why. The page refresh
 * still runs, so the list matches the server once it lands.
 */
export function RuleBookCardShell({ name, children }: { name: string; children: React.ReactNode }) {
  const [gone, setGone] = useState(false);
  const notify = useContext(RuleBookNoticeContext);
  const markGone = useCallback(() => {
    setGone(true);
    notify?.(name);
  }, [notify, name]);
  if (gone) {
    // Without the page-level notice (never on the Rules page), keep the old
    // one-line note so the card never vanishes unexplained.
    if (notify) return null;
    return (
      <p
        role="status"
        className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground"
      >
        &ldquo;{name}&rdquo; was deleted in another tab or on another device, so it has been
        removed from this list.
      </p>
    );
  }
  return <RuleBookGoneContext.Provider value={markGone}>{children}</RuleBookGoneContext.Provider>;
}

export function RuleBookActiveToggle({
  id,
  isActive,
  onError,
}: {
  id: string;
  isActive: boolean;
  /** Where a failed switch explains itself (null clears the message). */
  onError?: (message: string | null) => void;
}) {
  const router = useRouter();
  const markGone = useContext(RuleBookGoneContext);
  const [on, setOn] = useState(isActive);
  const [pending, setPending] = useState(false);

  async function toggle() {
    const next = !on;
    setPending(true);
    setOn(next);
    onError?.(null);
    const res = await mutate("/api/rulebooks", "PATCH", { id, isActive: next });
    setPending(false);
    if (!res.ok) {
      setOn(!next); // revert
      if (res.gone) {
        // Already deleted elsewhere: the card makes way for a one-line note
        // straight away (see RuleBookCardShell), and the page refreshes.
        if (markGone) {
          markGone();
        } else {
          onError?.(`${goneMessage(res.error)} Updating the list…`);
        }
        router.refresh();
        return;
      }
      onError?.(`Couldn't switch this rulebook ${next ? "on" : "off"}. ${res.error ?? ""}`.trim());
      return;
    }
    router.refresh();
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={on ? "Deactivate rulebook" : "Activate rulebook"}
      onClick={toggle}
      disabled={pending}
      className={cn(
        // The before: layer is an invisible 44px-tall tap area on phones; the
        // visible switch stays its usual size.
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] sm:before:hidden",
        on ? "bg-primary" : "bg-muted"
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 transform rounded-full bg-background shadow-sm ring-1 ring-border transition-transform",
          on ? "translate-x-4" : "translate-x-0.5"
        )}
      />
    </button>
  );
}

/** A rulebook card's switch, edit and delete buttons, plus the line where a
 *  failed switch explains itself (the switch has no dialog of its own). */
export function RuleBookControls({
  book,
  isActive,
  options,
}: {
  book: RuleBookInit;
  isActive: boolean;
  options: ScopeOptions;
}) {
  const [toggleError, setToggleError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1 sm:items-end">
      <div className="flex items-center gap-1 sm:gap-2">
        <RuleBookActiveToggle id={book.id} isActive={isActive} onError={setToggleError} />
        <EditRuleBookButton book={book} options={options} />
        <RuleBookDeleteButton id={book.id} name={book.name} />
      </div>
      {toggleError && (
        <p role="alert" className="text-xs text-loss sm:max-w-xs sm:text-right">
          {toggleError}
        </p>
      )}
    </div>
  );
}

export function RuleBookDeleteButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const markGone = useContext(RuleBookGoneContext);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The rulebook was already gone: the dialog says so and offers Close, and
  // closing it refreshes the page so the stale rulebook disappears.
  const [gone, setGone] = useState(false);

  async function confirm() {
    setLoading(true);
    setError(null);
    const res = await mutate("/api/rulebooks", "DELETE", { id });
    setLoading(false);
    if (!res.ok) {
      setGone(!!res.gone);
      return setError(res.gone ? goneMessage(res.error) : (res.error ?? "Couldn't delete it."));
    }
    setOpen(false);
    router.refresh();
  }

  function onOpenChange(o: boolean) {
    setOpen(o);
    if (!o) {
      setError(null);
      if (gone) {
        setGone(false);
        markGone?.();
        router.refresh();
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Hover hint so the icon-only button explains itself. */}
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 text-muted-foreground hover:text-loss sm:h-7 sm:w-7"
              aria-label="Delete rulebook"
              onClick={() => setOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete rulebook</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete rulebook</DialogTitle>
          <DialogDescription>
            Delete &ldquo;{name}&rdquo; and all its rules? This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {error && <FormError message={error} />}
        <DialogFooter>
          {gone ? (
            <Button onClick={() => onOpenChange(false)}>Close</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={confirm} disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// --------------------------------------------------------------------------
// Rule create / edit dialog (type-driven config form)
// --------------------------------------------------------------------------

export interface RuleInit {
  id: string;
  name: string;
  type: RuleType;
  severity: string;
  weight: number;
  config: string; // raw JSON string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cfg = Record<string, any>;

function safeParse(json: string): Cfg {
  try {
    const v = JSON.parse(json);
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function defaultsFor(type: RuleType, existing?: Cfg): Cfg {
  const e = existing ?? {};
  const s = (v: unknown, d: string) => (v != null ? String(v) : d);
  switch (type) {
    case "time_window":
      return { start: e.start ?? "09:30", end: e.end ?? "11:30", timezone: e.timezone ?? "America/New_York" };
    case "risk_limit":
      return { maxLossPerTrade: s(e.maxLossPerTrade, ""), maxRiskPct: s(e.maxRiskPct, "") };
    case "max_trades":
      return { maxPerDay: s(e.maxPerDay, "5") };
    case "max_contracts":
      return { maxContracts: s(e.maxContracts, "3") };
    case "max_daily_loss":
      return { maxDailyLoss: s(e.maxDailyLoss, "1000") };
    case "behavioral":
      return {
        kind: e.kind ?? "revenge_trading",
        withinMinutes: s(e.withinMinutes, "5"),
        threshold: s(e.threshold, "3"),
        windowMinutes: s(e.windowMinutes, "15"),
      };
    case "indicator":
      return { requireTag: e.requireTag ?? "" };
    case "setup_validation":
      return {
        requireStrategyTag: e.requireStrategyTag ?? true,
        requireNotes: e.requireNotes ?? false,
        requireScreenshot: e.requireScreenshot ?? false,
      };
    default:
      return {};
  }
}

function buildConfig(type: RuleType, c: Cfg): Cfg {
  const num = (v: unknown) => Number(v);
  switch (type) {
    case "time_window":
      return { start: c.start, end: c.end, timezone: c.timezone };
    case "risk_limit": {
      const out: Cfg = {};
      if (c.maxLossPerTrade !== "" && c.maxLossPerTrade != null) out.maxLossPerTrade = num(c.maxLossPerTrade);
      if (c.maxRiskPct !== "" && c.maxRiskPct != null) out.maxRiskPct = num(c.maxRiskPct);
      return out;
    }
    case "max_trades":
      return { maxPerDay: num(c.maxPerDay) };
    case "max_contracts":
      return { maxContracts: num(c.maxContracts) };
    case "max_daily_loss":
      return { maxDailyLoss: num(c.maxDailyLoss) };
    case "behavioral":
      return {
        kind: c.kind,
        withinMinutes: num(c.withinMinutes),
        threshold: num(c.threshold),
        windowMinutes: num(c.windowMinutes),
      };
    case "indicator":
      return { requireTag: c.requireTag };
    case "setup_validation":
      return {
        requireStrategyTag: !!c.requireStrategyTag,
        requireNotes: !!c.requireNotes,
        requireScreenshot: !!c.requireScreenshot,
      };
    default:
      return {};
  }
}

function RuleFormDialog({
  bookId,
  rule,
  open,
  onOpenChange,
}: {
  bookId: string;
  rule?: RuleInit;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const editing = !!rule;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the server said the rule or its rulebook no longer exists;
  // closing the dialog then refreshes the page so the stale item disappears.
  const [stale, setStale] = useState(false);

  const [name, setName] = useState(rule?.name ?? "");
  const [type, setType] = useState<RuleType>(rule?.type ?? "time_window");
  const [severity, setSeverity] = useState<string>(rule?.severity ?? "medium");
  const [weight, setWeight] = useState(String(rule?.weight ?? 1));
  const [cfg, setCfg] = useState<Cfg>(() =>
    defaultsFor(rule?.type ?? "time_window", rule ? safeParse(rule.config) : undefined)
  );

  function onTypeChange(t: string) {
    const rt = t as RuleType;
    setType(rt);
    setCfg(defaultsFor(rt));
  }

  function setField(key: string, value: unknown) {
    setCfg((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const config = buildConfig(type, cfg);
    const res = editing
      ? await mutate("/api/rules", "PATCH", {
          id: rule!.id,
          name,
          type,
          severity,
          weight: Number(weight),
          config,
        })
      : await mutate("/api/rules", "POST", {
          ruleBookId: bookId,
          name,
          type,
          severity,
          weight: Number(weight),
          config,
        });
    setLoading(false);
    if (!res.ok) {
      if (res.gone) setStale(true);
      return setError(res.gone ? goneMessage(res.error) : (res.error ?? "Failed."));
    }
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setError(null);
          if (stale) {
            setStale(false);
            router.refresh();
          }
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit rule" : "Add rule"}</DialogTitle>
          <DialogDescription>
            Rules are evaluated deterministically against every trade in scope.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="r-name">Name</Label>
            <Input
              id="r-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="No trading before the open"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={type} onValueChange={onTypeChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RULE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {RULE_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Severity</Label>
              <Select value={severity} onValueChange={setSeverity}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SEVERITIES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SEVERITY_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-2xs text-muted-foreground">{adherenceCountsLabel(severity)}</p>
            </div>
          </div>

          {/* type-driven config */}
          <div className="rounded-lg border border-border bg-surface-raised p-3">
            <ConfigFields type={type} cfg={cfg} setField={setField} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="r-weight">Weight in trade grade</Label>
            <Input
              id="r-weight"
              type="number"
              min={1}
              max={100}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="1–100"
              className="w-28"
            />
            <p className="text-2xs text-muted-foreground">
              How much this rule counts in each trade&apos;s compliance score. It does not change
              Rule adherence — severity does that.
            </p>
          </div>

          {error && <FormError message={error} />}
          <DialogFooter>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save rule" : "Add rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConfigFields({
  type,
  cfg,
  setField,
}: {
  type: RuleType;
  cfg: Cfg;
  setField: (key: string, value: unknown) => void;
}) {
  switch (type) {
    case "time_window":
      return (
        <div className="grid grid-cols-3 gap-3">
          <Field label="Start">
            <Input type="time" value={cfg.start ?? ""} onChange={(e) => setField("start", e.target.value)} />
          </Field>
          <Field label="End">
            <Input type="time" value={cfg.end ?? ""} onChange={(e) => setField("end", e.target.value)} />
          </Field>
          <Field label="Timezone">
            <Select value={cfg.timezone ?? "America/New_York"} onValueChange={(v) => setField("timezone", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="America/New_York">ET (New York)</SelectItem>
                <SelectItem value="America/Chicago">CT (Chicago)</SelectItem>
                <SelectItem value="America/Denver">MT (Denver)</SelectItem>
                <SelectItem value="America/Los_Angeles">PT (Los Angeles)</SelectItem>
                <SelectItem value="UTC">UTC</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
      );
    case "risk_limit":
      return (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Max loss / trade ($)">
            <Input
              type="number"
              min={0}
              step="any"
              value={cfg.maxLossPerTrade ?? ""}
              onChange={(e) => setField("maxLossPerTrade", e.target.value)}
              placeholder="500"
            />
          </Field>
          <Field label="Max risk (% of account)">
            <Input
              type="number"
              min={0}
              step="any"
              value={cfg.maxRiskPct ?? ""}
              onChange={(e) => setField("maxRiskPct", e.target.value)}
              placeholder="1"
            />
          </Field>
        </div>
      );
    case "max_trades":
      return (
        <Field label="Max trades per day">
          <Input
            type="number"
            min={1}
            value={cfg.maxPerDay ?? ""}
            onChange={(e) => setField("maxPerDay", e.target.value)}
            placeholder="3"
          />
        </Field>
      );
    case "max_contracts":
      return (
        <Field label="Max contracts per trade">
          <Input
            type="number"
            min={1}
            step="any"
            value={cfg.maxContracts ?? ""}
            onChange={(e) => setField("maxContracts", e.target.value)}
            placeholder="2"
          />
        </Field>
      );
    case "max_daily_loss":
      return (
        <Field label="Max daily loss ($)">
          <Input
            type="number"
            min={0}
            step="any"
            value={cfg.maxDailyLoss ?? ""}
            onChange={(e) => setField("maxDailyLoss", e.target.value)}
            placeholder="1000"
          />
        </Field>
      );
    case "behavioral":
      return (
        <div className="space-y-3">
          <Field label="Behavior">
            <Select value={cfg.kind ?? "revenge_trading"} onValueChange={(v) => setField("kind", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="revenge_trading">Revenge trading</SelectItem>
                <SelectItem value="overtrading">Overtrading</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {cfg.kind === "overtrading" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Trade threshold">
                <Input
                  type="number"
                  min={1}
                  value={cfg.threshold ?? ""}
                  onChange={(e) => setField("threshold", e.target.value)}
                  placeholder="4"
                />
              </Field>
              <Field label="Window (minutes)">
                <Input
                  type="number"
                  min={1}
                  value={cfg.windowMinutes ?? ""}
                  onChange={(e) => setField("windowMinutes", e.target.value)}
                  placeholder="60"
                />
              </Field>
            </div>
          ) : (
            <Field label="Re-entry window (minutes)">
              <Input
                type="number"
                min={1}
                value={cfg.withinMinutes ?? ""}
                onChange={(e) => setField("withinMinutes", e.target.value)}
                placeholder="15"
              />
            </Field>
          )}
        </div>
      );
    case "indicator":
      return (
        <Field label="Required tag">
          <Input
            value={cfg.requireTag ?? ""}
            onChange={(e) => setField("requireTag", e.target.value)}
            placeholder="vwap_reclaim"
          />
        </Field>
      );
    case "setup_validation":
      return (
        <div className="space-y-2">
          <CheckboxRow
            label="Require strategy tag"
            checked={!!cfg.requireStrategyTag}
            onChange={(v) => setField("requireStrategyTag", v)}
          />
          <CheckboxRow
            label="Require notes"
            checked={!!cfg.requireNotes}
            onChange={(v) => setField("requireNotes", v)}
          />
          <CheckboxRow
            label="Require screenshot"
            checked={!!cfg.requireScreenshot}
            onChange={(v) => setField("requireScreenshot", v)}
          />
        </div>
      );
    default:
      return null;
  }
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-2xs uppercase tracking-wide text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function CheckboxRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-border bg-surface accent-primary"
      />
      {label}
    </label>
  );
}

function FormError({ message }: { message: string }) {
  return (
    <p className="rounded-md border border-loss/30 bg-loss-muted px-3 py-2 text-sm text-loss">
      {message}
    </p>
  );
}

// --------------------------------------------------------------------------
// Per-book "Add rule" button
// --------------------------------------------------------------------------

export function AddRuleButton({
  bookId,
  disabled = false,
  limitLabel,
}: {
  bookId: string;
  disabled?: boolean;
  /** Shown beside the button when the plan's rule cap is reached. */
  limitLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  // A fresh key on every open gives a blank form; the dialog itself stays
  // mounted on close (see RuleRowActions for why).
  const [formKey, setFormKey] = useState(0);
  return (
    <>
      {disabled && limitLabel && (
        <p className="mr-3 text-2xs text-muted-foreground">{limitLabel}</p>
      )}
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => {
          setFormKey((k) => k + 1);
          setOpen(true);
        }}
      >
        <Plus className="h-4 w-4" /> Add rule
      </Button>
      <RuleFormDialog key={formKey} bookId={bookId} open={open} onOpenChange={setOpen} />
    </>
  );
}

// --------------------------------------------------------------------------
// Per-row edit / delete
// --------------------------------------------------------------------------

export function RuleRowActions({ bookId, rule }: { bookId: string; rule: RuleInit }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [editKey, setEditKey] = useState(0);
  const [delOpen, setDelOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [delError, setDelError] = useState<string | null>(null);
  // The rule was already gone: the dialog says so and offers Close, and
  // closing it refreshes the page so the stale rule disappears.
  const [gone, setGone] = useState(false);

  async function confirmDelete() {
    setLoading(true);
    setDelError(null);
    const res = await mutate("/api/rules", "DELETE", { id: rule.id });
    setLoading(false);
    if (!res.ok) {
      setGone(!!res.gone);
      return setDelError(res.gone ? goneMessage(res.error) : (res.error ?? "Couldn't delete it."));
    }
    setDelOpen(false);
    router.refresh();
  }

  function onDelOpenChange(o: boolean) {
    setDelOpen(o);
    if (!o) {
      setDelError(null);
      if (gone) {
        setGone(false);
        router.refresh();
      }
    }
  }

  return (
    <div className="flex items-center gap-0.5">
      {/* Hover hints so the icon-only buttons explain themselves. */}
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 text-muted-foreground hover:text-foreground sm:h-7 sm:w-7"
              aria-label="Edit rule"
              onClick={() => {
                setEditKey((k) => k + 1);
                setEditOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Edit rule</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 text-muted-foreground hover:text-loss sm:h-7 sm:w-7"
              aria-label="Delete rule"
              onClick={() => setDelOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete rule</TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {/* Kept mounted (it animates closed, like the rulebook dialog) and given
          a fresh key on each open so the form starts from the saved rule.
          Unmounting it in the same moment as router.refresh() made the
          production build drop that refresh: the edited row and Rule
          adherence stayed stale until a reload. */}
      <RuleFormDialog
        key={editKey}
        bookId={bookId}
        rule={rule}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <Dialog open={delOpen} onOpenChange={onDelOpenChange}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete rule</DialogTitle>
            <DialogDescription>
              Delete &ldquo;{rule.name}&rdquo;? Its evaluation history will be removed.
            </DialogDescription>
          </DialogHeader>
          {delError && <FormError message={delError} />}
          <DialogFooter>
            {gone ? (
              <Button onClick={() => onDelOpenChange(false)}>Close</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => onDelOpenChange(false)} disabled={loading}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={confirmDelete} disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Delete
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
