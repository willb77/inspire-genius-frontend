import { Calendar } from "lucide-react"
import { useTranslation } from "react-i18next"
import DataCard from "@/components/dashboard/DataCard"
import { Skeleton } from "@/components/ui/skeleton"
import { useCoachSchedule } from "@/hooks/practitioner/useCoachClient"
import { bookingsForClient } from "./clientSessions"

function formatDate(dateStr: string) {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

/**
 * G2-F1: the client page's Sessions card, fed from the practitioner's schedule
 * (the real bookings) filtered to THIS client. It used to be hard-coded empty
 * for every real client, which read "No sessions logged yet" beside real
 * bookings. These are bookings: IG does not know whether a session took place.
 */
export default function ClientSessionsCard({ clientId }: { clientId: string }) {
  const { t } = useTranslation("practitionerPages")
  const { data, isLoading, isError, refetch } = useCoachSchedule()
  const title = t("clientProfile.sessions", { defaultValue: "Sessions" })

  if (isLoading) {
    return (
      <DataCard title={title}>
        <Skeleton className="h-16 w-full" />
      </DataCard>
    )
  }
  if (isError) {
    return (
      <DataCard title={title}>
        <div role="alert" className="flex items-center gap-2 text-sm text-[#B91C1C]">
          {t("clientProfile.sessionsLoadFailed", { defaultValue: "Bookings couldn’t be loaded just now. This is a failure, not an empty list — try again shortly." })}
          <button type="button" onClick={() => void refetch()} className="underline text-[#3B5BFF]">
            {t("retry", { defaultValue: "Retry" })}
          </button>
        </div>
      </DataCard>
    )
  }

  const bookings = bookingsForClient(data ?? [], clientId)
  return (
    <DataCard
      title={title}
      badge={t("clientProfile.bookedBadge", { count: bookings.length, defaultValue: "{{count}} booked" })}
    >
      {bookings.length ? (
        <ul className="divide-y divide-[#e5e7eb]">
          {bookings.map((s) => (
            <li key={s.id} className="flex items-center justify-between py-2.5">
              <div className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 text-[#9ca3af]" />
                <div>
                  <div className="text-sm font-medium text-[#111827]">{s.topic || t("clientProfile.untitledSession", { defaultValue: "Session" })}</div>
                  <div className="text-xs text-[#6b7280]">{formatDate(s.startsAt)}</div>
                </div>
              </div>
              <span className="text-xs tabular-nums text-[#6b7280]">{t("clientProfile.minutes", { min: s.durationMin, defaultValue: "{{min}} min" })}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[#6b7280]">{t("clientProfile.noBookings", { defaultValue: "No sessions booked with this client yet." })}</p>
      )}
    </DataCard>
  )
}
