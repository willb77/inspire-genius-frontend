import { Link } from "react-router-dom"
import { UserCheck } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useContext } from "react"
import { AuthContext } from "@/context/auth-context"
import { isUserRole, type UserRole } from "@/types/roles"
import { TALENT_STUDIO_TEAM_FIT_ROWS } from "@/constants/navigation"
import { TEAM_FIT_BUILD_ENABLED } from "@/constants/teamFit"
import { useSavedJobsEnabled } from "@/hooks/job-fit/useSavedJobs"
import { TeamFitPersonPicker } from "./TeamFitPersonPicker"

/**
 * BR-4 — Career Fit's entry into Team fit, for people who supervise others.
 *
 * Career Fit is always about the signed-in person. Fit for someone else lives
 * in Team fit, where the server checks the viewer's relationship to that person
 * and the person's sharing on every read. This is a link to that page and
 * nothing more: it passes no subject and reads no one's data.
 *
 * The gate is the one Team fit's own menu row uses, reused and not restated:
 * the role has a row in `TALENT_STUDIO_TEAM_FIT_ROWS` (manager, practitioner),
 * `job_fit_v2` is on for the caller, and the build offers Team fit
 * (`TEAM_FIT_BUILD_ENABLED`). Anyone who cannot open that page sees nothing.
 * Like every client gate this decides what the browser offers; it is not a
 * security boundary.
 */
export function TeamFitEntry() {
  const { t } = useTranslation("jobFitPages")
  // Read the context directly: a page rendered with no AuthProvider (many existing
  // Career Fit tests) must show no entry rather than throw, as useAuth() would.
  const user = useContext(AuthContext)?.user
  const jobFitV2 = useSavedJobsEnabled()
  const rawRole = user?.role
  const role: UserRole = isUserRole(rawRole) ? rawRole : "user"
  const row = TALENT_STUDIO_TEAM_FIT_ROWS.find(([r]) => r === role)?.[1]

  if (!row || !jobFitV2 || !TEAM_FIT_BUILD_ENABLED) return null

  return (
    <div
      data-team-fit-entry
      className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#e5e7eb] bg-[#f9fafb] p-3 text-sm text-[#374151]"
    >
      <UserCheck className="size-4 shrink-0" aria-hidden="true" />
      <Link to={row.to} className="font-medium text-primary underline-offset-4 hover:underline">
        {role === "practitioner"
          ? t("teamFitEntry.labelClient", "See fit for one of your clients")
          : t("teamFitEntry.label", "See fit for someone on your team")}
      </Link>
      <span className="text-xs text-[#6b7280]">
        {t("teamFitEntry.hint", "This page is your own fit. Team fit shows what each person has chosen to share with you.")}
      </span>
      {/* BR-6: navigation only; the plain link above stays as the fallback. */}
      <TeamFitPersonPicker teamFitRoute={row.to} practitioner={role === "practitioner"} />
    </div>
  )
}
