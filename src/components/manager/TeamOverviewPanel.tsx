import { AlertTriangle } from "lucide-react"
import { useTranslation } from "react-i18next"

import { V2Card, SectionLabel } from "@/components/v2"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { withPrism } from "@/lib/withPrism"
import { QUADRANT_CONFIG } from "@/constants/prism"
import { useManagerTeamPrismSummary } from "@/hooks/manager/useManagerTeam"
import { readSummary } from "./teamOverviewSummary"

/**
 * The manager's Team overview: team size, how many direct reports have a PRISM
 * result and how many do not, and the spread of primary colours among those who
 * do. Counts and distribution only, from one endpoint. No names, no per-person
 * scores, no sample or fallback numbers.
 *
 * Five states, each with its own words, because collapsing them is how a failed
 * call comes to look like a quiet team:
 *   loading          skeleton, no numbers
 *   error            rendered as an alert with a retry; says it is an error
 *   empty team       the query ran and this manager has no direct reports
 *   none assessed    people exist, nobody has a PRISM result; no bars of zeros
 *   partial / full   counts plus the distribution
 *
 * "Not shared with you" (optional `distribution.withheld`) counts people who
 * have a PRISM result but have not shared it with this manager, where their
 * organisation lets members decide. They are assessed, so they are never shown
 * as "Not assessed", and they are never folded into a colour.
 *
 * "Not assessed" is its own count and is never folded into a colour. The
 * stored fourth bucket is a legacy column name for the Red quadrant and is
 * labelled Red; the word Orange is never shown.
 */

export function TeamOverviewPanel() {
  const { t } = useTranslation("managerPages")
  const q = useManagerTeamPrismSummary()

  const heading = (
    <h2 className="font-serif text-lg text-ink">{t("teamOverview.title", { defaultValue: "Team overview" })}</h2>
  )

  if (q.isLoading) {
    return (
      <V2Card className="space-y-3 p-5">
        {heading}
        <div role="status" aria-label={t("teamOverview.loading", { defaultValue: "Loading team overview" })}>
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      </V2Card>
    )
  }

  const summary = q.error ? null : readSummary(q.data)

  if (q.error || !summary) {
    const detail = q.error
      ? ((q.error as Error)?.message ?? t("teamOverview.noResponse", { defaultValue: "The service did not respond." }))
      : t("teamOverview.unexpected", { defaultValue: "The service returned a response that could not be read." })
    return (
      <V2Card className="p-5">
        {heading}
        <div role="alert" className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
            <div className="space-y-2">
              <p className="text-sm font-medium text-red-900">
                {t("teamOverview.errorTitle", { defaultValue: "The team overview could not be loaded." })}
              </p>
              <p className="text-sm text-red-800">{detail}</p>
              <p className="text-sm text-red-800">
                {t("teamOverview.errorNote", { defaultValue: "This is an error, not an empty team. Nothing here should be read as a statement about the people you manage." })}
              </p>
              <Button variant="outline" size="sm" onClick={() => void q.refetch()}>
                {t("teamOverview.retry", { defaultValue: "Try again" })}
              </Button>
            </div>
          </div>
        </div>
      </V2Card>
    )
  }

  if (summary.total === 0) {
    return (
      <V2Card className="p-5">
        {heading}
        <p className="mt-3 text-sm text-muted-foreground">
          {t("teamOverview.emptyTeam", { defaultValue: "Nobody is assigned to you yet. An administrator assigns direct reports." })}
        </p>
      </V2Card>
    )
  }

  const stats = [
    { key: "size", label: t("teamOverview.teamSize", { defaultValue: "Team size" }), value: summary.total, hint: t("teamOverview.teamSizeHint", { defaultValue: "direct reports" }) },
    { key: "assessed", label: t("teamOverview.assessed", { defaultValue: "PRISM assessed" }), value: summary.assessed_count, hint: t("teamOverview.assessedHint", { defaultValue: "have a PRISM result" }) },
    { key: "notAssessed", label: t("teamOverview.notAssessed", { defaultValue: "Not assessed" }), value: summary.not_assessed_count, hint: t("teamOverview.notAssessedHint", { defaultValue: "no PRISM result on file" }) },
  ]

  const d = summary.distribution
  // People who have a PRISM result but have not shared it with this manager.
  // Counted in `assessed_count`, never in a colour. Absent from the response → 0,
  // and the panel renders exactly as it did before the field existed.
  const withheld = d.withheld ?? 0
  const sharedCount = summary.assessed_count - withheld
  const rows = [
    { key: "gold", label: t("teamOverview.colourGold", { defaultValue: "Gold" }), count: d.gold, colour: QUADRANT_CONFIG[4].color },
    { key: "green", label: t("teamOverview.colourGreen", { defaultValue: "Green" }), count: d.green, colour: QUADRANT_CONFIG[1].color },
    { key: "blue", label: t("teamOverview.colourBlue", { defaultValue: "Blue" }), count: d.blue, colour: QUADRANT_CONFIG[2].color },
    // The stored column is named `orange`; the quadrant is Red.
    { key: "red", label: t("teamOverview.colourRed", { defaultValue: "Red" }), count: d.orange, colour: QUADRANT_CONFIG[3].color },
  ]

  return (
    <V2Card className="space-y-4 p-5">
      {heading}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.key} data-testid={`team-overview-${s.key}`} className="rounded-xl border border-border/60 p-4">
            <SectionLabel>{withPrism(s.label)}</SectionLabel>
            <p className="mt-1 font-serif text-[30px] leading-none text-ink">{s.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{withPrism(s.hint)}</p>
          </div>
        ))}
      </div>

      {summary.assessed_count === 0 ? (
        <p className="text-sm text-muted-foreground">
          {withPrism(t("teamOverview.noneAssessed", { defaultValue: "None of your direct reports has a PRISM result on file yet, so there is no distribution to show." }))}
        </p>
      ) : sharedCount === 0 ? (
        <p className="text-sm text-muted-foreground">
          {withPrism(t("teamOverview.noneShared", { defaultValue: "Your direct reports who have a PRISM result have not shared it with you, so there is no distribution to show." }))}
        </p>
      ) : (
        <div>
          <SectionLabel>{withPrism(t("teamOverview.distributionTitle", { defaultValue: "PRISM distribution" }))}</SectionLabel>
          <ul className="mt-2 space-y-2">
            {rows.map((r) => (
              <li key={r.key} data-testid={`team-overview-dist-${r.key}`} className="flex items-center gap-3 text-sm">
                <span className="w-16 shrink-0 text-ink">{r.label}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${(r.count / sharedCount) * 100}%`, backgroundColor: r.colour }}
                  />
                </span>
                <span className="w-8 shrink-0 text-end font-medium text-ink">{r.count}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            {withPrism(t("teamOverview.distributionNote", { defaultValue: "Primary colour of each assessed person's latest PRISM result. People with no result are counted under Not assessed, never in a colour." }))}
          </p>
        </div>
      )}

      {withheld > 0 && (
        <div data-testid="team-overview-withheld" className="rounded-xl border border-dashed border-border/60 p-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-ink">{t("teamOverview.notShared", { defaultValue: "Not shared with you" })}</span>
            <span className="font-medium text-ink">{withheld}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {withPrism(t("teamOverview.notSharedNote", { defaultValue: "These people have a PRISM result but have chosen not to share it with you. They are counted as assessed, never in a colour." }))}
          </p>
        </div>
      )}
    </V2Card>
  )
}

export default TeamOverviewPanel
