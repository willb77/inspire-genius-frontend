import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import type { PerDimensionFit } from "@/types/job-fit"
import { THERMOMETER_BANDS, thermometerModel, type ThermometerBand } from "./FitThermometerModel"

/**
 * The sliding thermometer: the person's average on the role's own top dimensions
 * (three per category), placed on a green scale whose right-hand end is the
 * role's average on those same dimensions. Only the person's number is printed;
 * the blueprint end is labelled, never numbered. Scale positions follow the
 * legend: 1 · 50 · 65 · 100.
 *
 * Assessor-facing only: the caller (FitBreakdown) decides whether to mount it.
 * `showBands` (default true, today's behaviour) can be turned off by a surface
 * that wants the marker and the measured-coverage note only: it then renders no
 * band names, no decision wording and no mid-scale band ticks.
 * All user-visible text goes through t() in the jobFitPages namespace.
 */
const SCALE_TICKS = [1, 50, 65, 100]
/** Without bands the 50 and 65 ticks would mark band edges that are not drawn. */
const BARE_SCALE_TICKS = [1, 100]

/** 1–100 → 0–100% along the track. */
const pos = (v: number) => `${((v - 1) / 99) * 100}%`

// Literal keys on purpose: the i18n guard scans the source for each key and its default.
function bandLabel(t: TFunction, key: ThermometerBand["key"]): string {
  if (key === "develop") return t("fitThermometer.bandDevelop", "Develop & Train")
  if (key === "stretch") return t("fitThermometer.bandStretch", "Stretch & Grow")
  return t("fitThermometer.bandLead", "Lead & Coach")
}

function bandDecision(t: TFunction, key: ThermometerBand["key"]): string {
  if (key === "develop") return t("fitThermometer.decisionDevelop", "Requires heavy onboarding support")
  if (key === "stretch") return t("fitThermometer.decisionStretch", "Viable growth hire / step-up")
  return t("fitThermometer.decisionLead", "Blueprint hire / immediate impact")
}

export function FitThermometer({
  rows,
  showBands = true,
}: {
  rows: readonly PerDimensionFit[]
  showBands?: boolean
}) {
  const { t } = useTranslation("jobFitPages")
  const model = thermometerModel(rows)
  if (!model) return null
  const { personPercent, markerPercent, band, coverage } = model
  const partial = coverage.measured < coverage.selected
  const ticks = showBands ? SCALE_TICKS : BARE_SCALE_TICKS

  return (
    <div data-fit-thermometer className="select-none">
      <div className="relative mx-3 mt-16 pb-2">
        {/* Track: light green on the left, boldest green on the right. */}
        <div
          role="img"
          aria-label={
            personPercent === null || !band
              ? t("fitThermometer.ariaNoScores", "Fit scale. No measured scores yet for this person.")
              : !showBands
                ? `${t("fitThermometer.personScore", "Person score")}: ${personPercent}`
                : t("fitThermometer.ariaScore", {
                    defaultValue: "Fit scale. Person score {{score}} against the blueprint's 100. {{band}}.",
                    score: personPercent,
                    band: bandLabel(t, band.key),
                  })
          }
          className="h-9 rounded-full border-2 border-white shadow-sm ring-1 ring-[#14532d]/15"
          style={{ background: "linear-gradient(to right, #e8f3ea 0%, #9cc5a4 40%, #3f7d52 70%, #14532d 100%)" }}
        />

        {markerPercent !== null && (
          <Marker
            left={pos(markerPercent)}
            title={t("fitThermometer.personScore", "Person score")}
            value={String(personPercent)}
            sub={showBands && band ? bandLabel(t, band.key) : undefined}
          />
        )}
        <Marker left="100%" title={t("fitThermometer.blueprintEnd", "100% blueprint")} align="end" />
      </div>

      {/* Scale labels */}
      <div className="relative mx-3 mt-1 h-6 text-xs text-[#14532d]">
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute -translate-x-1/2 border-l border-[#14532d]/50 pl-1 pt-0.5"
            style={{ left: pos(t) }}
          >
            {t}
          </span>
        ))}
      </div>

      {/* Band legend: widths follow the scale */}
      {showBands && (
        <div className="relative mx-3 mt-3 flex">
          {THERMOMETER_BANDS.map((b) => (
            <div
              key={b.key}
              className="border-t-2 border-[#14532d]/50 px-2 pt-2 text-center"
              style={{ width: `${((b.to - b.from) / 99) * 100}%` }}
            >
              <p className="text-sm font-bold uppercase tracking-wide text-[#14532d]">{bandLabel(t, b.key)}</p>
              <p className="mt-1 text-[11px] uppercase leading-snug text-[#374151]">
                <span className="font-semibold">{t("fitThermometer.decisionLabel", "Decision:")}</span>{" "}
                {bandDecision(t, b.key)}
              </p>
            </div>
          ))}
        </div>
      )}

      {personPercent === null && (
        <p className="mt-3 text-center text-xs text-[#6b7280]">
          {t(
            "fitThermometer.noMarker",
            "No measured scores for this person on the role's top dimensions yet, so there is no marker to place."
          )}
        </p>
      )}
      {personPercent !== null && partial && (
        <p className="mt-3 text-center text-xs text-[#6b7280]">
          {t("fitThermometer.partialCoverage", {
            defaultValue:
              "Partial coverage: measured on {{measured}} of the role's {{selected}} top dimensions. The rest are left out of this score, not counted as zero.",
            measured: coverage.measured,
            selected: coverage.selected,
          })}
        </p>
      )}
    </div>
  )
}

function Marker({
  left,
  title,
  value,
  sub,
  align = "center",
}: {
  left: string
  title: string
  value?: string
  sub?: string
  align?: "center" | "end"
}) {
  return (
    <div className="absolute bottom-0 top-0" style={{ left }}>
      <div
        className={`absolute bottom-full mb-1 rounded-xl border-2 border-[#3f7d52] bg-white px-3 py-1.5 text-center text-[#14532d] shadow-sm ${
          align === "end" ? "right-0 translate-x-3" : "-translate-x-1/2"
        }`}
      >
        <p className="whitespace-nowrap text-[11px] font-bold uppercase leading-tight">{title}</p>
        {value && <p className="text-2xl font-bold leading-tight">{value}</p>}
        {sub && <p className="whitespace-nowrap text-[11px] leading-tight">({sub})</p>}
      </div>
      <span className="absolute -translate-x-1/2 top-1/2 -mt-2.5 h-5 w-5 rounded-full border-[3px] border-white bg-[#3f7d52] shadow ring-1 ring-[#14532d]/30" />
    </div>
  )
}
