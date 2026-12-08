/**
 * Practitioner Client Development Studio — click a Career and Job Match tile and
 * see WHY it fits: the role's blueprint spider with the client's PRISM spider on
 * top of it.
 *
 * What is drawn, and what is not:
 *   - The role side is the published blueprint (`GET /v1/blueprint/job-dna/{id}`):
 *     its eight behaviours as the spider, and all 22 dimensions in the table.
 *   - The client side is the client's PRISM behaviour profile as this workspace
 *     already holds it. It covers the EIGHT behaviours only — the workspace has no
 *     per-dimension aptitude or core-trait scores for the client, so those rows
 *     show the role's benchmark with no client value, and say so.
 *   - If the client's profile is withheld (not shared) the spider shows the role
 *     alone and says why. An empty client shape would read as "zero fit".
 *   - Job DNA reads are scoped to the caller's own organisation plus the global
 *     library. A role from another organisation answers 404 here; that is said,
 *     not drawn as an empty chart.
 *
 * Read-only: nothing is saved, shared or sent from here.
 */
import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { BlueprintRadarChart } from "@/components/job-blueprint/shared/RadarChart"
import { useJobDnaDetail } from "@/hooks/job-blueprint/useJobDna"
import type { BehavioralProfile, FitEngineMatch } from "@/types/development"
import type { DimensionBenchmark } from "@/types/job-blueprint"
import { fitMatchCoverage } from "./fitEngineMatchCopy"

const ROLE_COLOR = "#127A8A"
const CLIENT_COLOR = "#C88B1B"

export interface FitOverlayDialogProps {
  match: FitEngineMatch | null
  memberName: string
  profile: BehavioralProfile
  onClose: () => void
}

/** The client's score for one blueprint behaviour: by id, else by name. */
function clientScore(profile: BehavioralProfile, b: DimensionBenchmark): number | null {
  const byId = profile.prism.find((p) => p.id === b.dimensionId)
  const byName = profile.prism.find((p) => p.label.toLowerCase() === b.dimensionName.toLowerCase())
  const hit = byName ?? byId
  return hit ? Math.round(hit.score) : null
}

function DimensionRows({
  title,
  rows,
  client,
}: {
  title: string
  rows: DimensionBenchmark[]
  client?: (b: DimensionBenchmark) => number | null
}) {
  if (rows.length === 0) return null
  return (
    <div>
      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h4>
      <table className="w-full text-xs">
        <tbody>
          {rows.map((b) => {
            const c = client ? client(b) : null
            return (
              <tr key={`${b.category}-${b.dimensionId}`} className="border-b border-slate-100 last:border-0">
                <td className="py-1 pr-2 text-slate-800">{b.dimensionName}</td>
                <td className="py-1 pr-2 text-right tabular-nums text-slate-600">{Math.round(b.finalBenchmarkPercent)}</td>
                <td className="w-12 py-1 text-right tabular-nums text-slate-600">{c === null ? "–" : c}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function FitOverlayDialog({ match, memberName, profile, onClose }: FitOverlayDialogProps) {
  const { t } = useTranslation("managerPages")
  const detail = useJobDnaDetail(match?.jobId ?? "")
  const role = detail.data
  const clientShared = profile.prism.length > 0

  const radar = useMemo(() => {
    if (!role) return []
    return role.behaviors.map((b) => {
      const c = clientScore(profile, b)
      const point: { dimension: string; [k: string]: string | number } = {
        dimension: b.dimensionName,
        role: Math.round(b.finalBenchmarkPercent),
      }
      if (clientShared && c !== null) point.client = c
      return point
    })
  }, [role, profile, clientShared])

  const status = (detail.error as { response?: { status?: number } } | null)?.response?.status
  const coverage = match ? fitMatchCoverage(match) : null

  return (
    <Dialog open={match !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto" data-testid="fit-overlay-dialog">
        <DialogHeader>
          <DialogTitle>
            {match?.roleTitle}
            {match ? <span className="ml-2 text-sm font-normal text-slate-500">{Math.round(match.fitScore)}% fit</span> : null}
          </DialogTitle>
          <DialogDescription>
            {t("fitOverlay.description", {
              defaultValue: "The role's blueprint and {{memberName}}'s PRISM behaviours, side by side.",
              memberName,
            })}
            {coverage
              ? ` ${t("fitOverlay.coverage", {
                  defaultValue: "The score rests on {{evaluated}} of {{total}} dimensions.",
                  evaluated: coverage.evaluated,
                  total: coverage.total,
                })}`
              : ""}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <div className="py-10 text-center text-sm text-slate-500">
            {t("fitOverlay.loading", { defaultValue: "Loading the role blueprint…" })}
          </div>
        ) : detail.isError || !role ? (
          <div role="alert" className="rounded-md border border-dashed p-6 text-center text-sm text-slate-600" data-testid="fit-overlay-unavailable">
            {status === 404
              ? t("fitOverlay.notVisible", {
                  defaultValue:
                    "This role's blueprint belongs to another organisation, so it can't be opened from your practice. The match score above is unaffected.",
                })
              : t("fitOverlay.failed", { defaultValue: "The role blueprint could not be loaded. Please try again in a moment." })}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-500">
              {[role.department, role.tier].filter(Boolean).join(" · ")}
            </p>

            {!clientShared && (
              <p role="note" className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900" data-testid="fit-overlay-not-shared">
                {t("fitOverlay.notShared", {
                  defaultValue: "{{memberName}}'s PRISM profile is not shared with you, so only the role's shape is drawn.",
                  memberName,
                })}
              </p>
            )}

            <BlueprintRadarChart
              data={radar}
              datasets={[
                { key: "role", name: role.roleTitle, color: ROLE_COLOR, fillOpacity: 0.25 },
                ...(clientShared ? [{ key: "client", name: memberName, color: CLIENT_COLOR, fillOpacity: 0.25 }] : []),
              ]}
              height={360}
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <DimensionRows title={t("fitOverlay.behaviours", { defaultValue: "Behaviours" })} rows={role.behaviors} client={clientShared ? (b) => clientScore(profile, b) : undefined} />
              <DimensionRows title={t("fitOverlay.aptitudes", { defaultValue: "Aptitudes" })} rows={role.aptitudes} />
              <DimensionRows title={t("fitOverlay.coreTraits", { defaultValue: "Core traits" })} rows={role.coreTraits} />
            </div>
            <p className="text-[11px] text-slate-500">
              {t("fitOverlay.columns", {
                defaultValue: "Columns: role benchmark, then {{memberName}}. Aptitudes and core traits have no client value here; the spider and the second column cover the eight PRISM behaviours.",
                memberName,
              })}
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
