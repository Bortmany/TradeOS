/**
 * Phone and laptop navigation can't drift apart: both are built from the one
 * list in `src/components/layout/nav-items.ts`. Backtesting was once on the
 * laptop sidebar but nowhere on a phone — this pins that every laptop page is
 * reachable on a phone, and every app page is on that list.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  NAV_DESTINATIONS,
  PHONE_BAR,
  PHONE_MORE,
  SIDEBAR_TRADING,
  SIDEBAR_WORKSPACE,
} from "@/components/layout/nav-items";

const ROOT = join(__dirname, "..");
const APP = join(ROOT, "src/app/(app)");

describe("phone and laptop navigation", () => {
  it("every laptop sidebar page is on the phone bar or in More", () => {
    const phone = new Set([...PHONE_BAR, ...PHONE_MORE].map((d) => d.href));
    const missing = [...SIDEBAR_TRADING, ...SIDEBAR_WORKSPACE]
      .map((d) => d.href)
      .filter((href) => !phone.has(href));
    expect(missing).toEqual([]);
  });

  it("Backtesting is in the phone More menu", () => {
    expect(PHONE_MORE.map((d) => d.href)).toContain("/backtest");
  });

  it("the phone bar keeps five tabs (plus More)", () => {
    expect(PHONE_BAR.map((d) => d.href)).toEqual([
      "/dashboard",
      "/journal",
      "/analytics",
      "/rules",
      "/prop",
    ]);
  });

  it("every app page folder is a navigation destination", () => {
    const pages = readdirSync(APP)
      .filter((name) => statSync(join(APP, name)).isDirectory())
      .filter((name) => existsSync(join(APP, name, "page.tsx")))
      .map((name) => `/${name}`);
    if (existsSync(join(APP, "settings/billing/page.tsx"))) pages.push("/settings/billing");
    const known = new Set(NAV_DESTINATIONS.map((d) => d.href));
    expect(pages.filter((p) => !known.has(p))).toEqual([]);
  });

  it("no destination is listed twice", () => {
    const hrefs = NAV_DESTINATIONS.map((d) => d.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("the sidebar and the phone bar read the shared list, not their own copies", () => {
    for (const file of ["sidebar.tsx", "mobile-nav.tsx"]) {
      const src = readFileSync(join(ROOT, "src/components/layout", file), "utf8");
      expect(src).toContain('from "./nav-items"');
      // No page address is typed out in either file any more.
      expect(src).not.toMatch(/href: "\/(dashboard|journal|backtest|checklist)"/);
    }
  });
});
