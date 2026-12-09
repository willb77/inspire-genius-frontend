import type { FullPrismScale } from "@/types/development"

/** Section key of the quadrant-means block (the scale groups use their own name). */
export const QUADRANT_SECTION = "__quadrants"

export function groupScales(scales: FullPrismScale[]): [string, FullPrismScale[]][] {
  const byGroup = new Map<string, FullPrismScale[]>()
  for (const scale of scales) {
    const key = scale.group || "Other"
    const list = byGroup.get(key)
    if (list) list.push(scale)
    else byGroup.set(key, [scale])
  }
  return [...byGroup.entries()]
}

/**
 * The person's strongest behaviour in one section: the trait scale with the
 * highest `Underlying`. Scales with no Underlying are skipped (a missing
 * score is never a zero), and so is any scale the server explicitly marks as
 * not a trait (`measures` AND `band` both null; both absent on older
 * backends, in which case the scale is kept). The rubric's non-trait keys are
 * also skipped by name, so a backend without the meaning fields can never
 * preview SD Score, Skew or the overall MT as a "strongest behaviour".
 */
/** Mirrors `NON_TRAIT_KEYS` in packages/ig-prism/ig_prism/rubric.py (keys only, no rubric text). */
export const NON_TRAIT_SCALE_KEYS: ReadonlySet<string> = new Set(["sd_score", "skew", "overall_mt"])

export function strongestTrait(scales: FullPrismScale[]): { scale: FullPrismScale; score: number } | null {
  let best: { scale: FullPrismScale; score: number } | null = null
  for (const scale of scales) {
    if (NON_TRAIT_SCALE_KEYS.has(scale.key)) continue
    if (scale.measures === null && scale.band === null) continue
    const v = scale.scores?.Underlying
    if (typeof v !== "number" || Number.isNaN(v)) continue
    if (best === null || v > best.score) best = { scale, score: v }
  }
  return best
}
