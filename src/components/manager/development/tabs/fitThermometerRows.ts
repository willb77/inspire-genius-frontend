/**
 * Maps the per-dimension rows a match card may carry onto what the fit
 * thermometer's model reads. Kept apart from the panel so the one translation
 * is tested on its own.
 *
 * Returns null — "draw nothing" — when the card has no rows, which is every card
 * for every caller except a practitioner looking at a role the client opened.
 */
import type { FitEngineMatchDimension } from "@/types/development"
import type { PerDimensionFit } from "@/types/job-fit"

const CATEGORIES: readonly string[] = ["behavior", "aptitude", "core-trait"]

export function thermometerRowsFor(
  dimensions: readonly FitEngineMatchDimension[] | null | undefined
): PerDimensionFit[] | null {
  if (!Array.isArray(dimensions) || dimensions.length === 0) return null
  const rows: PerDimensionFit[] = []
  for (const d of dimensions) {
    if (!d || !CATEGORIES.includes(d.category) || !Number.isFinite(d.benchmarkScore)) continue
    const measured = d.measured === true && typeof d.candidateScore === "number" && Number.isFinite(d.candidateScore)
    rows.push({
      category: d.category as PerDimensionFit["category"],
      dimensionId: d.dimensionId,
      // The thermometer never prints a dimension name, so the server does not send one.
      dimensionName: "",
      candidateScore: measured ? d.candidateScore : null,
      benchmarkScore: d.benchmarkScore,
      gap: measured ? (d.candidateScore as number) - d.benchmarkScore : null,
      coaching: "",
      measured,
    })
  }
  return rows.length > 0 ? rows : null
}
