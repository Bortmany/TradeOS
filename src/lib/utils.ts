import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --------------------------------------------------------------------------
// Formatting — used everywhere numbers are shown. Consistent, locale-aware,
// and biased toward the dense "trading terminal" presentation.
// --------------------------------------------------------------------------

export function formatCurrency(
  value: number,
  opts: { compact?: boolean; sign?: boolean } = {}
): string {
  const { compact = false, sign = false } = opts;
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 2,
    minimumFractionDigits: compact ? 0 : 2,
  });
  // Anything that rounds to zero at the shown precision (including -0 and
  // -0.004) prints as "$0.00", never "-$0.00".
  const shownDigits = compact ? 1 : 2;
  if (Number.isFinite(value) && Math.abs(value) < 0.5 / 10 ** shownDigits) value = 0;
  const formatted = formatter.format(value);
  if (sign && value > 0) return `+${formatted}`;
  return formatted;
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatSignedPercent(value: number, digits = 1): string {
  const pct = (value * 100).toFixed(digits);
  return value > 0 ? `+${pct}%` : `${pct}%`;
}

// Semantic color class for a P&L value. Returns tailwind text color tokens.
export function pnlColor(value: number): string {
  if (value > 0) return "text-profit";
  if (value < 0) return "text-loss";
  return "text-muted-foreground";
}

export function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-warning";
  return "text-loss";
}

export function formatDuration(minutes: number): string {
  if (!isFinite(minutes) || minutes <= 0) return "—";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// --------------------------------------------------------------------------
// Time zones — DISPLAY ONLY.
//
// Grading (rule engine, discipline score, report day boundaries) always runs on
// the New York clock and never reads anything here. These helpers only decide
// how an instant is PRINTED: in the zone the trader saved in Settings, with a
// short label after every time ("9:45 AM ET", "5:45 PM GST").
//
// The output is assembled from Intl parts by hand (never `toLocaleString`) so it
// is identical on the server and in any browser, whatever the machine's own
// zone, locale or ICU version — that keeps server and browser renders equal.
// --------------------------------------------------------------------------

export const DEFAULT_TIME_ZONE = "America/New_York";

/** Non-breaking space: "9:45 AM ET" never splits across two lines. */
const NBSP = " ";

interface ZoneLabel {
  /** City name shown in the Settings picker. */
  city: string;
  /** Label in standard time (or all year for zones with one label). */
  std: string;
  /** Label while daylight saving is in force, when it differs. */
  dst?: string;
}

/**
 * The fixed label table. Same on every machine, so labels never depend on the
 * browser's own abbreviations (which print "GMT+4" for Muscat and "EDT" for
 * New York). US zones always print one label (ET, not EST/EDT) to match the
 * "ET" the rule verdicts use.
 */
export const TIME_ZONE_LABELS: Readonly<Record<string, ZoneLabel>> = {
  "America/New_York": { city: "New York", std: "ET" },
  "America/Chicago": { city: "Chicago", std: "CT" },
  "America/Denver": { city: "Denver", std: "MT" },
  "America/Los_Angeles": { city: "Los Angeles", std: "PT" },
  UTC: { city: "UTC", std: "UTC" },
  "Europe/London": { city: "London", std: "GMT", dst: "BST" },
  "Europe/Berlin": { city: "Berlin", std: "CET", dst: "CEST" },
  "Asia/Muscat": { city: "Muscat", std: "GST" },
  "Asia/Tokyo": { city: "Tokyo", std: "JST" },
  "Asia/Singapore": { city: "Singapore", std: "SGT" },
  "Australia/Sydney": { city: "Sydney", std: "AEST", dst: "AEDT" },
};

/** Zones offered in the Settings picker, in display order. */
export const TIME_ZONE_OPTIONS: readonly string[] = Object.keys(TIME_ZONE_LABELS);

/** "New York (ET)", "London (GMT/BST)", "Muscat (GST)". Unknown zones read as themselves. */
export function timeZoneOptionLabel(zone: string): string {
  const entry = TIME_ZONE_LABELS[zone];
  if (!entry) return zone.replace(/_/g, " ");
  return `${entry.city} (${entry.dst ? `${entry.std}/${entry.dst}` : entry.std})`;
}

let supportedZones: Set<string> | null = null;
function intlSupportedZones(): Set<string> {
  if (supportedZones) return supportedZones;
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    supportedZones = new Set(intl.supportedValuesOf ? intl.supportedValuesOf("timeZone") : []);
  } catch {
    supportedZones = new Set();
  }
  return supportedZones;
}

/** Shown when a save carries a zone that isn't on the allowed list. */
export const TIME_ZONE_ERROR = "That time zone isn't recognised. Pick one from the list.";

/**
 * The zones a trader may SAVE: exactly the fixed list in TIME_ZONE_LABELS (the
 * same list the picker shows). A zone already saved from before is still
 * DISPLAYED (resolveTimeZone keeps any real zone) but can't be newly chosen.
 * Used by the profile route.
 */
export function isAllowedTimeZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || zone.length === 0 || zone.length > 64) return false;
  return Object.prototype.hasOwnProperty.call(TIME_ZONE_LABELS, zone);
}

/**
 * Turn a stored zone string into one that is safe to print with. Unknown,
 * empty or malformed values fall back to New York. Never throws.
 */
export function resolveTimeZone(zone: unknown): string {
  if (typeof zone !== "string" || zone.length === 0 || zone.length > 64) return DEFAULT_TIME_ZONE;
  if (Object.prototype.hasOwnProperty.call(TIME_ZONE_LABELS, zone)) return zone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function zoneParts(date: Date, zone: string): Record<string, string> {
  let f = partsFormatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "short",
      day: "numeric",
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    partsFormatters.set(zone, f);
  }
  const out: Record<string, string> = {};
  for (const p of f.formatToParts(date)) out[p.type] = p.value;
  return out;
}

/** Minutes the zone is ahead of UTC at this instant (e.g. +240 for Muscat). */
function zoneOffsetMinutes(date: Date, zone: string): number {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  });
  const v: Record<string, number> = {};
  for (const p of f.formatToParts(date)) if (p.type !== "literal") v[p.type] = Number(p.value);
  const asUtc = Date.UTC(v.year, v.month - 1, v.day, v.hour % 24, v.minute, v.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/**
 * The short label printed after a time in `zone` at this instant: the fixed
 * table first (GMT vs BST picked by whether daylight saving is in force at that
 * instant), then a hand-built "UTC+5"-style offset for zones outside the table.
 */
export function timeZoneLabel(zone: string, at: Date): string {
  const tz = resolveTimeZone(zone);
  const entry = TIME_ZONE_LABELS[tz];
  if (entry) {
    if (!entry.dst) return entry.std;
    const year = Number(zoneParts(at, tz).year);
    const jan = zoneOffsetMinutes(new Date(Date.UTC(year, 0, 1)), tz);
    const jul = zoneOffsetMinutes(new Date(Date.UTC(year, 6, 1)), tz);
    return zoneOffsetMinutes(at, tz) > Math.min(jan, jul) ? entry.dst : entry.std;
  }
  // Not in the table: print a hand-built offset ("UTC+5", "UTC+5:30"). The
  // runtime's own short name ("GMT+5", "CST") can differ between server and
  // browser, which would cause a hydration mismatch.
  try {
    const mins = zoneOffsetMinutes(at, tz);
    const sign = mins < 0 ? "-" : "+";
    const abs = Math.abs(mins);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `UTC${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
  } catch {
    return tz;
  }
}

/** A wall-clock reading with no zone: "2026-11-19T10:00" (seconds optional). */
const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?$/;

/**
 * Turn a wall-clock reading in `zone` ("2026-11-19T10:00" in New York) into the
 * real instant. Works the same on every machine — the computer's own zone is
 * never consulted — and follows daylight saving: a time that doesn't exist on
 * the clock (the spring-forward hour) moves forward by the gap, and a time that
 * happens twice (the fall-back hour) takes the first one. Returns null for a
 * malformed or impossible reading ("2026-02-30T10:00", "25:00").
 */
export function zonedWallTimeToUtc(wall: string, zone: string): Date | null {
  const r = resolveWallTime(wall, zone);
  return r ? r.instant : null;
}

/**
 * True when a wall-clock reading never shows on the clock in `zone` that day —
 * the hour skipped when the clocks go forward ("2026-03-08T02:30" in New
 * York). Manual trade entry refuses such a time with its own message instead
 * of quietly moving it. False for a normal, doubled or malformed reading.
 */
export function isSkippedWallTime(wall: string, zone: string): boolean {
  return resolveWallTime(wall, zone)?.skipped ?? false;
}

function resolveWallTime(wall: string, zone: string): { instant: Date; skipped: boolean } | null {
  const m = WALL_CLOCK.exec(wall);
  if (!m) return null;
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? "0"].map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return null;
  const naive = Date.UTC(y, mo - 1, d, h, mi, se);
  const check = new Date(naive);
  if (check.getUTCDate() !== d || check.getUTCMonth() !== mo - 1) return null;
  const tz = resolveTimeZone(zone);
  // The offsets in force a day either side cover any daylight-saving change
  // near this reading. Keep the candidates that read back as the typed time.
  const DAY = 86_400_000;
  const before = zoneOffsetMinutes(new Date(naive - DAY), tz);
  const after = zoneOffsetMinutes(new Date(naive + DAY), tz);
  const valid = [naive - before * 60000, naive - after * 60000].filter(
    (c) => c + zoneOffsetMinutes(new Date(c), tz) * 60000 === naive
  );
  // Fall-back overlap: two real readings — take the first time the clock showed
  // it. Spring-forward gap: none — use the pre-change offset, which lands the
  // same distance past the gap ("2:30" becomes "3:30").
  return {
    instant: new Date(valid.length > 0 ? Math.min(...valid) : naive - before * 60000),
    skipped: valid.length === 0,
  };
}

/**
 * A trade time typed into a form. A reading with no zone ("2026-11-19T10:00",
 * what a datetime-local box sends) is read in the trader's zone from Settings;
 * a full timestamp that carries its own zone ("…Z", "…+04:00") is kept as that
 * exact instant. Null when the text isn't a usable time.
 */
export function parseTradeTimeInput(value: string, zone: string): Date | null {
  const v = value.trim();
  if (WALL_CLOCK.test(v)) return zonedWallTimeToUtc(v, zone);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** A "YYYY-MM-DD" day key (optionally with the old "T12:00:00" noon suffix). */
const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})(?:T12:00:00)?$/;

export type DateStyle = "medium" | "short" | "weekday";

function toDate(d: Date | string): Date {
  return typeof d === "string" ? new Date(d) : d;
}

function dateFromParts(p: Record<string, string>, style: DateStyle): string {
  if (style === "short") return `${p.month} ${p.day}`;
  if (style === "weekday") return `${p.weekday}, ${p.month} ${p.day}`;
  return `${p.month} ${p.day}, ${p.year}`;
}

/**
 * "Sep 15, 9:45 AM ET" (or "Sep 15, 2026, 9:45 AM ET" with `withYear`) — an instant printed in the trader's zone with its
 * label. `timeZone` is required: nothing ever falls back to the machine zone.
 */
export function formatDateTime(
  d: Date | string,
  timeZone: string,
  opts: { withYear?: boolean } = {}
): string {
  const date = toDate(d);
  if (isNaN(date.getTime())) return "—";
  const tz = resolveTimeZone(timeZone);
  const p = zoneParts(date, tz);
  // `withYear` → "Sep 15, 2026, 9:45 AM ET": used where trades from different
  // years sit side by side (the journal), so an old or mistyped year is visible.
  const day = opts.withYear ? `${p.month} ${p.day}, ${p.year}` : `${p.month} ${p.day}`;
  return `${day}, ${p.hour}:${p.minute}${NBSP}${p.dayPeriod}${NBSP}${timeZoneLabel(tz, date)}`;
}

/** "9:45 AM ET" — just the time of day, in the trader's zone, with its label. */
export function formatTime(d: Date | string, timeZone: string): string {
  const date = toDate(d);
  if (isNaN(date.getTime())) return "—";
  const tz = resolveTimeZone(timeZone);
  const p = zoneParts(date, tz);
  return `${p.hour}:${p.minute}${NBSP}${p.dayPeriod}${NBSP}${timeZoneLabel(tz, date)}`;
}

/**
 * A New York calendar-day key ("2026-06-15") printed as that calendar date —
 * never converted into any zone, so it can't slide to the day before or after.
 */
export function formatDayKey(key: string, style: DateStyle = "medium"): string {
  const m = DAY_KEY.exec(key);
  if (!m) return "—";
  const noonUtc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return dateFromParts(zoneParts(noonUtc, "UTC"), style);
}

/**
 * The calendar date of an instant in the trader's zone ("Sep 15, 2026"). Dates
 * carry no zone label. A day-key string ("2026-06-15") is printed as that exact
 * calendar day and never shifted (see formatDayKey).
 */
export function formatDate(d: Date | string, timeZone: string, style: DateStyle = "medium"): string {
  if (typeof d === "string" && DAY_KEY.test(d)) return formatDayKey(d, style);
  const date = toDate(d);
  if (isNaN(date.getTime())) return "—";
  return dateFromParts(zoneParts(date, resolveTimeZone(timeZone)), style);
}

/**
 * "Sep 9 – Sep 15 ET": a range of calendar days in `timeZone` with the label
 * once at the end.
 */
export function formatDateRange(from: Date, to: Date, timeZone: string): string {
  const tz = resolveTimeZone(timeZone);
  return `${formatDate(from, tz, "short")} – ${formatDate(to, tz, "short")}${NBSP}${timeZoneLabel(tz, to)}`;
}

// Split a comma-separated tag string into an array of clean tokens.
export function parseTags(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * How a symbol, tag or name may wrap. Ordinary words never break mid-word
 * ("EURUSD", "greedy"); only a single unbroken word longer than LONG_WORD
 * characters (e.g. a 40-character symbol) may break anywhere, so it can't
 * widen the page. Returns a Tailwind class.
 */
export const LONG_WORD = 16;
export function wrapClass(text: string): string {
  return text.split(/\s+/).some((w) => w.length > LONG_WORD)
    ? "[overflow-wrap:anywhere]"
    : "break-words";
}

/**
 * Date style for a chart's time axis: "Nov 20" while every point sits in one
 * calendar year (in the trader's zone), "Nov 20, 2026" once the range crosses
 * a year, so "Nov 26 → Jan 15" can never hide which January it is.
 */
export function axisDateStyle(times: Date[], timeZone: string): DateStyle {
  if (times.length < 2) return "short";
  const tz = resolveTimeZone(timeZone);
  const first = zoneParts(times[0], tz).year;
  return times.some((t) => zoneParts(t, tz).year !== first) ? "medium" : "short";
}
