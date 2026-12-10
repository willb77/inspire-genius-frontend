import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { DiscoveryJourney } from "@/types/career-discovery"
import { nextStageAfter } from "@/lib/career-discovery/nextStage"
import { STAGE_ROUTES } from "./stageRoutes"

/**
 * "Next: {stage}" — the server's next action as a card with one link.
 *
 * Extracted from JourneyPage unchanged (same keys, classes and element tree), so
 * the journey page renders the same DOM. Phase C-a also renders it from
 * DiscoveryShell above the other pages when `careers_jobs_flow` is on.
 * CSA: docs/analysis/2026-11-25-careers-jobs-c-a-next-card-build-csa.md (monorepo).
 *
 * `after` is the stage of the page the card sits above: the card then names the
 * step after it (CSA: docs/analysis/2026-12-09-careers-jobs-next-banner-csa.md).
 * Without it (the journey page) it names the first unfinished step, as before.
 */
export function NextCard({
  journey,
  after = null,
  slim = false,
}: {
  journey: DiscoveryJourney
  after?: string | null
  /** QW4: one line (text + link) instead of the card; used above Discovery pages. */
  slim?: boolean
}) {
  const { t } = useTranslation("careerDiscoveryPages")
  const next = nextStageAfter(journey, after)
  if (!next) return null
  if (slim) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-medium">{t("journeyNext", { defaultValue: "Next: {{name}}", name: next.name })}</span>
        <Link className="font-medium text-primary underline underline-offset-2" to={STAGE_ROUTES[next.id]}>
          {t("journeyGoTo", { defaultValue: "Go to {{name}}", name: next.name })}
        </Link>
      </p>
    )
  }
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{t("journeyNext", { defaultValue: "Next: {{name}}", name: next.name })}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">{next.question}</p>
        <Button asChild size="sm">
          <Link to={STAGE_ROUTES[next.id]}>{t("journeyGoTo", { defaultValue: "Go to {{name}}", name: next.name })}</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
