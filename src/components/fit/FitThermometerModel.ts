// Fit thermometer — the numbers behind the sliding scale, component-free.
//
// The role chooses the dimensions; the person is scored on those same ones.
//   1. In EACH of the three categories (Behavior preferences, Work aptitudes,
//      Core traits) take the role's three highest benchmark scores: up to nine
//      dimensions in all. Ties at the cut are broken by dimensionId, ascending,
//      so the same payload always selects the same rows.
//   2. Role average = those benchmark scores summed, divided by the number
//      selected (9 when every category has three). This is the right-hand end
//      of the scale (100%) and is never shown as a number.
//   3. Person average = the person's scores on THOSE SAME dimensions, summed
//      and divided by the same count. Never the person's own highest scores:
//      strengths elsewhere do not offset weakness on what the role needs.
//   4. Person percent = person average / role average x 100.
//
// Edge cases (decided, not incidental):
//   - A category with fewer than three dimensions contributes what it has; the
//     divisor is the number actually selected, not a fixed 9.
//   - A selected dimension the person was not measured on is NOT counted as 0.
//     It is left out of BOTH sums for that comparison (so the role average used
//     for the ratio is over the measured subset too), and `coverage` reports
//     measured vs selected so the card can say the read is partial. With none
//     measured there is no marker.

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

const CATEGORIES: readonly PerDimensionFit["category"][] = ["behavior", "aptitude", "core-trait"]

/** The role's top `n` rows by benchmark score in each category; ties by dimensionId ascending. */
export function selectRoleDimensions(
  rows: readonly PerDimensionFit[],
  n: number = THERMOMETER_TOP_N
): PerDimensionFit[] {
  const picked: PerDimensionFit[] = []
  for (const cat of CATEGORIES) {
    const inCat = rows
      .filter((d) => d.category === cat && Number.isFinite(d.benchmarkScore))
      .sort((a, b) => b.benchmarkScore - a.benchmarkScore || a.dimensionId - b.dimensionId)
    picked.push(...inCat.slice(0, n))
  }
  return picked
}

const mean = (xs: readonly number[]): number => xs.reduce((sum, x) => sum + x, 0) / xs.length

export type ThermometerModel = {
  /** Mean benchmark over every selected role dimension. The scale's 100% end. Not shown as a number. */
  blueprintAverage: number
  /** Mean of the person's scores on the selected dimensions they were measured on. Null when none. */
  personAverage: number | null
  /** personAverage / (role mean over the same measured dimensions) x 100, one decimal, floored at 1. Can exceed 100. */
  personPercent: number | null
  /** personPercent held to the 1-100 scale, for placing the marker. */
  markerPercent: number | null
  band: ThermometerBand | null
  /** How many of the role's selected dimensions the person was measured on. */
  coverage: { measured: number; selected: number }
}

/**
 * Null when there is no role average to measure against (no benchmark scores,
 * or an all-zero benchmark): the caller draws nothing rather than a scale with
 * an invented end.
 */
export function thermometerModel(rows: readonly PerDimensionFit[]): ThermometerModel | null {
  const selected = selectRoleDimensions(rows)
  if (selected.length === 0) return null
  const blueprintAverage = mean(selected.map((d) => d.benchmarkScore))
  if (blueprintAverage <= 0) return null

  const measured = selected.filter(
    (d) => isMeasured(d) && d.candidateScore !== null && Number.isFinite(d.candidateScore)
  )
  const coverage = { measured: measured.length, selected: selected.length }
  const noMarker: ThermometerModel = {
    blueprintAverage,
    personAverage: null,
    personPercent: null,
    markerPercent: null,
    band: null,
    coverage,
  }
  if (measured.length === 0) return noMarker

  const personAverage = mean(measured.map((d) => d.candidateScore as number))
  const comparableRoleAverage = mean(measured.map((d) => d.benchmarkScore))
  if (comparableRoleAverage <= 0) return noMarker

  const personPercent = Math.max(1, Math.round((personAverage / comparableRoleAverage) * 1000) / 10)
  const markerPercent = Math.min(100, personPercent)
  return { blueprintAverage, personAverage, personPercent, markerPercent, band: bandFor(markerPercent), coverage }
}
