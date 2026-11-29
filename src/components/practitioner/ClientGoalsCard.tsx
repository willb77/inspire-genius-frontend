import { useTranslation } from "react-i18next"
import DataCard from "@/components/dashboard/DataCard"
import { Skeleton } from "@/components/ui/skeleton"
import { useClientOutcomes } from "@/hooks/practitioner/usePractitionerOutcomes"
import { describeMetric } from "./outcomesFormat"

/**
 * G2-F1: the client page's Goals card on a real backend. It used to be
 * hard-coded empty for every real client ("No goals defined yet"), which is
 * false for anyone who has goals. The goals read is the Outcomes report's, so
 * this states what that read says: a count, "not shared", "not connected", or a
 * failure. When the report is off for this practitioner (404) the page has no
 * goals source, and says so rather than claiming there are none.
 */
export default function ClientGoalsCard({ clientId }: { clientId: string }) {
  const { t } = useTranslation("practitionerPages")
  const { data, isLoading, isError, refetch } = useClientOutcomes(clientId)
  const title = t("clientProfile.goals", { defaultValue: "Top Goals & Objectives" })

  if (isLoading) {
    return (
      <DataCard title={title}>
        <Skeleton className="h-10 w-full" />
      </DataCard>
    )
  }
  if (isError) {
    return (
      <DataCard title={title}>
        <div role="alert" className="flex items-center gap-2 text-sm text-[#B91C1C]">
          {t("clientProfile.goalsLoadFailed", { defaultValue: "Goals couldn’t be loaded just now. This is a failure, not an empty list — try again shortly." })}
          <button type="button" onClick={() => void refetch()} className="underline text-[#3B5BFF]">
            {t("retry", { defaultValue: "Retry" })}
          </button>
        </div>
      </DataCard>
    )
  }
  if (!data) {
    return (
      <DataCard title={title}>
        <p className="text-sm text-[#6b7280]">
          {t("clientProfile.goalsNotOnPage", { defaultValue: "Goals are not shown on this page." })}
        </p>
      </DataCard>
    )
  }
  const m = describeMetric(t, "goals", data.goals)
  return (
    <DataCard title={title}>
      <p
        className={m.tone === "error" ? "text-sm text-[#B91C1C]" : "text-sm text-[#374151]"}
        role={m.tone === "error" ? "alert" : undefined}
      >
        {m.text}
      </p>
      <p className="mt-2 text-xs text-[#6b7280]">
        {t("clientProfile.goalsSeeOutcomes", { defaultValue: "The full summary is in the Outcomes card on this page." })}
      </p>
    </DataCard>
  )
}
