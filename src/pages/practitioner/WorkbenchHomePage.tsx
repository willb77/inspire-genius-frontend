import { useMemo } from "react"
import { format } from "date-fns"
import { useTranslation } from "react-i18next"

import PractitionerLayout from "@/layouts/PractitionerLayout"
import { WorkbenchHome } from "@/components/workbench/WorkbenchHome"
import type { WorkbenchConfig, WorkbenchPerson } from "@/components/workbench/types"
import { useAuth } from "@/context/useAuth"
import { ROUTES } from "@/constants/routes"
import type { ScheduleEntry } from "@/types/practitioner/coachClient"
import {
  useCoachClients,
  useCoachCredits,
  useCoachSchedule,
} from "@/hooks/practitioner/useCoachClient"
import { upcomingSessions } from "@/components/practitioner/clientSessions"

/**
 * Practitioner Workbench home — the V2 surface from the practitioner-workbench
 * wireframe, built on the shared {@link WorkbenchHome}.
 *
 * Every number here comes from a real hook. Where a hook has not resolved a
 * count we pass `null`, which renders as an em dash rather than 0 — a
 * practitioner reading "0 clients" when we simply failed to load them would
 * reasonably conclude their roster had been wiped.
 */

function dateMeta(startsAt: string | null | undefined): string | null {
  if (!startsAt) return null
  const d = new Date(startsAt)
  return Number.isNaN(d.getTime()) ? null : format(d, "d MMM yyyy, HH:mm")
}

export default function PractitionerWorkbenchHome() {
  const { t } = useTranslation("practitionerPages")
  const { user } = useAuth()
  const firstName = (user?.fullName ?? user?.name ?? "").split(" ")[0] || t("workbench.fallbackName", { defaultValue: "there" })

  const clientsQ = useCoachClients()
  const creditsQ = useCoachCredits()
  const scheduleQ = useCoachSchedule()

  const clients = clientsQ.data ?? []
  const sessions = scheduleQ.data ?? []

  const config = useMemo<WorkbenchConfig>(() => {
    // The schedule API returns only client_id and the service copies it into
    // clientName, so resolve the display name from the roster by clientId
    // (same approach as Schedule.tsx). Null renders as "Name not on file".
    const nameById = new Map(clients.map((c) => [c.id, c.name]))
    const entryName = (s: ScheduleEntry): string | null => {
      const fromRoster = s.clientId ? nameById.get(s.clientId)?.trim() : undefined
      if (fromRoster) return fromRoster
      const own = s.clientName?.trim()
      return own && own !== s.clientId ? own : null
    }
    // No "No prep" badge: a schedule entry carries no preparation field, and a
    // badge we cannot back is worse than none.
    // Walk F1: only bookings that have not started yet. The schedule route
    // returns past bookings too, and listing yesterday's session under
    // "Upcoming" contradicted the client page ("date passed").
    const future = upcomingSessions(sessions)
    const upcoming: WorkbenchPerson[] = future.slice(0, 5).map((s, i) => ({
      id: s.id ?? `session-${i}`,
      name: entryName(s),
      meta: dateMeta(s.startsAt) ?? t("workbench.noDate", { defaultValue: "No date recorded" }),
      href: ROUTES.PRACTITIONER.SCHEDULE,
    }))

    // "Needs attention" is deliberately derived from a fact we hold — a client
    // with no session on the schedule — rather than from a score we do not
    // compute yet. An invented urgency signal is worse than none.
    // "Booked" means a NEXT session: the same upcoming set the list above uses.
    // The schedule route returns past bookings too, and a client whose only
    // session was last week has no next session booked.
    const booked = new Set(future.map((s) => s.clientId).filter(Boolean))
    const attention: WorkbenchPerson[] = clients
      .filter((c) => !booked.has(c.id))
      .slice(0, 5)
      .map((c, i) => ({
        id: c.id ?? `client-${i}`,
        name: c.name?.trim() || null,
        meta: t("workbench.noNextSession", { defaultValue: "No next session booked" }),
        href: ROUTES.PRACTITIONER.CLIENTS,
      }))

    const underManagement = creditsQ.data?.clientsUnderManagement ?? null

    return {
      role: "practitioner",
      hero: "cream",
      greeting: t("workbench.greeting", { name: firstName, defaultValue: "Good morning, {{name}}." }),
      subtitle:
        sessions.length > 0
          ? sessions.length === 1
            ? t("workbench.sessionsOne", { n: sessions.length, defaultValue: "{{n}} session on your schedule." })
            : t("workbench.sessionsOther", { n: sessions.length, defaultValue: "{{n}} sessions on your schedule." })
          : t("workbench.nothingScheduled", { defaultValue: "Nothing on your schedule yet." }),
      actions: [
        { label: t("workbench.clientRoster", { defaultValue: "Client roster" }), to: ROUTES.PRACTITIONER.CLIENTS, variant: "primary" },
        // FE-PRACT-MENU (owner 2026-12-01): My Clients, My PRISM Practice, Schedule,
        // Surveys and Reports left the sidebar; these pills are how a practitioner
        // reaches them. None of those menu rows was gated, so none of these is.
        { label: t("workbench.myPractice", { defaultValue: "My Practice" }), to: ROUTES.PRACTITIONER.PRACTICE, variant: "secondary" },
        { label: t("workbench.surveys", { defaultValue: "Surveys" }), to: ROUTES.SURVEYS, variant: "secondary" },
        { label: t("workbench.reports", { defaultValue: "Reports" }), to: ROUTES.PRACTITIONER.ANALYTICS, variant: "secondary" },
        { label: t("workbench.openSchedule", { defaultValue: "Open schedule" }), to: ROUTES.PRACTITIONER.SCHEDULE, variant: "secondary" },
      ],
      stats: [
        { key: "clients", label: t("workbench.activeClients", { defaultValue: "Active clients" }), value: clients.length, hint: t("workbench.onRoster", { defaultValue: "on your roster" }) },
        { key: "sessions", label: t("workbench.sessionsBooked", { defaultValue: "Sessions booked" }), value: sessions.length, hint: t("workbench.onSchedule", { defaultValue: "on the schedule" }) },
        {
          key: "attention",
          label: t("workbench.needsAttention", { defaultValue: "Needs attention" }),
          value: attention.length,
          hint: t("workbench.noNextSessionHint", { defaultValue: "no next session booked" }),
          tone: "alert",
        },
        {
          key: "under-management",
          label: t("workbench.underManagement", { defaultValue: "Under management" }),
          value: underManagement,
          // A dash means the count was not reported — not that there are none.
          // Zero is a real zero: no client has activated a linked account yet.
          hint: underManagement === null ? t("workbench.countUnavailable", { defaultValue: "count not available" }) : t("workbench.activatedLinked", { defaultValue: "activated, linked clients" }),
        },
      ],
      upcoming: {
        title: t("workbench.upcomingSessions", { defaultValue: "Upcoming sessions" }),
        action: { label: t("workbench.openSchedule", { defaultValue: "Open schedule" }), to: ROUTES.PRACTITIONER.SCHEDULE },
        rows: upcoming,
        emptyMessage:
          sessions.length > 0
            ? t("workbench.noUpcomingSessions", { defaultValue: "No upcoming sessions. Use the schedule to add one." })
            : t("workbench.noSessionsBooked", { defaultValue: "No sessions are booked. Use the schedule to add one." }),
      },
      attention: {
        title: t("workbench.needsAttention", { defaultValue: "Needs attention" }),
        rows: attention,
        emptyMessage: t("workbench.everyClientBooked", { defaultValue: "Every client has a next session booked." }),
      },
      isLoading: clientsQ.isLoading || scheduleQ.isLoading,
      error: clientsQ.error ?? scheduleQ.error ?? undefined,
      onRetry: () => {
        void clientsQ.refetch?.()
        void scheduleQ.refetch?.()
      },
    }
  }, [clients, sessions, creditsQ.data, firstName, clientsQ, scheduleQ, t])

  return (
    <PractitionerLayout>
      <WorkbenchHome {...config} />
    </PractitionerLayout>
  )
}
