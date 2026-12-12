import type { TFunction } from "i18next"
import { ROUTES } from "@/constants/routes"

/** Stage id (server) → page (client). Ids are the server's; see app/tools/career_discovery/stages.py. */
export const STAGE_ROUTES: Record<string, string> = {
  land: ROUTES.CAREER_DISCOVERY.JOURNEY,
  about: ROUTES.CAREER_DISCOVERY.ABOUT,
  who: ROUTES.CAREER_DISCOVERY.WHO,
  careers: ROUTES.CAREER_DISCOVERY.CAREERS,
  pays: ROUTES.CAREER_DISCOVERY.PAYS,
  goals: ROUTES.CAREER_DISCOVERY.GOALS,
  alignment: ROUTES.CAREER_DISCOVERY.ALIGNMENT,
  education: ROUTES.CAREER_DISCOVERY.EDUCATION,
  cost: ROUTES.CAREER_DISCOVERY.COST,
  plan: ROUTES.CAREER_DISCOVERY.PLAN,
}

/**
 * Stages the server (or the page itself) marks complete merely because the page
 * was opened and had something to show. For these the badge says "Seen", not
 * "Done" (review row QW8). COPY ONLY: what is stored, the progress counts and
 * the Next logic are untouched. A stage that needs a saved choice is NOT here.
 *
 * Evidence, each checked against the code on 2026-12-09:
 * - who:       WhoSection.tsx:58 posts advance({stageId:"who"}) on render once PRISM is on file.
 * - careers:   routes/career_discovery.py:424 GET /careers sets "complete" when families exist.
 * - pays:      routes/career_discovery.py:443 GET /salaries sets "complete" when a range is shown.
 * - education: routes/career_discovery.py:706 GET /education sets "complete" when paths are composed.
 * - cost:      routes/career_discovery.py:859 GET /cost sets "complete" when the cost is computable.
 * - plan:      PlanPage.tsx:31 posts advance({stageId:"plan"}) on open once areas exist.
 * NOT here (a saved fact is required): about (save_about, :354), goals (goals
 * exist in the store, :465), alignment (a finished alignment job, :481).
 */
export const VIEWED_STAGE_IDS: ReadonlySet<string> = new Set([
  "who",
  "careers",
  "pays",
  "education",
  "cost",
  "plan",
])

export const stateLabels = (t: TFunction, stageId?: string): Record<string, string> => ({
  not_started: t("stateNotStarted", "Not started"),
  in_progress: t("stateInProgress", "In progress"),
  complete:
    stageId !== undefined && VIEWED_STAGE_IDS.has(stageId)
      ? t("stateSeen", "Seen")
      : t("stateDone", "Done"),
  skipped: t("stateSkipped", "Skipped"),
})
