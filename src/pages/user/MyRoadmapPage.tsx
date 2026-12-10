/**
 * My Roadmap — "Employment and Education" (HOME-3, Dec 2026 Home Workspace
 * plan §9).
 *
 * One page that gathers two verticals' tools as pills, plus the Job Fit coach
 * as a tile. Nothing here re-implements a vertical page:
 *
 * - Every pill is a plain link into the vertical's existing route, so
 *   `VerticalShell` (entitlement), Discovery's server switch and its 13+ age
 *   gate (`DiscoveryShell`'s Gate) still decide what the person sees there.
 * - The pill lists are picked from the verticals' own tool definitions
 *   (`./roadmapPills`), never retyped.
 * - The Coaching tile embeds the Job Fit `CoachPage` unmodified — the same
 *   component Talent Studio already embeds outside the vertical shell. It is
 *   only mounted for an account entitled to `job-fit`, because outside the
 *   vertical nothing else would stop its reads for an account that is not.
 *
 * Gating here is presentation, not security: an un-entitled group is shown
 * greyed with a reason — never hidden, never blank — and the vertical routes
 * keep their own gates whatever this page shows. While the entitlement read is
 * loading the pills are greyed as "Checking access", not shown as either state.
 * The entitlement read resolves any failure to "no verticals" (a closed gate,
 * by design in `useEnabledVerticals`), so a failed read lands on the greyed
 * state rather than on links.
 */
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { ExternalLink, Lock, MessagesSquare } from "lucide-react"
import UserLayout from "@/layouts/UserLayout"
import { useAuth } from "@/context/useAuth"
import { isUserRole, type UserRole } from "@/types/roles"
import { ROUTES } from "@/constants/routes"
import { JOB_FIT_BLUEPRINT_USER_DISABLED_REASON } from "@/constants/vertical-subnav"
import { translateNavLabel } from "@/components/shared/layout/navLabels"
import { useVerticalAccess } from "@/verticals/core"
import { cn } from "@/lib/utils"
import CoachPage from "@/pages/job-fit/CoachPage"
import {
  careersJobsPills,
  discoveryPills,
  groupState,
  type GroupState,
  type RoadmapPill,
} from "./roadmapPills"

const pillBase = "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors"

function PillGroup({
  id,
  title,
  pills,
  state,
}: {
  id: string
  title: string
  pills: RoadmapPill[]
  state: GroupState
}) {
  const { t } = useTranslation("userPages")
  const { t: tShell } = useTranslation("shellUi")
  const { t: tFit } = useTranslation("jobFitPages")
  const headingId = `${id}-heading`

  const groupReason =
    state === "loading"
      ? t("myRoadmap.checking", "Checking access…")
      : t("myRoadmap.notIncluded", "Not included in your plan")

  return (
    <section aria-labelledby={headingId} className="space-y-2" aria-busy={state === "loading"}>
      <h2 id={headingId} className="text-sm font-semibold text-foreground">
        {title}
      </h2>
      {state === "locked" ? (
        <p className="text-xs text-muted-foreground" data-testid={`${id}-locked`}>
          {t("myRoadmap.lockedBody", {
            defaultValue: "{{name}} is not included in your plan, so these tools are greyed out.",
            name: title,
          })}
        </p>
      ) : null}
      <nav aria-label={title} className="flex flex-wrap gap-1.5">
        {pills.map((pill) => {
          const { to, icon: Icon, label: rawLabel, labelKey, disabled, disabledReason } = pill
          // The two page-local labels are spelled out so each key sits beside
          // its English default (userPagesI18n.test.ts reads them from here).
          const label =
            labelKey === "myRoadmap.pills.degreePlan"
              ? t("myRoadmap.pills.degreePlan", "Degree plan")
              : labelKey === "myRoadmap.pills.discoveryGoals"
                ? t("myRoadmap.pills.discoveryGoals", "Discovery goals")
                : translateNavLabel(tShell, "items", rawLabel)
          if (state === "open" && !disabled) {
            return (
              <Link
                key={to}
                to={to}
                className={cn(pillBase, "border-border bg-background text-muted-foreground hover:border-primary/50")}
              >
                <Icon className="h-4 w-4" aria-hidden />
                {label}
              </Link>
            )
          }
          // Greyed: listed so the tool stays discoverable, but no href, out of
          // the tab order, announced as disabled — as FitNav and the sidebar do.
          const reason =
            state !== "open"
              ? groupReason
              : disabledReason === JOB_FIT_BLUEPRINT_USER_DISABLED_REASON
                ? tFit("fitNav.blueprintUserDisabled", "Not available for the User role")
                : (disabledReason ?? t("myRoadmap.notAvailable", { defaultValue: "{{label}} — not available", label }))
          return (
            <span
              key={to}
              role="link"
              aria-disabled="true"
              title={reason}
              aria-label={`${label} — ${reason}`}
              className={cn(pillBase, "cursor-not-allowed border-[#e5e7eb] bg-[#f9fafb] text-[#6b7280]/60")}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
              {state === "locked" || disabled ? <Lock className="h-3 w-3 opacity-60" aria-hidden /> : null}
            </span>
          )
        })}
      </nav>
    </section>
  )
}

function CoachingTile({ state }: { state: GroupState }) {
  const { t } = useTranslation("userPages")
  if (state === "open") {
    return (
      <section aria-label={t("myRoadmap.coachingHeading", "Coaching")} className="rounded-xl border bg-card">
        <CoachPage />
        <div className="border-t px-4 py-3">
          <Link to={ROUTES.JOB_FIT.COACH} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            <ExternalLink className="h-4 w-4" aria-hidden />
            {t("myRoadmap.openCoachPage", "Open the full Coaching page")}
          </Link>
        </div>
      </section>
    )
  }
  return (
    <section
      aria-label={t("myRoadmap.coachingHeading", "Coaching")}
      aria-busy={state === "loading"}
      className="space-y-2 rounded-xl border bg-card p-4"
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <MessagesSquare className="h-4 w-4" aria-hidden />
        {t("myRoadmap.coachingHeading", "Coaching")}
      </h2>
      <p className="text-sm text-muted-foreground" data-testid="coaching-tile-state">
        {state === "loading"
          ? t("myRoadmap.checking", "Checking access…")
          : t(
              "myRoadmap.coachingLocked",
              "Coaching is part of Careers, Jobs & Salary, which is not included in your plan.",
            )}
      </p>
    </section>
  )
}

export default function MyRoadmapPage() {
  const { t } = useTranslation("userPages")
  const { user } = useAuth()
  // Same resolution as VerticalShell and FitNav: an unknown role is `user`.
  const rawRole = user?.role
  const role: UserRole = isUserRole(rawRole) ? rawRole : "user"
  const discoveryState = groupState(useVerticalAccess("career-discovery"))
  const jobFitState = groupState(useVerticalAccess("job-fit"))

  return (
    <UserLayout>
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">{t("myRoadmap.title", "Employment and Education")}</h1>
          <p className="text-sm text-muted-foreground">
            {t(
              "myRoadmap.subtitle",
              "Your career and education tools in one place. Each one opens its own page.",
            )}
          </p>
        </header>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 rounded-xl border bg-card p-4 lg:col-span-2">
            <PillGroup
              id="roadmap-discovery"
              title={t("myRoadmap.discoveryHeading", "Career & Education Discovery")}
              pills={discoveryPills()}
              state={discoveryState}
            />
            <PillGroup
              id="roadmap-careers-jobs"
              title={t("myRoadmap.careersJobsHeading", "Careers, Jobs & Salary")}
              pills={careersJobsPills(role)}
              state={jobFitState}
            />
          </div>
          <div className="lg:col-span-1">
            <CoachingTile state={jobFitState} />
          </div>
        </div>
      </div>
    </UserLayout>
  )
}
