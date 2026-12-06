import { alignKind } from "@/pages/summit/_summit"
import type { SummitGoal } from "@/types/summit"

/**
 * GS-2 (D2): true only when the claim "every goal here is aligned to your brain
 * map" holds — the read finished and succeeded, there is at least one goal, and
 * every goal carries a PRISM alignment. Anything else, the line is not shown.
 */
export function brainClaimHolds(
  goals: Pick<SummitGoal, "prism_alignment">[],
  loading: boolean,
  failed: boolean,
): boolean {
  return (
    !loading &&
    !failed &&
    goals.length > 0 &&
    goals.every((g) => alignKind(g.prism_alignment) !== null)
  )
}
