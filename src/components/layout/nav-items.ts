import type { ComponentType } from "react";
import {
  LayoutDashboard,
  BookOpen,
  BarChart3,
  FlaskConical,
  ShieldCheck,
  Wallet,
  Trophy,
  FileText,
  Settings,
  CreditCard,
  Upload,
  ListChecks,
  Calculator,
  Sparkles,
} from "lucide-react";

/**
 * Every page a signed-in trader can navigate to — the ONE list both the laptop
 * sidebar and the phone bar / "More" menu are built from, so a page can never
 * be on one and missing from the other (pinned by `test/nav-destinations.test.ts`).
 *
 * - `sidebar`: which sidebar section lists it (`null` = reached on a laptop some
 *   other way — Billing is the sidebar's "Upgrade your edge" card).
 * - `phone`: `"bar"` = one of the five bottom-bar tabs, `"more"` = a row in More.
 * - `phoneLabel`: the shorter name used on the phone bar.
 */
export interface NavDestination {
  href: string;
  label: string;
  phoneLabel?: string;
  icon: ComponentType<{ className?: string }>;
  sidebar: "trading" | "workspace" | null;
  phone: "bar" | "more";
}

export const NAV_DESTINATIONS: readonly NavDestination[] = [
  { href: "/dashboard", label: "Dashboard", phoneLabel: "Home", icon: LayoutDashboard, sidebar: "trading", phone: "bar" },
  { href: "/journal", label: "Trade Journal", phoneLabel: "Journal", icon: BookOpen, sidebar: "trading", phone: "bar" },
  { href: "/analytics", label: "Analytics", phoneLabel: "Stats", icon: BarChart3, sidebar: "trading", phone: "bar" },
  { href: "/backtest", label: "Backtesting", icon: FlaskConical, sidebar: "trading", phone: "more" },
  { href: "/rules", label: "Rule Engine", phoneLabel: "Rules", icon: ShieldCheck, sidebar: "trading", phone: "bar" },
  { href: "/checklist", label: "Checklist", icon: ListChecks, sidebar: "trading", phone: "more" },
  { href: "/size", label: "Position size", icon: Calculator, sidebar: "trading", phone: "more" },
  { href: "/accounts", label: "Accounts", icon: Wallet, sidebar: "trading", phone: "more" },
  { href: "/prop", label: "Prop Firm", phoneLabel: "Prop", icon: Trophy, sidebar: "trading", phone: "bar" },
  { href: "/reports", label: "Reports", icon: FileText, sidebar: "trading", phone: "more" },
  { href: "/coach", label: "Coach", icon: Sparkles, sidebar: "trading", phone: "more" },
  { href: "/import", label: "Import Trades", phoneLabel: "Import", icon: Upload, sidebar: "workspace", phone: "more" },
  { href: "/settings", label: "Settings", icon: Settings, sidebar: "workspace", phone: "more" },
  { href: "/settings/billing", label: "Billing & Plan", icon: CreditCard, sidebar: null, phone: "more" },
];

export const SIDEBAR_TRADING = NAV_DESTINATIONS.filter((d) => d.sidebar === "trading");
export const SIDEBAR_WORKSPACE = NAV_DESTINATIONS.filter((d) => d.sidebar === "workspace");
export const PHONE_BAR = NAV_DESTINATIONS.filter((d) => d.phone === "bar");
export const PHONE_MORE = NAV_DESTINATIONS.filter((d) => d.phone === "more");

/** The name shown on the phone (bar tab or More row). */
export function phoneLabel(d: NavDestination): string {
  return d.phoneLabel ?? d.label;
}
