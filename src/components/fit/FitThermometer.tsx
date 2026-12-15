import type { PerDimensionFit } from "@/types/job-fit"
import { THERMOMETER_BANDS, thermometerModel } from "./FitThermometerModel"

/**
 * The sliding thermometer: the person's top-three average placed on a green
 * scale whose right-hand end is the blueprint's own top-three average. Only the
 * person's number is printed; the blueprint end is labelled, never numbered.
 * Scale positions follow the legend: 1 · 50 · 65 · 100.
 */
const SCALE_TICKS = [1, 50, 65, 100]

/** 1–100 → 0–100% along the track. */
const pos = (v: number) => `${((v - 1) / 99) * 100}%`

export function FitThermometer({ rows }: { rows: readonly PerDimensionFit[] }) {
  const model = thermometerModel(rows)
  if (!model) return null
  const { personPercent, markerPercent, band } = model

  return (
    <div data-fit-thermometer className="select-none">
      <div className="relative mx-3 mt-16 pb-2">
        {/* Track: light green on the left, boldest green on the right. */}
        <div
          role="img"
          aria-label={
            personPercent === null
              ? "Fit scale. No measured scores yet for this person."
              : `Fit scale. Person score ${personPercent} against the blueprint's 100. ${band?.label}.`
          }
          className="h-9 rounded-full border-2 border-white shadow-sm ring-1 ring-[#14532d]/15"
          style={{ background: "linear-gradient(to right, #e8f3ea 0%, #9cc5a4 40%, #3f7d52 70%, #14532d 100%)" }}
        />

        {markerPercent !== null && (
          <Marker left={pos(markerPercent)} title="Person score" value={String(personPercent)} sub={band?.label} />
        )}
        <Marker left="100%" title="100% blueprint" align="end" />
      </div>

      {/* Scale labels */}
      <div className="relative mx-3 mt-1 h-6 text-xs text-[#14532d]">
        {SCALE_TICKS.map((t) => (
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
      <div className="relative mx-3 mt-3 flex">
        {THERMOMETER_BANDS.map((b) => (
          <div
            key={b.key}
            className="border-t-2 border-[#14532d]/50 px-2 pt-2 text-center"
            style={{ width: `${((b.to - b.from) / 99) * 100}%` }}
          >
            <p className="text-sm font-bold uppercase tracking-wide text-[#14532d]">{b.label}</p>
            <p className="mt-1 text-[11px] uppercase leading-snug text-[#374151]">
              <span className="font-semibold">Decision:</span> {b.decision}
            </p>
          </div>
        ))}
      </div>

      {personPercent === null && (
        <p className="mt-3 text-center text-xs text-[#6b7280]">
          No measured scores for this person yet, so there is no marker to place.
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
