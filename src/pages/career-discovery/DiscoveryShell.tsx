import { Link, NavLink, Outlet, useLocation } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { translateNavLabel } from "@/components/shared/layout/navLabels"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import { CAREER_DISCOVERY_TOOLS } from "@/constants/vertical-subnav"
import {
  discoveryErrorMessage,
  useDiscoveryJourney,
  useDiscoveryStatus,
} from "@/hooks/career-discovery/useCareerDiscovery"
import { DiscoveryError, DiscoveryLoading, NoticeCard } from "./DiscoveryParts"
import type { DiscoveryContext } from "./discoveryContext"
import { isHouseStyleOn } from "@/lib/house/areaSwitch"
import { HouseDiscoveryNav } from "./house/HouseDiscoveryNav"
import { discoveryMenu } from "@/lib/career-discovery/profileSection"
import { useProfileMerged } from "@/hooks/career-discovery/useProfileMerged"
import { CareersJobsPhaseStrip } from "@/pages/job-fit/PhaseStrip"
import { useCareersJobsFlow } from "@/hooks/careers-jobs/useCareersJobsFlow"
import { NextCard } from "./NextCard"
import { nextStageRoute, stageIdForPath } from "@/lib/career-discovery/nextStage"

/**
 * Career & Education Discovery's pathless layout: the in-vertical nav, then
 * three gates before any stage renders.
 *
 * 1. The server switch — off, every page says so plainly (no stage call made).
 * 2. The journey loads — a 503 ("not set up on this tier") or any other failure
 *    is rendered as an alert, never a blank page.
 * 3. The age floor — under 13, every page explains that Discovery is for 13 and
 *    over; with no age range yet, every page but the journey sends the person
 *    to the first step, where it is asked.
 *
 * These mirror the server's gates; they are presentation, not security.
 */
export function DiscoveryNav() {
  const { t } = useTranslation("careerDiscoveryPages")
  const { t: tShell } = useTranslation("shellUi")
  // JF-11: one "My profile" entry when the server folds Who I am into About me.
  const items = discoveryMenu(CAREER_DISCOVERY_TOOLS, useProfileMerged())
  return (
    <nav aria-label={t("shellNavLabel", "Career & Education Discovery")} className="mb-6 flex flex-wrap gap-1.5">
      {items.map(({ to, icon: Icon, label: rawLabel }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors",
              isActive
                ? "border-primary bg-primary/10 font-medium text-primary"
                : "border-border bg-background text-muted-foreground hover:border-primary/50"
            )
          }
        >
          <Icon className="h-4 w-4" aria-hidden />
          {translateNavLabel(tShell, "items", rawLabel)}
        </NavLink>
      ))}
    </nav>
  )
}

function Gate() {
  const { t } = useTranslation("careerDiscoveryPages")
  const { pathname } = useLocation()
  const status = useDiscoveryStatus()
  const enabled = status.data?.enabled === true
  const journey = useDiscoveryJourney(enabled)
  // Phase C-a: same query as B's strip above, so no extra request.
  const flowOn = useCareersJobsFlow()

  if (status.isLoading) return <DiscoveryLoading label={t("shellChecking", "Checking Discovery")} />
  if (status.isError) return <DiscoveryError message={discoveryErrorMessage(status.error)} />
  if (!enabled) {
    return (
      <NoticeCard title={t("shellOffTitle", "Not switched on yet")}>
        <p>
          {t(
            "shellOffBody",
            "Career & Education Discovery isn't switched on yet. Nothing is wrong with your account."
          )}
        </p>
      </NoticeCard>
    )
  }
  if (journey.isLoading) return <DiscoveryLoading label={t("shellLoadingJourney", "Loading your journey")} />
  if (journey.isError || !journey.data) {
    return <DiscoveryError message={discoveryErrorMessage(journey.error)} />
  }

  const j = journey.data
  if (j.ageBand === "under_13") {
    return (
      <NoticeCard title={t("shellUnder13Title", "Discovery is for ages 13 and over")}>
        <p>
          {t("shellUnder13Body", {
            defaultValue:
              "Discovery is for people aged {{age}} and over, so it can't collect or show anything for you yet. Nothing about you has been kept here except that answer.",
            age: j.ageFloor,
          })}
        </p>
      </NoticeCard>
    )
  }
  const onJourney = pathname === ROUTES.CAREER_DISCOVERY.JOURNEY
  if (!j.mayProceed && !onJourney) {
    return (
      <NoticeCard title={t("shellStartTitle", "Start on the first step")}>
        <p>{t("shellStartBody", "Discovery needs your age range before anything else.")}</p>
        <Button asChild size="sm">
          <Link to={ROUTES.CAREER_DISCOVERY.JOURNEY}>{t("shellStartLink", "Go to the first step")}</Link>
        </Button>
      </NoticeCard>
    )
  }
  const context: DiscoveryContext = { journey: j }
  // Phase C-a (CSA 2026-11-25 C-a build): only here, after every refusal above,
  // the server's Next card above the page. Not on the journey page (it has its
  // own), not on the page the card links to (D-a); on degree-plan too (D-b). It
  // names the step AFTER this page (CSA 2026-12-09 next-banner), not the first
  // unfinished one.
  const currentStage = stageIdForPath(pathname)
  const nextRoute = nextStageRoute(j, currentStage)
  const showCard = flowOn && !onJourney && nextRoute !== null && pathname !== nextRoute
  return (
    <>
      {showCard ? (
        <div className="mb-4">
          <NextCard journey={j} after={currentStage} slim />
        </div>
      ) : null}
      <Outlet context={context} />
    </>
  )
}

export default function DiscoveryShell() {
  return (
    <div className="p-6">
      {/* Phase B: outside the Gate, so it shows on every page the shell draws;
          renders nothing unless careers_jobs_flow is on for this person. */}
      <CareersJobsPhaseStrip />
      {isHouseStyleOn("career-education") ? <HouseDiscoveryNav /> : <DiscoveryNav />}
      <Gate />
    </div>
  )
}
