import type { PerDimensionFit } from "@/types/job-fit"

const row = (
  category: PerDimensionFit["category"],
  dimensionId: number,
  benchmark: number,
  candidate: number | null
): PerDimensionFit => ({
  category,
  dimensionId,
  dimensionName: `d${dimensionId}`,
  benchmarkScore: benchmark,
  candidateScore: candidate,
  gap: candidate === null ? null : candidate - benchmark,
  coaching: "",
  measured: candidate !== null,
})

const cats = ["behavior", "aptitude", "core-trait"] as const

/** Full coverage, partial coverage, and nothing measured: the three branches of the render. */
export const FIXTURES: Record<string, PerDimensionFit[]> = {
  full: cats.flatMap((c, ci) => [90, 80, 70].map((b, i) => row(c, ci * 10 + i, b, b - 10))),
  partial: cats.flatMap((c, ci) => [90, 80, 70].map((b, i) => row(c, ci * 10 + i, b, ci === 2 ? null : b - 20))),
  none: cats.flatMap((c, ci) => [90, 80, 70].map((b, i) => row(c, ci * 10 + i, b, null))),
}
