"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { BROKERS, ACCOUNT_KINDS } from "@/lib/types";
import { accountStatusLabel, brokerLabel } from "@/lib/account-display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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


const COLORS = ["#5b8def", "#22c55e", "#ef4444", "#f59e0b", "#a855f7", "#14b8a6"];

// Plain-English names for the swatches above (shown in the hover hint).
const COLOR_NAMES: Record<string, string> = {
  "#5b8def": "Blue",
  "#22c55e": "Green",
  "#ef4444": "Red",
  "#f59e0b": "Amber",
  "#a855f7": "Purple",
  "#14b8a6": "Teal",
};

export function AccountDialog({
  disabled = false,
  limitLabel,
}: {
  disabled?: boolean;
  limitLabel: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [broker, setBroker] = React.useState<string>("manual");
  const [kind, setKind] = React.useState<string>("live");
  const [startingBalance, setStartingBalance] = React.useState("0");
  const [color, setColor] = React.useState(COLORS[0]);
  const [error, setError] = React.useState<string | null>(null);
  // Which box the server's message is about ("startingBalance", "name"), so it
  // shows beside that box instead of as a vague note at the bottom.
  const [errorField, setErrorField] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrorField(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          broker,
          kind,
          // A box the browser can't read as a number sends the raw text, so the
          // server answers "Starting balance must be a number." beside it.
          startingBalance:
            startingBalance.trim() === ""
              ? 0
              : Number.isFinite(Number(startingBalance))
                ? Number(startingBalance)
                : startingBalance,
          color,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Could not create account.");
        setErrorField(json.field === "name" || json.field === "startingBalance" ? json.field : null);
        return;
      }
      setOpen(false);
      setName("");
      setBroker("manual");
      setKind("live");
      setStartingBalance("0");
      setColor(COLORS[0]);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled} className="gap-1.5">
          <Plus className="h-4 w-4" />
          Add account
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New trading account</DialogTitle>
          <DialogDescription>{limitLabel}</DialogDescription>
        </DialogHeader>

        {/* noValidate: the app shows its own message beside the box (from the
            server's check) instead of the browser's unnamed bubble. */}
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="acct-name">Account name</Label>
            <Input
              id="acct-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorField === "name") setErrorField(null);
              }}
              placeholder="e.g. Topstep 50K Eval"
              required
              maxLength={80}
              aria-invalid={errorField === "name" || undefined}
              aria-describedby={errorField === "name" ? "acct-error" : undefined}
              className={errorField === "name" ? "border-loss" : undefined}
            />
            {error && errorField === "name" && (
              <p id="acct-error" role="alert" className="text-xs text-loss">
                {error}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Broker</Label>
              <Select value={broker} onValueChange={setBroker}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BROKERS.map((b) => (
                    <SelectItem key={b} value={b}>
                      {brokerLabel(b)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Kind</Label>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACCOUNT_KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {accountStatusLabel(k)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="acct-balance">Starting balance</Label>
            <Input
              id="acct-balance"
              type="number"
              inputMode="decimal"
              value={startingBalance}
              onChange={(e) => {
                setStartingBalance(e.target.value);
                if (errorField === "startingBalance") setErrorField(null);
              }}
              placeholder="50000"
              aria-invalid={errorField === "startingBalance" || undefined}
              aria-describedby={errorField === "startingBalance" ? "acct-error" : undefined}
              className={errorField === "startingBalance" ? "border-loss" : undefined}
            />
            {error && errorField === "startingBalance" && (
              <p id="acct-error" role="alert" className="text-xs text-loss">
                {error}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Color</Label>
            <TooltipProvider delayDuration={300}>
              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <Tooltip key={c}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setColor(c)}
                        aria-label={`Select color ${COLOR_NAMES[c] ?? c}`}
                        className={`h-7 w-7 rounded-full ring-offset-2 ring-offset-background transition-all ${
                          color === c ? "ring-2 ring-ring" : "hover:scale-110"
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    </TooltipTrigger>
                    <TooltipContent>{COLOR_NAMES[c] ?? c}</TooltipContent>
                  </Tooltip>
                ))}
              </div>
            </TooltipProvider>
          </div>

          {error && !errorField && (
            <p className="rounded-md border border-loss/30 bg-loss-muted px-3 py-2 text-sm text-loss">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting ? "Adding…" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
