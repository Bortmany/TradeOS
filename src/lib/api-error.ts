// TradeOS — one place that turns a thrown error into a safe API response.
//
// Why this exists: several route handlers used to fall back to `err.message`
// in their catch block. For a validation slip (e.g. an Infinity price) Prisma
// throws an error whose message includes internal ids and the failing payload —
// echoing that straight back leaks data the caller should never see. Every
// object route now funnels its catch through here, so the client only ever gets
// a short, plain-English message and the raw error stays on the server.

import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";

interface ApiErrorOptions {
  // Plain-English hint to show when the input failed validation. Defaults to a
  // generic "check your details" so a route can stay terse.
  validationMessage?: string;
  // Plain-English names for the fields a route validates ({ quantity:
  // "Quantity" }). When given, a validation failure on one of these fields is
  // answered with a message that names the field and the problem ("Quantity
  // must be more than 0.") plus `field`, so the form can show it next to the
  // box. Fields not listed fall back to `validationMessage`.
  fieldLabels?: Record<string, string>;
}

function formatLimit(n: number | bigint): string {
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 8 });
}

/**
 * One zod issue → one plain-English sentence naming the field. Never quotes the
 * submitted value. Our own `.refine` messages (code "custom") are already plain
 * English and are used as written.
 */
export function describeZodIssue(issue: z.ZodIssue, label: string): string {
  switch (issue.code) {
    case "custom":
      return issue.message;
    case "too_small": {
      if (issue.type === "string") {
        return Number(issue.minimum) <= 1
          ? `${label} can't be empty.`
          : `${label} needs at least ${formatLimit(issue.minimum)} characters.`;
      }
      if (issue.type === "number" || issue.type === "bigint") {
        if (Number(issue.minimum) === 0 && issue.inclusive) return `${label} can't be negative.`;
        return issue.inclusive
          ? `${label} must be ${formatLimit(issue.minimum)} or more.`
          : `${label} must be more than ${formatLimit(issue.minimum)}.`;
      }
      return `${label} is too short.`;
    }
    case "too_big": {
      if (issue.type === "string") {
        return `${label} can be at most ${formatLimit(issue.maximum)} characters.`;
      }
      if (issue.type === "number" || issue.type === "bigint") {
        return issue.inclusive
          ? `${label} can't be more than ${formatLimit(issue.maximum)}.`
          : `${label} must be less than ${formatLimit(issue.maximum)}.`;
      }
      return `${label} is too long.`;
    }
    case "invalid_type":
      if (issue.received === "undefined" || issue.received === "null") return `${label} is required.`;
      if (issue.expected === "number" || issue.received === "nan") return `${label} must be a number.`;
      return `${label} isn't valid.`;
    case "invalid_date":
      return `${label} isn't a valid date and time.`;
    case "not_finite":
      return `${label} must be a real number.`;
    case "invalid_enum_value":
      return `${label} isn't one of the allowed choices.`;
    default:
      return `${label} isn't valid.`;
  }
}

/** The first issue on a labelled field, as { field, message } — or null. */
export function firstFieldIssue(
  err: z.ZodError,
  fieldLabels: Record<string, string>
): { field: string; message: string } | null {
  for (const issue of err.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && Object.prototype.hasOwnProperty.call(fieldLabels, key)) {
      return { field: key, message: describeZodIssue(issue, fieldLabels[key]) };
    }
  }
  return null;
}

// Map any thrown value to the repo's standard `{ ok, error }` response shape
// with a sensible status code, never leaking the raw error text.
export function apiErrorResponse(
  err: unknown,
  opts: ApiErrorOptions = {}
): NextResponse {
  const validationMessage =
    opts.validationMessage ?? "Please check the details you entered.";

  // A malformed or empty request body: `await req.json()` throws a SyntaxError
  // ("Unexpected end of JSON input" / "Unexpected token …"). Left unhandled it
  // falls through to an unhelpful 500 — return a clean 400 instead. Its message
  // never quotes user data, but we replace it with a plain-English one anyway.
  if (err instanceof SyntaxError) {
    return NextResponse.json(
      { ok: false, error: "The request body was not valid JSON." },
      { status: 400 }
    );
  }

  // Input validation — safe to surface a plain-English hint.
  if (err instanceof z.ZodError) {
    const named = opts.fieldLabels ? firstFieldIssue(err, opts.fieldLabels) : null;
    if (named) {
      return NextResponse.json(
        { ok: false, error: named.message, field: named.field },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { ok: false, error: validationMessage },
      { status: 400 }
    );
  }

  // A Prisma *validation* error means the data we tried to write was malformed
  // (a non-finite number, a bad type). Its message can quote the payload, so we
  // replace it with the generic validation hint.
  if (err instanceof Prisma.PrismaClientValidationError) {
    return NextResponse.json(
      { ok: false, error: validationMessage },
      { status: 400 }
    );
  }

  // Known Prisma request errors carry a stable code — translate the few that
  // map to a clean client outcome, and never expose the raw message.
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case "P2025": // the row to update/delete was already gone (e.g. a race)
        return NextResponse.json(
          { ok: false, error: "That item could not be found." },
          { status: 404 }
        );
      case "P2002": // unique constraint — the item already exists
        return NextResponse.json(
          { ok: false, error: "That item already exists." },
          { status: 409 }
        );
      case "P2003": // foreign-key constraint — a referenced item is missing
        return NextResponse.json(
          { ok: false, error: validationMessage },
          { status: 400 }
        );
      default:
        return NextResponse.json(
          { ok: false, error: "Something went wrong. Please try again." },
          { status: 400 }
        );
    }
  }

  // Anything else is unexpected — log it for the server operator, return a
  // generic message. We deliberately do NOT echo err.message to the client.
  console.error("Unhandled API error:", err);
  return NextResponse.json(
    { ok: false, error: "Something went wrong. Please try again." },
    { status: 500 }
  );
}
