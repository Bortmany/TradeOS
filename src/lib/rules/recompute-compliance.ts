// TradeOS — best-effort compliance recompute, shared by the API routes that
// mutate trades. Wraps `recomputeUserCompliance` so the caller's write always
// succeeds even if the recompute fails: the dynamic import + try/catch means
// neither a module-load failure nor a recompute error can break the request.
// Denormalized scores/snapshots simply catch up on the next successful pass;
// meanwhile every page that shows rule results grades live through the shared
// grader, so no screen shows the stale copy. A failure is logged (server side
// only) so it is never silent.

import "server-only";

export async function recomputeCompliance(userId: string): Promise<void> {
  try {
    const { recomputeUserCompliance } = await import("@/lib/rules/recompute");
    await recomputeUserCompliance(userId);
  } catch (err) {
    console.error(
      "[recompute] saved grades not refreshed; next change will retry:",
      err instanceof Error ? err.message : String(err)
    );
  }
}
