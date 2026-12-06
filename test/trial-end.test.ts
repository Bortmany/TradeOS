// A free trial ENDS. Before this test file existed nothing ever ended a trial:
// a free account kept Pro access for ever and the top bar said "Trial ends
// today" indefinitely. These tests pin the rule in src/lib/billing/plans.ts:
//  - a free trial lasts to the end of its last day in UTC (TRIAL_TIME_ZONE);
//  - after that a free account gets Starter access, everywhere access is decided;
//  - a PAID account is never affected by trial dates.

import { describe, it, expect } from "vitest";
import {
  TRIAL_TIME_ZONE,
  effectivePlan,
  formatTrialDate,
  freeTrialState,
  hasFeature,
  trialAccessEndsAt,
  trialEndsSoonLabel,
  withinLimit,
} from "@/lib/billing/plans";
import { coachingDailyCapFor } from "@/lib/ai/limits";

// The trial's recorded end: 21 Nov 2026, 15:30 UTC (sign-up time + 14 days).
const END = new Date("2026-11-21T15:30:00.000Z");
const freeTrial = { plan: "free", billingStatus: "trialing", trialEndsAt: END };
const at = (iso: string) => new Date(iso);

describe("the trial clock is UTC and lasts to the end of the last day", () => {
  it("names UTC as the one trial time zone", () => {
    expect(TRIAL_TIME_ZONE).toBe("UTC");
  });

  it("access stops at 00:00 UTC on the day after the end date", () => {
    expect(trialAccessEndsAt(END).toISOString()).toBe("2026-11-22T00:00:00.000Z");
  });

  it("prints the end date in UTC, whatever the server's own zone", () => {
    expect(formatTrialDate(at("2026-11-21T23:59:00.000Z"))).toBe("21 Nov 2026");
  });
});

describe("a free account BEFORE its trial ends", () => {
  it("has Pro access and counts whole UTC days left", () => {
    const now = at("2026-11-16T09:00:00.000Z");
    expect(effectivePlan(freeTrial, now)).toBe("pro");
    expect(hasFeature(freeTrial, "backtesting", now)).toBe(true);
    expect(freeTrialState(freeTrial, now)).toMatchObject({ kind: "active", daysLeft: 5 });
  });

  it("says 1 day left the day before", () => {
    expect(freeTrialState(freeTrial, at("2026-11-20T23:59:59.000Z"))).toMatchObject({ kind: "active", daysLeft: 1 });
  });
});

describe("a free account ON its last day", () => {
  it("keeps Pro all day, even after the exact recorded time, with 0 days left (\"ends today\")", () => {
    for (const iso of ["2026-11-21T00:00:00.000Z", "2026-11-21T15:30:00.000Z", "2026-11-21T23:59:59.999Z"]) {
      const now = at(iso);
      expect(effectivePlan(freeTrial, now), iso).toBe("pro");
      expect(freeTrialState(freeTrial, now), iso).toMatchObject({ kind: "active", daysLeft: 0 });
    }
  });
});

describe("a free account AFTER its trial ends", () => {
  const now = at("2026-11-22T00:00:00.000Z"); // the first instant after the last day

  it("gets Starter access and the trial reads as ended on its end date", () => {
    expect(effectivePlan(freeTrial, now)).toBe("free");
    expect(freeTrialState(freeTrial, now)).toEqual({ kind: "ended", endedOn: END });
  });

  it("every Pro gate closes: backtests, prop tracker, extra accounts, rulebooks, rules", () => {
    expect(hasFeature(freeTrial, "backtesting", now)).toBe(false);
    expect(hasFeature(freeTrial, "propFirmModule", now)).toBe(false);
    expect(withinLimit(freeTrial, "maxAccounts", 1, now)).toBe(false);
    expect(withinLimit(freeTrial, "maxRuleBooks", 1, now)).toBe(false);
    expect(withinLimit(freeTrial, "maxRules", 3, now)).toBe(false);
  });

  it("but Starter's own allowance stays open", () => {
    expect(hasFeature(freeTrial, "ruleEngine", now)).toBe(true);
    expect(withinLimit(freeTrial, "maxAccounts", 0, now)).toBe(true);
    expect(withinLimit(freeTrial, "maxRules", 2, now)).toBe(true);
  });

  it("the AI coach falls to Starter's daily cap", () => {
    expect(coachingDailyCapFor(freeTrial, at("2026-11-21T12:00:00.000Z"))).toBe(10);
    expect(coachingDailyCapFor(freeTrial, now)).toBe(3);
  });

  it("weeks later it is still ended — nothing quietly restarts it", () => {
    expect(effectivePlan(freeTrial, at("2027-03-01T12:00:00.000Z"))).toBe("free");
  });

  it("a free trial with no recorded end date counts as ended", () => {
    const noDate = { plan: "free", billingStatus: "trialing", trialEndsAt: null };
    expect(effectivePlan(noDate, now)).toBe("free");
    expect(freeTrialState(noDate, now)).toEqual({ kind: "ended", endedOn: null });
  });

  it("reads an end date that arrives as text (a serialised date) the same way", () => {
    const asText = { ...freeTrial, trialEndsAt: END.toISOString() };
    expect(effectivePlan(asText, now)).toBe("free");
    expect(effectivePlan(asText, at("2026-11-21T20:00:00.000Z"))).toBe("pro");
  });
});

describe("a PAID account is unaffected by trial dates", () => {
  const long = at("2027-06-01T00:00:00.000Z"); // months after any trial date

  it("Pro or Elite on a provider trial keeps its plan after the trial date", () => {
    expect(effectivePlan({ plan: "pro", billingStatus: "trialing", trialEndsAt: END }, long)).toBe("pro");
    expect(effectivePlan({ plan: "elite", billingStatus: "trialing", trialEndsAt: END }, long)).toBe("elite");
    expect(hasFeature({ plan: "pro", billingStatus: "trialing", trialEndsAt: END }, "backtesting", long)).toBe(true);
  });

  it("an active Pro account with an old trial date keeps Pro", () => {
    expect(effectivePlan({ plan: "pro", billingStatus: "active", trialEndsAt: END }, long)).toBe("pro");
  });

  it("a paid account never shows a free-trial countdown, during or after the dates", () => {
    for (const now of [at("2026-11-16T09:00:00.000Z"), long]) {
      expect(freeTrialState({ plan: "pro", billingStatus: "trialing", trialEndsAt: END }, now)).toEqual({ kind: "none" });
    }
  });

  it("a canceled Pro still falls to Starter (unchanged rule)", () => {
    expect(effectivePlan({ plan: "pro", billingStatus: "canceled", trialEndsAt: null }, long)).toBe("free");
  });
});

describe("the last-day label gives the stop time in the trader's own zone", () => {
  // Access stops 00:00 UTC on 22 Nov = 04:00 in Muscat, 19:00 (21 Nov) in New York.
  it("Muscat, during the day: today at 04:00 would be wrong — it is tomorrow at 04:00", () => {
    expect(trialEndsSoonLabel(END, "Asia/Muscat", at("2026-11-21T10:00:00Z"))).toBe(
      "Trial ends tomorrow at 04:00"
    );
  });
  it("Muscat, after local midnight (still 21 Nov in UTC): today at 04:00", () => {
    expect(trialEndsSoonLabel(END, "Asia/Muscat", at("2026-11-21T21:00:00Z"))).toBe(
      "Trial ends today at 04:00"
    );
  });
  it("New York: today at 19:00", () => {
    expect(trialEndsSoonLabel(END, "America/New_York", at("2026-11-21T12:00:00Z"))).toBe(
      "Trial ends today at 19:00"
    );
  });
  it("UTC: tomorrow at 00:00", () => {
    expect(trialEndsSoonLabel(END, "UTC", at("2026-11-21T12:00:00Z"))).toBe(
      "Trial ends tomorrow at 00:00"
    );
  });
});
