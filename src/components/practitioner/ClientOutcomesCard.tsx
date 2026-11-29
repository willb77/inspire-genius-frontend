import { useTranslation } from "react-i18next"
import DataCard from "@/components/dashboard/DataCard"
import { useClientOutcomes } from "@/hooks/practitioner/usePractitionerOutcomes"
import { describeMetric, metricOf, METRIC_ROWS } from "./outcomesFormat"

const TONE_CLASS = { value: "text-[#111827]", muted: "text-[#6b7280]", error: "text-[#B91C1C]" } as const

/**
 * The per-client Outcomes card (G-2). Renders nothing while loading and when
 * the server says the feature is off (404). A failed fetch is a visible error,
 * never an empty card.
 */
export default function ClientOutcomesCard({ clientId }: { clientId: string }) {
  const { t } = useTranslation("practitionerPages")
  const { data, isLoading, isError, refetch } = useClientOutcomes(clientId)

  if (isLoading) return null
  const title = t("outcomes.title", { defaultValue: "Outcomes" })

  if (isError) {
    return (
      <DataCard title={title}>
        <div role="alert" className="flex items-center gap-2 text-sm text-[#B91C1C]">
          {t("outcomes.failed", { defaultValue: "Outcomes couldn’t be loaded just now. This is a failure, not an empty report — try again shortly." })}
          <button type="button" onClick={() => void refetch()} className="underline text-[#3B5BFF]">
            {t("retry", { defaultValue: "Retry" })}
          </button>
        </div>
      </DataCard>
    )
  }
  if (!data) return null

  return (
    <DataCard title={title}>
      {!data.connected && (
        <p className="mb-3 text-sm text-[#6b7280]">
          {t("outcomes.notConnectedNote", { defaultValue: "This client has not connected an account yet, so only your bookings can be shown." })}
        </p>
      )}
      <dl className="divide-y divide-[#e5e7eb]">
        {METRIC_ROWS.map(({ key, label }) => {
          const m = describeMetric(t, key, metricOf(data, key))
          return (
            <div key={key} className="flex items-baseline justify-between gap-4 py-2">
              <dt className="text-sm text-[#374151]">{t(`outcomes.label.${key}`, { defaultValue: label })}</dt>
              <dd
                className={`text-right text-sm ${TONE_CLASS[m.tone]}`}
                role={m.tone === "error" ? "alert" : undefined}
              >
                {m.text}
              </dd>
            </div>
          )
        })}
      </dl>
      <p className="mt-3 text-xs text-[#6b7280]">
        {t("outcomes.recordNote", {
          defaultValue: "InspiresGenius does not record whether a goal was met or whether a booked session took place.",
        })}
      </p>
    </DataCard>
  )
}
