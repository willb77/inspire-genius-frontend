import { useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { ChevronDown, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTeamDevelopmentRoster } from "@/hooks/manager/development/useTeamDevelopmentRoster"
import { clientIdOf, rosterShowsClients } from "@/lib/practitionerRoster"
import { teamFitMemberHref } from "@/lib/teamFitLink"
import type { RosterMember } from "@/types/development"

/**
 * BR-6 — "Choose a person", on Career Fit, for the roles BR-4 already admits.
 *
 * Navigation only. It lists the viewer's OWN roster (the one request Team fit
 * itself makes, same cache entry) and links to Team fit with that person's row
 * open. It scores nobody, requests no one's matches and widens nobody's access:
 * Team fit checks the relationship and the person's sharing on every read.
 *
 * The roster is requested only once the control is opened (`PickerList` mounts
 * on open), never on page load.
 *
 * Practitioners: the server answers with the practitioner's CLIENTS only while
 * its client-roster switches are on, and falls back to the whole organisation
 * otherwise. A client card carries a `clientId`, an organisation card never
 * does, so a practitioner is offered names only when the roster shows connected
 * clients; with none, the list is withheld and the plain link above is the way
 * in. Clients with no account (no member id) are never listed. No on-demand
 * scoring is offered to practitioners (the server does not serve it).
 *
 * The caller (`TeamFitEntry`) owns the gate; this component assumes it passed.
 */
export function TeamFitPersonPicker({ teamFitRoute, practitioner }: { teamFitRoute: string; practitioner: boolean }) {
  const { t } = useTranslation("jobFitPages")
  const [open, setOpen] = useState(false)
  const Chevron = open ? ChevronDown : ChevronRight
  const panelId = "team-fit-person-picker"
  return (
    <div className="basis-full">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <Chevron className="size-4 shrink-0" aria-hidden="true" />
        {practitioner
          ? t("teamFitEntry.chooseClient", "Choose a client")
          : t("teamFitEntry.choose", "Choose a person")}
      </Button>
      <div id={panelId} className={open ? "mt-2" : undefined}>
        {open && <PickerList teamFitRoute={teamFitRoute} practitioner={practitioner} />}
      </div>
    </div>
  )
}

function PickerList({ teamFitRoute, practitioner }: { teamFitRoute: string; practitioner: boolean }) {
  const { t } = useTranslation("jobFitPages")
  const { data: roster, isLoading, isError, isFetching, refetch } = useTeamDevelopmentRoster()

  if (isLoading) {
    return (
      <p role="status" className="text-xs text-[#6b7280]">
        {t("teamFitEntry.pickerLoading", "Loading your list…")}
      </p>
    )
  }
  if (isError || !roster) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-[#374151]">
        <span>{t("teamFitEntry.pickerError", "Your list could not be loaded. This is a loading problem, not an empty list.")}</span>
        <Button type="button" variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
          {t("teamFitEntry.pickerRetry", "Try again")}
        </Button>
      </div>
    )
  }

  // Practitioner: names only when the roster is the practitioner's connected clients.
  const people: RosterMember[] = practitioner
    ? rosterShowsClients(roster)
      ? roster.filter((m) => clientIdOf(m) !== null)
      : []
    : roster

  if (people.length === 0) {
    return (
      <p className="text-xs text-[#6b7280]">
        {practitioner
          ? t("teamFitEntry.pickerEmptyClient", "None of your clients are connected yet. Use the link above to open Team fit.")
          : t("teamFitEntry.pickerEmpty", "You have no team members in Team Development Studio yet. Use the link above to open Team fit.")}
      </p>
    )
  }

  return (
    <ul
      aria-label={
        practitioner
          ? t("teamFitEntry.pickerListLabelClient", "Your connected clients")
          : t("teamFitEntry.pickerListLabel", "People on your team")
      }
      className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-md border border-[#e5e7eb] bg-white p-1"
    >
      {people.map((m) => (
        <li key={m.memberId}>
          <Link
            to={teamFitMemberHref(teamFitRoute, m.memberId)}
            className="block rounded px-3 py-1.5 text-sm text-primary underline-offset-4 hover:bg-[#f3f4f6] hover:underline"
          >
            <span className="font-medium">{m.name}</span>
            {m.title && <span className="ml-2 text-xs text-[#6b7280]">{m.title}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
