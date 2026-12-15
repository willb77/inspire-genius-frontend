// Fit thermometer — the numbers behind the sliding scale, component-free.
//
// Both ends are the same rule: pool every dimension in the three categories
// (Behavior preferences, Work aptitudes, Core traits), take the three highest
// scores, and average them.
//   - Blueprint: the job's benchmark scores. This average IS the right-hand end
//     of the scale (100%) and is never shown as a number.
//   - Person: the person's own scores, measured dimensions only. Their average
//     is placed on the scale relative to the blueprint's.

import type { PerDimensionFit } from "@/types/job-fit"
import { isMeasured } from "@/lib/job-fit/coverage"

export const THERMOMETER_TOP_N = 3

/** The three bands from the scale legend. Lower bound inclusive, upper exclusive (last is inclusive of 100). */
export type ThermometerBand = {
  key: "develop" | "stretch" | "lead"
  label: string
  decision: string
  from: number
  to: number
}

export const THERMOMETER_BANDS: readonly ThermometerBand[] = [
  { key: "develop", label: "Develop & Train", decision: "Requires heavy onboarding support", from: 1, to: 50 },
  { key: "stretch", label: "Stretch & Grow", decision: "Viable growth hire / step-up", from: 50, to: 65 },
  { key: "lead", label: "Lead & Coach", decision: "Blueprint hire / immediate impact", from: 65, to: 100 },
]

export function bandFor(percent: number): ThermometerBand {
  if (percent >= 65) return THERMOMETER_BANDS[2]
  if (percent >= 50) return THERMOMETER_BANDS[1]
  return THERMOMETER_BANDS[0]
}

/** Mean of the highest `n` finite numbers; null when there are none. Fewer than `n` averages what exists. */
export function topAverage(scores: readonly number[], n: number = THERMOMETER_TOP_N): number | null {
  const top = scores
    .filter((s) => Number.isFinite(s))
    .sort((a, b) => b - a)
    .slice(0, n)
  if (top.length === 0) return null
  return top.reduce((sum, s) => sum + s, 0) / top.length
}

export type ThermometerModel = {
  /** Blueprint's top-three average. The scale's 100% end. Not shown as a number. */
  blueprintAverage: number
  /** Person's top-three average, raw. Null when nothing was measured. */
  personAverage: number | null
  /** personAverage ÷ blueprintAverage × 100, one decimal, floored at 1. Can exceed 100. Null when unmeasured. */
  personPercent: number | null
  /** personPercent held to the 1–100 scale, for placing the marker. */
  markerPercent: number | null
  band: ThermometerBand | null
}

/**
 * Null when there is no blueprint average to measure against (no benchmark
 * scores, or an all-zero benchmark): the caller draws nothing rather than a
 * scale with an invented end.
 */
export function thermometerModel(rows: readonly PerDimensionFit[]): ThermometerModel | null {
  const blueprintAverage = topAverage(rows.map((d) => d.benchmarkScore))
  if (blueprintAverage === null || blueprintAverage <= 0) return null

  const personAverage = topAverage(
    rows.filter((d) => isMeasured(d)).map((d) => d.candidateScore as number)
  )
  if (personAverage === null) {
    return { blueprintAverage, personAverage: null, personPercent: null, markerPercent: null, band: null }
  }
  const personPercent = Math.max(1, Math.round((personAverage / blueprintAverage) * 1000) / 10)
  const markerPercent = Math.min(100, personPercent)
  return { blueprintAverage, personAverage, personPercent, markerPercent, band: bandFor(markerPercent) }
}
