import { CalendarRange } from "lucide-react"
import { ROUTES } from "@/constants/routes"
import { CAREER_DISCOVERY_TOOLS, jobFitToolsForRole } from "@/constants/vertical-subnav"
import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"
import type { UserRole } from "@/types/roles"
import type { VerticalAccess } from "@/verticals/core"

/** How a group renders: links, greyed while the entitlement read loads, or greyed as not entitled. */
export type GroupState = "loading" | "locked" | "open"

/**
 * The one place a group's state is decided from the entitlement read. Access
 * wins over loading (a preview override decides before the read lands); only a
 * settled "no" is `locked`.
 */
export function groupState(access: Pick<VerticalAccess, "hasAccess" | "isLoading">): GroupState {
  if (access.hasAccess) return "open"
  if (access.isLoading) return "loading"
  return "locked"
}

/**
 * The pill rows on My Roadmap ("Employment and Education", HOME-3).
 *
 * Derived from the verticals' own tool lists rather than retyped, so a label,
 * route or per-role greying is defined once: `CAREER_DISCOVERY_TOOLS` and
 * `jobFitToolsForRole` are what the in-vertical pill rows and the sidebar
 * already render. This module only CHOOSES which of their entries appear, in
 * the order the plan's §9 table gives.
 *
 * Two deliberate departures from a straight pick, both reported on the PR:
 * - "Degree plan" is not in `CAREER_DISCOVERY_TOOLS`. The only menu that lists
 *   it is the house-style `HouseDiscoveryNav`, which builds it from
 *   `ROUTES.CAREER_DISCOVERY.DEGREE_PLAN` — so it is built the same way here.
 * - Discovery's "My goals" is shown as "Discovery goals" (plan Q6), so it does
 *   not read as the Goals Studio menu entry of the same name.
 */

/** A pill: the vertical's own entry, plus an optional page-local label key. */
export type RoadmapPill = NavItemDef & {
  /** `userPages` key for a label the vertical's list does not carry. */
  labelKey?: string
}

/** Discovery pills, by route, in the plan's order. */
export const DISCOVERY_PILL_ROUTES: readonly string[] = [
  ROUTES.CAREER_DISCOVERY.CAREERS,
  ROUTES.CAREER_DISCOVERY.PAYS,
  ROUTES.CAREER_DISCOVERY.GOALS,
  ROUTES.CAREER_DISCOVERY.ALIGNMENT,
  ROUTES.CAREER_DISCOVERY.EDUCATION,
  ROUTES.CAREER_DISCOVERY.DEGREE_PLAN,
  ROUTES.CAREER_DISCOVERY.COST,
  ROUTES.CAREER_DISCOVERY.PLAN,
]

/** Careers and Jobs pills, by route, in the plan's order. Coaching is the tile. */
export const CAREERS_JOBS_PILL_ROUTES: readonly string[] = [
  ROUTES.JOB_FIT.PATHWAY,
  ROUTES.JOB_FIT.BLUEPRINT,
  ROUTES.JOB_FIT.TARGET,
]

const DEGREE_PLAN_PILL: RoadmapPill = {
  to: ROUTES.CAREER_DISCOVERY.DEGREE_PLAN,
  icon: CalendarRange,
  label: "Degree plan",
  labelKey: "myRoadmap.pills.degreePlan",
}

function pick(tools: NavItemDef[], routes: readonly string[], extra: RoadmapPill[] = []): RoadmapPill[] {
  const byRoute = new Map<string, RoadmapPill>()
  for (const item of [...tools, ...extra]) byRoute.set(item.to, item)
  // A route the vertical no longer lists is dropped, not invented — the test
  // over this module fails on the count, which is where a drift should surface.
  return routes.flatMap((to) => {
    const item = byRoute.get(to)
    return item ? [item] : []
  })
}

/** Career & Education Discovery pills. */
export function discoveryPills(): RoadmapPill[] {
  return pick(CAREER_DISCOVERY_TOOLS, DISCOVERY_PILL_ROUTES, [DEGREE_PLAN_PILL]).map((item) =>
    item.to === ROUTES.CAREER_DISCOVERY.GOALS
      ? { ...item, label: "Discovery goals", labelKey: "myRoadmap.pills.discoveryGoals" }
      : item,
  )
}

/**
 * Careers and Jobs pills for this role. `jobFitToolsForRole` keeps "Blueprint a
 * role" greyed for `user` with its own reason — the same as inside Job Fit.
 */
export function careersJobsPills(role: UserRole): RoadmapPill[] {
  return pick(jobFitToolsForRole(role), CAREERS_JOBS_PILL_ROUTES)
}
