import type { DraftBenchmarkResponse } from "@/types/job-blueprint"

/**
 * True when the drafter returned Rank-then-Rate: every target is
 * calculateBenchmark(rank, rate) and each rate is an AI proposal with the range
 * that keeps its §3 tier. Older drafters return a stamped ladder instead, and
 * the review falls back to the percent editor they shipped with.
 */
export function isRankThenRate(draft: DraftBenchmarkResponse): boolean {
  if (draft.method !== "rank-then-rate") return false
  return [...draft.behaviors, ...draft.aptitudes, ...draft.core_traits].every(
    (d) => typeof d.rate_min === "number" && typeof d.rate_max === "number",
  )
}
