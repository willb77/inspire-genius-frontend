import { useMemo } from "react"
import { Sprout, MessagesSquare } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { FitDetail, PerDimensionFit } from "@/types/job-fit"
import type {
  DimensionBenchmark,
  DimensionScore,
  InterpretationBand,
} from "@/types/job-blueprint"
import { BenchmarkRadarChart } from "@/components/job-blueprint/job-dna/BenchmarkRadarChart"
import { ScoreBar } from "@/components/job-blueprint/shared/ScoreBar"
import { FitCard, FitPill, FitSectionTitle } from "@/components/fit/primitives"
import { gapTone, formatGap, fitThermometerEnabled } from "@/components/fit/fit"
import { FitThermometer } from "@/components/fit/FitThermometer"
import { NOT_MEASURED, isMeasured } from "@/lib/job-fit/coverage"
import { FitRadarOverlay } from "@/components/fit/FitRadarOverlay"
import { fitCardGroups } from "@/components/fit/FitCardsModel"

const NEUTRAL_BAND: InterpretationBand = "moderate"

/**
 * Map the API's per-dimension rows into the radar chart's benchmark/score shapes.
 *
 * BP-F5: a dimension the person was never measured on is left off the radar
 * entirely. The chart plots a missing candidate score as 0, which would draw
 * exactly the false read the scoring change removed.
 */
function toRadarInputs(perDimension: PerDimensionFit[]): {
  behaviors: DimensionBenchmark[]
  aptitudes: DimensionBenchmark[]
  coreTraits: DimensionBenchmark[]
  candidateScores: DimensionScore[]
} {
  const behaviors: DimensionBenchmark[] = []
  const aptitudes: DimensionBenchmark[] = []
  const coreTraits: DimensionBenchmark[] = []
  const candidateScores: DimensionScore[] = []

  for (const d of perDimension) {
    if (!isMeasured(d) || d.candidateScore === null) continue
    const benchmark: DimensionBenchmark = {
      dimensionId: d.dimensionId,
      dimensionName: d.dimensionName,
      category: d.category,
      rankPosition: 0,
      rankPercent: 0,
      rateValue: 0,
      finalBenchmarkPercent: d.benchmarkScore,
      interpretation: NEUTRAL_BAND,
    }
    if (d.category === "behavior") behaviors.push(benchmark)
    else if (d.category === "aptitude") aptitudes.push(benchmark)
    else coreTraits.push(benchmark)

    candidateScores.push({
      dimensionId: d.dimensionId,
      dimensionName: d.dimensionName,
      category: d.category,
      score: d.candidateScore,
    })
  }

  return { behaviors, aptitudes, coreTraits, candidateScores }
}

/**
 * The deterministic fit breakdown for one `FitDetail`: the profile-vs-benchmark
 * radar, per-dimension gaps with coaching, growth focus, over-use flags and
 * interview self-advocacy. Shared by the role detail page (a published Job DNA)
 * and "Fit a job description" (a drafted target), so both read identically.
 * Nothing here presents a hiring verdict. The narrative cards (summary,
 * follow-up, actions) stay with the role page — they need a published role id.
 */
export function FitBreakdown({
  data,
  assessorView = false,
}: {
  data: FitDetail
  /**
   * ALLOWLIST: true only on a surface where someone is assessing ANOTHER person
   * (practitioner, manager, employer). Default false = hidden. The fit
   * thermometer and its "Decision:" labels are never shown to a person about
   * themselves. This is a visibility gate in the UI, not authorization: the
   * per-dimension data is already in the payload the viewer receives.
   */
  assessorView?: boolean
}) {
  const { t } = useTranslation("jobFitPages")
  const radar = useMemo(() => toRadarInputs(data.perDimension), [data])
  // Radar overlay + legend only on a priority-scored read (job_fit_v2 applied server-side);
  // null on every other read, which draws today's radar exactly as before.
  const cards = useMemo(() => fitCardGroups(data), [data])

  return (
    <>
      {assessorView === true && fitThermometerEnabled() && (
        <FitCard className="mb-6">
          <FitSectionTitle>
            {t("fitBreakdown.thermometerTitle", "Person score measured against the blueprint")}
          </FitSectionTitle>
          <FitThermometer rows={data.perDimension} />
        </FitCard>
      )}
      {cards ? (
        <FitCard className="mb-6">
          <FitSectionTitle>{t("fitBreakdown.profileVsRole", "Your profile vs. this role")}</FitSectionTitle>
          <FitRadarOverlay groups={cards} />
        </FitCard>
      ) : (
        /* Radar: your profile vs the role benchmark */
        <FitCard className="mb-6">
          <FitSectionTitle>{t("fitBreakdown.profileVsRole", "Your profile vs. this role")}</FitSectionTitle>
          <BenchmarkRadarChart
            behaviors={radar.behaviors}
            aptitudes={radar.aptitudes}
            coreTraits={radar.coreTraits}
            candidateScores={radar.candidateScores}
            height={380}
          />
        </FitCard>
      )}

      {/* Per-dimension gap table with coaching */}
      <FitCard className="mb-6">
        <FitSectionTitle>
          {t("fitBreakdown.perDimensionTitle", "Where you stand, dimension by dimension")}
        </FitSectionTitle>
        <div className="space-y-4">
          {data.perDimension.map((d) =>
            isMeasured(d) && d.candidateScore !== null && d.gap !== null ? (
              <div key={`${d.category}-${d.dimensionId}`} className="border-b border-[#f1f3f5] pb-4 last:border-0 last:pb-0">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="font-medium text-[#1f2937]">{d.dimensionName}</span>
                  <FitPill tone={gapTone(d.gap)}>{formatGap(d.gap)}</FitPill>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <ScoreBar score={d.candidateScore} label={t("fitBreakdown.you", "You")} size="sm" showValue />
                  <ScoreBar score={d.benchmarkScore} label={t("fitBreakdown.roleBlueprint", "Role blueprint")} size="sm" showValue color="bg-[#0D9488]" />
                </div>
                {d.coaching && <p className="mt-2 text-sm text-[#6b7280]">{d.coaching}</p>}
              </div>
            ) : (
              // BP-F5: never measured — no score and no gap to show, and it is
              // not counted in the fit above.
              <div key={`${d.category}-${d.dimensionId}`} className="border-b border-[#f1f3f5] pb-4 last:border-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-[#6b7280]">{d.dimensionName}</span>
                  <FitPill tone="gray">{NOT_MEASURED}</FitPill>
                </div>
              </div>
            )
          )}
        </div>
      </FitCard>

      {/* Coaching micro-habits */}
      {data.coachingGaps.length > 0 && (
        <FitCard className="mb-6">
          <FitSectionTitle>{t("fitBreakdown.growthFocus", "Growth focus")}</FitSectionTitle>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.coachingGaps.map((g) => (
              <div key={`${g.category}-${g.dimensionName}`} className="rounded-lg border border-[#e5e7eb] p-3">
                <div className="mb-1 flex items-center gap-2">
                  <Sprout className="h-4 w-4 text-[#0f766e]" />
                  <span className="text-sm font-medium text-[#1f2937]">{g.dimensionName}</span>
                </div>
                <p className="text-xs text-[#6b7280]">
                  {t("fitBreakdown.growthFocusItem", {
                    defaultValue:
                      "Currently {{points}} points below this role's blueprint — a good area to build on.",
                    points: Math.abs(g.gap),
                  })}
                </p>
              </div>
            ))}
          </div>
        </FitCard>
      )}

      {/* Over-use flags */}
      {data.overdoneFlags.length > 0 && (
        <FitCard className="mb-6">
          <FitSectionTitle>{t("fitBreakdown.overUseTitle", "Watch for over-use")}</FitSectionTitle>
          <div className="flex flex-wrap gap-2">
            {data.overdoneFlags.map((o) => (
              <FitPill key={o.dimensionName} tone="amber">
                {o.dimensionName} · {o.candidateScore}
              </FitPill>
            ))}
          </div>
          <p className="mt-3 text-sm text-[#6b7280]">
            {t(
              "fitBreakdown.overUseIntro",
              "Strengths you express strongly can crowd out other behaviors this role also values — worth balancing.",
            )}
          </p>
        </FitCard>
      )}

      {/* Interview self-advocacy */}
      {data.interviewSelfAdvocacy.length > 0 && (
        <FitCard className="mb-6">
          <FitSectionTitle>
            {t("fitBreakdown.interviewTitle", "How to speak to your fit in an interview")}
          </FitSectionTitle>
          <ul className="space-y-2">
            {data.interviewSelfAdvocacy.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-[#374151]">
                <MessagesSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </FitCard>
      )}
    </>
  )
}
