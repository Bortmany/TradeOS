"use client";

// "Use a starter checklist": makes the one editable list of five questions.
//
// The new list is handed straight to the screen (`onCreated`) so it shows at
// once, and the button stays locked from the first press until the page has
// refreshed: a second press can never add a second copy, and the button never
// pops back to "Use a starter checklist" while the refresh is still on its way
// (which used to look as if nothing had happened).

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { ERROR_BANNER, call } from "@/components/checklist/api";
import { STARTER_ITEMS, STARTER_NAME, type ChecklistTemplateDTO } from "@/lib/checklist";

export function StarterChecklistButton({
  variant = "default",
  onCreated,
}: {
  variant?: ButtonProps["variant"];
  onCreated?: (template: ChecklistTemplateDTO) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  // A ref, not state: two presses in the same instant both see it at once.
  const inFlight = useRef(false);

  async function make() {
    if (inFlight.current || added) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const res = await call<{ template?: ChecklistTemplateDTO }>("/api/checklists", "POST", {
      name: STARTER_NAME,
      items: [...STARTER_ITEMS],
    });
    setBusy(false);
    if (!res.ok) {
      inFlight.current = false;
      setError(
        res.error === "Network error." || res.error === "Request failed."
          ? "Couldn't add the starter checklist. Check your connection and try again."
          : res.error
      );
      return;
    }
    setAdded(true);
    if (res.data.template) onCreated?.(res.data.template);
    startRefresh(() => router.refresh());
  }

  const locked = busy || added || refreshing;

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant={variant}
        size="lg"
        onClick={make}
        disabled={locked}
        aria-busy={busy || refreshing}
        className="w-full sm:w-auto"
      >
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Adding…
          </>
        ) : added ? (
          <>
            {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Starter checklist added
          </>
        ) : (
          "Use a starter checklist"
        )}
      </Button>
      {error && (
        <p role="alert" className={ERROR_BANNER}>
          {error}
        </p>
      )}
    </div>
  );
}
