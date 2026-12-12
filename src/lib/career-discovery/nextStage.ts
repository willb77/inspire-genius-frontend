import { ROUTES } from "@/constants/routes"
import type { DiscoveryJourney, DiscoveryStage } from "@/types/career-discovery"
import { STAGE_ROUTES } from "@/pages/career-discovery/stageRoutes"
import { isProfileMerged, shownStage } from "./profileSection"

export type NextStage = { id: string; name: string; question: string }

/**
 * The stage the "Next" card points at on the journey page: the server's
 * `nextAction` (the first stage that is neither complete nor skipped), or — with
 * Who I am folded into the profile section (JF-11) — the section it was folded
 * into. `null` when the server says nothing is next.
 */
export function nextStageOf(journey: DiscoveryJourney): NextStage | null {
  // The type says nextAction is always an object; a payload without one is
  // treated as "nothing next" rather than a crash in the shell above every page.
  if (!journey.nextAction) return null
  const next = isProfileMerged(journey.stages) ? shownStage(journey.nextAction, journey.stages) : journey.nextAction
  if (!next.id) return null
  return { id: next.id, name: next.name, question: next.question }
}

/**
 * The stage a Discovery page belongs to, or `null` when the path is not one of
 * them. Degree plan is a page, not a stage: it sits inside Education paths, so
 * what follows it is what follows Education paths.
 */
export function stageIdForPath(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "")
  if (path === ROUTES.CAREER_DISCOVERY.DEGREE_PLAN) return "education"
  for (const [id, route] of Object.entries(STAGE_ROUTES)) {
    if (route === path) return id
  }
  return null
}

function finished(journey: DiscoveryJourney, stage: DiscoveryStage): boolean {
  const state = stage.state ?? journey.stageStatus?.[stage.id] ?? "not_started"
  return state === "complete" || state === "skipped"
}

/**
 * The step AFTER the page the person is on, for the card above a stage page:
 * the next stage in journey order that is available and not yet complete or
 * skipped. Only when nothing later is left does it fall back to `nextStageOf`
 * (the first unfinished step anywhere), so the card never goes quiet while work
 * remains. With no current stage (the journey page, an unknown path) it is
 * exactly `nextStageOf`. Reads the stage list the journey already carries; the
 * server's `nextAction` and the plan's `nextSteps` are untouched.
 */
export function nextStageAfter(journey: DiscoveryJourney, currentId: string | null): NextStage | null {
  const first = nextStageOf(journey)
  // The server saying "nothing is next" still means no card, whatever the list holds.
  if (!currentId || !first) return first
  const stages = journey.stages ?? []
  const merged = isProfileMerged(stages)
  const at = stages.findIndex((s) => s.id === currentId)
  if (at < 0) return first
  for (const s of stages.slice(at + 1)) {
    if (!s.available || finished(journey, s) || (merged && s.mergedInto)) continue
    return { id: s.id, name: s.name, question: s.question }
  }
  return first
}

/** Where the card's link goes, or `null` when there is no card. */
export function nextStageRoute(journey: DiscoveryJourney, currentId: string | null = null): string | null {
  const next = nextStageAfter(journey, currentId)
  return next ? STAGE_ROUTES[next.id] ?? null : null
}
