// Shared contact-field validation — used by BOTH the forms (client) and the API
// routes (server), so what the browser refuses the server refuses too.
//
// Deliberately shape-only: we never keep a list of allowed email providers
// (traders use their own domains), we only insist an address could actually
// exist — something before the @, a domain, and a dot-ending suffix.
//
// This module must stay free of server-only imports so client components can
// use it; the routes wrap it in zod (see src/app/api/auth/*).

/** name@domain.tld — no spaces, no @ in the parts, at least one dot in the domain. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

/** Example values shown as greyed-out placeholders. TradeOS is international. */
export const NAME_EXAMPLE = "John Doe";
export const EMAIL_EXAMPLE = "JohnDoe@gmail.com";

/** The one plain-English email message, shown on the field in every form. */
/** Import of a file that has no trade rows at all (not a broker CSV). */
export const NOT_A_CSV_ERROR =
  "This file doesn't look like a broker CSV. We couldn't find any trade rows.";
/** Password rules, shared by sign-up and password reset so they can never drift apart. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;
export const PASSWORD_SHORT_ERROR = `Password must be at least ${PASSWORD_MIN} characters.`;
export const PASSWORD_LONG_ERROR = "Password is too long.";
/** Sign-up with an address that already has an account. */
export const EMAIL_TAKEN_ERROR = "That email already has an account. Sign in instead.";
export const EMAIL_ERROR =`Please enter a real email address, like ${EMAIL_EXAMPLE}.`;

/**
 * True when the text could be a real email address. Trims first, caps the
 * length at the 254-character limit real addresses have.
 */
export function isPossibleEmail(value: string): boolean {
  const v = value.trim();
  if (!v || v.length > 254) return false;
  return EMAIL_SHAPE.test(v);
}

/** Plain-English message shown when a trade's exit is before its entry. */
export const TRADE_TIME_ORDER_ERROR = "Exit time can't be before entry time.";

/**
 * True when a trade's exit time doesn't come before its entry time. An open
 * trade (no exit yet) always passes. Shared by the manual trade-create route
 * and the CSV import path so both reject the same impossible trade.
 */
export function isValidTradeTimeOrder(
  entryTime: Date,
  exitTime: Date | null | undefined
): boolean {
  if (exitTime == null) return true;
  return exitTime >= entryTime;
}

/** Plain-English message shown when a trade is dated in the future. */
export const TRADE_FUTURE_ERROR = "A trade can't be dated in the future. Check the entry and exit times.";

/**
 * How far ahead of the server clock a trade time may sit and still count as
 * "now". The manual form and many broker CSVs send clock times without a zone,
 * which the server reads as UTC — so a trade placed a moment ago east of UTC
 * (up to UTC+14) can look up to 14 hours ahead. One day of slack covers every
 * zone while still refusing the real mistakes (a 2030 typo, next month).
 */
export const TRADE_FUTURE_SLACK_MS = 24 * 60 * 60 * 1000;

/**
 * True when neither the entry nor the exit is later than now (plus the slack
 * above). Shared by the manual trade-create route and the CSV import path so a
 * future-dated trade can never reach the stats.
 */
export function isNotFutureTrade(
  entryTime: Date,
  exitTime: Date | null | undefined,
  now: Date = new Date()
): boolean {
  const limit = now.getTime() + TRADE_FUTURE_SLACK_MS;
  if (entryTime.getTime() > limit) return false;
  if (exitTime != null && exitTime.getTime() > limit) return false;
  return true;
}
