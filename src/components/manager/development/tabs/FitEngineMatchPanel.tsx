/**
 * 3.3a — Careers tab on the fit engine (rendered only when
 * FIT_ENGINE_MATCHES_ENABLED; CareerMatchPanel stays the default).
 *
 * Shows the member's ranked roles from their own My fit: rank, role, score,
 * and when they last ran it. Deliberately NOT shown:
 *   - a tier / band / classification badge — the person's own Job Fit page no
 *     longer shows one (4.1 option D), and a manager acting on a label is a
 *     stronger use than the person reading it;
 *   - "Set as target" / "View gaps" — the Gaps tab's target picker belongs to
 *     3.2 and keeps reading the dossier until that ships;
 *   - an Internal / External toggle — every fit-engine role is a published
 *     benchmark, so there is one list (the old panel opened on an empty
 *     Internal view for everyone whose rows were all external, TDS-F-3.3a).
 *
 * Every non-ok state gets its own sentence. An empty list would say all of
 * them at once, and say none of them correctly.
 */
import { useState } from "react"
import { Info, TrendingUp } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { DEVELOPMENT_INPUT_DISCLAIMER } from "@/constants/development"
import type { BehavioralProfile, FitEngineMatch, FitEngineMatchesState, MemberFitMatches } from "@/types/development"
import { FitThermometer } from "@/components/fit/FitThermometer"
import { FitOverlayDialog } from "./FitOverlayDialog"
import { thermometerRowsFor } from "./fitThermometerRows"
import { useDevSkin } from "../skin"
import {
  fitMatchCoverage,
  fitStateMessage,
  formatAsOf,
  partialMatchesMessage,
} from "./fitEngineMatchCopy"
import { useTranslation } from "react-i18next"

export interface FitEngineMatchPanelProps {
  memberName: string
  result?: MemberFitMatches
  loading?: boolean
  /** The request itself failed (network, 5xx). Rendered, never swallowed. */
  error?: boolean
  /**
   * Practitioner mount only. When given, each tile opens the role-vs-client
   * spider overlay. Absent (manager and every other mount) ⇒ tiles are plain
   * cards exactly as before.
   */
  overlayProfile?: BehavioralProfile
}

/** BP-F5: "8 of 22 measured" beside a partial-profile score; nothing otherwise. */
function CoverageLabel({ match }: { match: FitEngineMatch }) {
  const { t } = useTranslation("managerPages")
  const p = fitMatchCoverage(match)
  if (!p) return null
  return (
    <span className="ml-1 text-[11px] font-normal text-amber-700" data-testid="fit-match-coverage">{t("fitEngineMatchPanel.ofMeasured", { defaultValue: "{{evaluated}} of {{total}} measured", evaluated: p.evaluated, total: p.total })}</span>
  )
}

/**
 * The fit thermometer for one card. Draws only when the server sent rows for it
 * (a practitioner caller, a role the client has opened); nothing otherwise.
 * Marker and measured-coverage note only: no band names, no decision wording.
 */
function MatchThermometer({ match }: { match: FitEngineMatch }) {
  const rows = thermometerRowsFor(match.dimensions)
  if (!rows) return null
  return (
    <div className="px-4 pb-4" data-testid="fit-match-thermometer">
      <FitThermometer rows={rows} showBands={false} />
    </div>
  )
}

export function FitEngineMatchPanel({ memberName, result, loading, error, overlayProfile }: FitEngineMatchPanelProps) {
  const { t } = useTranslation("managerPages")
  const [selected, setSelected] = useState<FitEngineMatch | null>(null)
  const sk = useDevSkin()

  if (loading) {
    return <div className={cn("py-10 text-center text-sm", sk.text400)}>{t("fitEngineMatchPanel.loadingMatches", { defaultValue: "Loading matches…" })}</div>
  }

  const state: FitEngineMatchesState = error || !result ? "unavailable" : result.state
  const asOf = formatAsOf(result?.asOf ?? null)
  // BP-F5: one member, one PRISM — the first partial match speaks for the list.
  const partial = result?.matches.map(fitMatchCoverage).find((p) => p !== null) ?? null

  return (
    <div className="space-y-4">
      <p className={cn("flex items-start gap-1.5 rounded-md p-2.5 text-[11px]", sk.bgMuted50, sk.text500)}>
        <Info className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", sk.text400)} aria-hidden="true" />
        <span>{DEVELOPMENT_INPUT_DISCLAIMER}</span>
      </p>

      {state !== "ok" ? (
        <Card className="border-dashed">
          <CardContent
            className={cn("p-6 text-center text-sm", sk.text500)}
            data-testid={`fit-matches-${state}`}
            role={state === "unavailable" ? "alert" : undefined}
          >
            {fitStateMessage(state, memberName, result?.missingCategories ?? [])}
          </CardContent>
        </Card>
      ) : (
        <>
          <p className={cn("text-xs", sk.text500)} data-testid="fit-matches-as-of">{t("fitEngineMatchPanel.fromSOwnMyFit", { defaultValue: "From {{memberName}}’s own My fit", memberName })}{asOf ? t("fitEngineMatchPanel.asOf", { defaultValue: ", as of {{asOf}}", asOf }) : ""}.
          </p>
          {partial && (
            // BP-F5: say what a partial-profile score rests on, once.
            <p role="note" className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900" data-testid="fit-matches-partial">
              {partialMatchesMessage(memberName, partial)}
            </p>
          )}
          {result && result.matches.length > 0 ? (
            <ol className="grid gap-3 lg:grid-cols-2">
              {result.matches.map((m) => (
                <li key={m.jobId}>
                  <Card
                    data-testid="fit-match-item"
                    {...(overlayProfile
                      ? {
                          role: "button",
                          tabIndex: 0,
                          "aria-label": `${m.roleTitle}: compare with ${memberName}`,
                          onClick: () => setSelected(m),
                          onKeyDown: (e: React.KeyboardEvent) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault()
                              setSelected(m)
                            }
                          },
                          className: "cursor-pointer transition-shadow hover:shadow-md focus-visible:outline focus-visible:outline-2",
                        }
                      : {})}
                  >
                    <CardContent className="flex items-center justify-between gap-2 p-4">
                      <span className={cn("text-sm font-medium", sk.text900)}>
                        <span className={cn("mr-1.5", sk.text400)}>#{m.rank}</span>
                        {m.roleTitle}
                      </span>
                      <span className={cn("inline-flex items-center gap-1 text-sm font-semibold", sk.text700)}>
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                        {Math.round(m.fitScore)}%
                        <CoverageLabel match={m} />
                      </span>
                    </CardContent>
                    <MatchThermometer match={m} />
                  </Card>
                </li>
              ))}
            </ol>
          ) : (
            <Card className="border-dashed">
              <CardContent className={cn("p-6 text-center text-sm", sk.text500)} data-testid="fit-matches-no-roles">{t("fitEngineMatchPanel.sMyFitHadNo", { defaultValue: "{{memberName}}’s My fit had no published roles to compare against.", memberName })}</CardContent>
            </Card>
          )}
        </>
      )}
      {overlayProfile && (
        <FitOverlayDialog
          match={selected}
          memberName={memberName}
          profile={overlayProfile}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}
