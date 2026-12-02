import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import DataCard from "@/components/dashboard/DataCard"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { usePracticeOutcomes } from "@/hooks/practitioner/usePractitionerOutcomes"
import { describeMetric, metricOf, METRIC_ROWS } from "./outcomesFormat"

const TONE_CLASS = { value: "text-[#374151]", muted: "text-[#6b7280]", error: "text-[#B91C1C]" } as const

/**
 * The practice roll-up on Reports (G-2): one row per client, one cell per
 * metric. Hidden while loading and when the server says the feature is off.
 */
export default function PracticeOutcomesSection() {
  const { t } = useTranslation("practitionerPages")
  const { data, isLoading, isError, refetch } = usePracticeOutcomes()

  if (isLoading) return null
  const title = t("outcomes.practiceTitle", { defaultValue: "Practice outcomes" })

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
      {data.clients.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-[#6b7280]">
          {t("outcomes.noClients", { defaultValue: "You have no clients on a live link yet." })}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-[#6b7280]">{t("analytics.colClient", { defaultValue: "Client" })}</TableHead>
              {METRIC_ROWS.map(({ key, label }) => (
                <TableHead key={key} className="text-[#6b7280]">
                  {t(`outcomes.label.${key}`, { defaultValue: label })}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.clients.map((c) => (
              <TableRow key={c.clientId}>
                <TableCell className="font-medium text-[#111827]">{c.displayName}</TableCell>
                {METRIC_ROWS.map(({ key }) => {
                  const m = describeMetric(t, key, metricOf(c, key))
                  return (
                    // Walk F7: long values ("2 booked, date passed · 1 upcoming") wrap
                    // instead of forcing the table wider than the page.
                    <TableCell key={key} className={cn("whitespace-normal align-top", TONE_CLASS[m.tone])} role={m.tone === "error" ? "alert" : undefined}>
                      {m.text}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {data.truncated && (
        <p className="mt-3 text-xs text-[#6b7280]">
          {t("outcomes.truncated", {
            shown: data.clients.length, total: data.total,
            defaultValue: "Showing the first {{shown}} of {{total}} clients.",
          })}
        </p>
      )}
      <p className="mt-3 text-xs text-[#6b7280]">
        {t("outcomes.recordNote", {
          defaultValue: "InspiresGenius does not record whether a goal was met or whether a booked session took place.",
        })}
      </p>
    </DataCard>
  )
}
