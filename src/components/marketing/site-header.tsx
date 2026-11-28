import Link from "next/link";
import { Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LandingMenu } from "@/components/marketing/landing-menu";
import type { SignupCtas } from "@/components/marketing/signup-cta";

export function SiteHeader({ ctas }: { ctas: SignupCtas }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <div className="container flex h-14 items-center justify-between gap-2">
        {/* On the narrowest phones the buttons use tighter padding and the menu
            button tucks into the edge so the whole row fits a 320 px screen. */}
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Activity className="h-4 w-4" strokeWidth={2.5} />
          </div>
          <span className="font-semibold tracking-tight">TradeOS</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#discipline" className="hover:text-foreground">Discipline</a>
          <a href="#pricing" className="hover:text-foreground">Pricing</a>
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          {ctas.mode === "closed" ? (
            <Button asChild size="sm" className="px-2 sm:px-3">
              <Link href="/login">Sign in</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="px-2 sm:px-3">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm" className="px-2 sm:px-3">
                <Link href={ctas.href}>{ctas.header}</Link>
              </Button>
            </>
          )}
          <div className="-mr-2 sm:mr-0">
            <LandingMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
