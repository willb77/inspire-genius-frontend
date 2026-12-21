import { useMemo, useState, type ReactNode } from "react"
import { Target } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import { useFitMatches } from "@/hooks/job-fit/useFitMatches"
import type { FitMethod } from "@/types/job-fit"
import {
  FitPageHeader,
  FitEmptyState,
  FitLoading,
  FitError,
  PartialProfileNote,
} from "@/components/fit/primitives"
import { partialCoverage } from "@/lib/job-fit/coverage"
import FitPurpose from "./FitPurpose"
import { FitHistoryPanel } from "./FitHistoryPanel"
import { FitNoPrismState } from "./FitNoPrismState"
import { ManagerFitViewsNotice } from "./ManagerFitViewsNotice"
import { TeamFitEntry } from "./TeamFitEntry"
import { displayFitPercent } from "@/components/fit/fit"
import { FitMatchList } from "@/components/fit/FitMatchList"
import { useJobFitComponentsEnabled } from "@/hooks/switches/useJobFitComponentsEnabled"
import { useMyTargets } from "@/hooks/goals/useGoalTargets"
import { useGoalTargetsEnabled } from "@/hooks/switches/useGoalTargetsEnabled"
import { useSavedJobsEnabled } from "@/hooks/job-fit/useSavedJobs"
import type { FitMatch } from "@/types/job-fit"
import { MATCHES_PREVIEW_COUNT, previewRows } from "@/lib/job-fit/matchesPreview"
import { useFitComponents } from "@/hooks/job-fit/useFitComponents"
import {
  goalSortRank,
  orderRows,
  readOrder,
  writeOrder,
  type ListOrder,
} from "@/components/fit/components"

/**
 * Job-Fit home — the user's own PRISM profile ranked against every published
 * Job DNA, best-first. Each row links to a full per-role breakdown.
 */
// FIT-3 (owner, Q2): "Overall" means the Overall fit only, so the D4 method
// that is a PRISM formula says so.
function methodOptions(t: TFunction): { value: FitMethod; label: string; hint: string }[] {
  return [
    {
      value: "gap",
      label: t("matchesPage.methodGapLabel", "Growth areas vs blueprint"),
      hint: t("matchesPage.methodGapHint", "Distance from the role's target profile"),
    },
    {
      value: "closeness",
      label: t("matchesPage.methodClosenessLabel", "PRISM closeness"),
      hint: t("matchesPage.methodClosenessHint", "Weighted similarity to the role"),
    },
  ]
}

function OrderToggle({ order, onChange }: { order: ListOrder; onChange: (o: ListOrder) => void }) {
  const { t } = useTranslation("jobFitPages")
  const options: { value: ListOrder; label: string }[] = [
    { value: "overall", label: t("matchesPage.orderOverall", "Overall fit") },
    { value: "prism", label: t("matchesPage.orderPrism", "PRISM fit") },
  ]
  return (
    <div className="inline-flex items-center gap-2 text-xs text-[#374151]">
      <span>{t("matchesPage.orderByLabel", "Order by:")}</span>
      <div
        role="radiogroup"
        aria-label={t("matchesPage.orderByAria", "Order by")}
        className="inline-flex rounded-lg border border-[#e5e7eb] bg-[#f9fafb] p-0.5"
      >
        {options.map((opt) => {
          const active = order === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.value)}
              className={
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors " +
                (active
                  ? "bg-white text-[#0D9488] shadow-sm"
                  : "text-[#6b7280] hover:text-[#374151]")
              }
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Decision D4 — let the user choose which scoring formula ranks their matches. */
function MethodToggle({
  method,
  onChange,
}: {
  method: FitMethod
  onChange: (m: FitMethod) => void
}) {
  const { t } = useTranslation("jobFitPages")
  return (
    <div
      role="radiogroup"
      aria-label={t("matchesPage.scoringMethod", "Scoring method")}
      className="inline-flex rounded-lg border border-[#e5e7eb] bg-[#f9fafb] p-0.5"
    >
      {methodOptions(t).map((opt) => {
        const active = method === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={opt.hint}
            onClick={() => onChange(opt.value)}
            className={
              "rounded-md px-3 py-1.5 text-xs font-medium transition-colors " +
              (active
                ? "bg-white text-[#0D9488] shadow-sm"
                : "text-[#6b7280] hover:text-[#374151]")
            }
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Careers and Jobs only (so it may call hooks the plain Job Fit page never
 * does): reads the saved targets with the SAME gates and query keys Favorites
 * already uses on this page, and renders the trimmed list via `render`.
 */
function PreviewedList({ rows, render }: { rows: FitMatch[]; render: (rows: FitMatch[]) => ReactNode }) {
  const { t } = useTranslation("jobFitPages")
  const savedOn = useSavedJobsEnabled()
  const targetsOn = useGoalTargetsEnabled()
  const targets = useMyTargets(savedOn && targetsOn)
  const [showAll, setShowAll] = useState(false)
  const targetIds = (targets.data ?? []).map((x) => x.jobId)
  const shown = previewRows(rows, targetIds, showAll)
  const hidden = rows.length - MATCHES_PREVIEW_COUNT
  return (
    <>
      {render(shown)}
      {hidden > 0 && (
        <div className="mt-3 text-center">
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
            className="rounded-lg border border-[#e5e7eb] bg-white px-4 py-2 text-sm font-semibold text-[#0D9488] hover:border-[#0D9488]"
          >
            {showAll
              ? t("matchesPage.showTop", { defaultValue: "Show top {{n}} only", n: MATCHES_PREVIEW_COUNT })
              : t("matchesPage.showAll", { defaultValue: "Show all {{n}} roles", n: rows.length })}
          </button>
        </div>
      )}
    </>
  )
}

/** `careersAndJobs`: rendered inside the Careers and Jobs page, so name it that (FitPurpose). */
export default function MatchesPage({ careersAndJobs = false }: { careersAndJobs?: boolean } = {}) {
  const { t } = useTranslation("jobFitPages")
  const [method, setMethod] = useState<FitMethod>("gap")
  const { data, isLoading, isError, gated, emptyReason } = useFitMatches(method)
  // Feeds Phase 2 — dark unless the server switch is on: no request, no chip,
  // no sort control, today's list exactly.
  const componentsOn = useJobFitComponentsEnabled()
  const [byGoals, setByGoals] = useState(false)
  const jobs = useMemo(
    () => (data ?? []).map((m) => ({ jobId: m.jobId, fitScore: displayFitPercent(m) })),
    [data],
  )
  const components = useFitComponents(jobs, componentsOn)
  // FIT-3: Overall fit is on exactly when the server answered in that shape.
  const overallOn = components.data?.mode === "overall"
  const [order, setOrderState] = useState<ListOrder>(readOrder)
  const setOrder = (o: ListOrder) => {
    setOrderState(o)
    writeOrder(o)
  }
  const rows = useMemo(() => {
    const list = overallOn ? orderRows(data ?? [], components.data?.jobs, order) : (data ?? [])
    if (!byGoals || !components.data) return list
    const jobsC = components.data.jobs
    // Stable: ties keep the fit order the list arrived in.
    return list
      .map((m, i) => ({ m, i }))
      .sort((a, b) => {
        const ca = jobsC[a.m.jobId]
        const cb = jobsC[b.m.jobId]
        const ra = goalSortRank(ca?.status === "ok" ? ca.goalAlignment : undefined)
        const rb = goalSortRank(cb?.status === "ok" ? cb.goalAlignment : undefined)
        return ra - rb || a.i - b.i
      })
      .map(({ m }) => m)
  }, [data, byGoals, components.data, overallOn, order])

  return (
    <div className="mx-auto max-w-4xl">
      <FitPageHeader
        icon={Target}
        title={t("matchesPage.title", "Your Role Matches")}
        description={t(
          "matchesPage.description",
          "How your behavioral profile lines up with open roles — ranked from closest match.",
        )}
      />

      <FitPurpose careersAndJobs={careersAndJobs} foldable={careersAndJobs} />

      {/* TS-4b: draws nothing unless a manager or coach scored this person on demand. */}
      <ManagerFitViewsNotice />
      <TeamFitEntry />

      <div className="mb-5 flex flex-wrap items-center justify-end gap-3">
        {componentsOn && (
          <label className="inline-flex items-center gap-2 text-xs text-[#374151]">
            <input
              type="checkbox"
              checked={byGoals}
              onChange={(e) => setByGoals(e.target.checked)}
              disabled={components.isError}
            />
            {t("matchesPage.sortByGoals", "Sort by my goals")}
          </label>
        )}
        {overallOn && <OrderToggle order={order} onChange={setOrder} />}
        <MethodToggle method={method} onChange={setMethod} />
      </div>

      {componentsOn && components.isError && (
        <p role="alert" className="mb-3 text-xs text-[#6b7280]">
          {t("matchesPage.goalsReadError", "Couldn't read your goals — sorted by fit.")}
        </p>
      )}

      {(() => {
        const list = (shownRows: FitMatch[]) => (
          <FitMatchList
            variant="career"
            matches={shownRows}
            components={components.data?.jobs}
            state={{ isLoading, isError, gated, gatedHidesRows: false }}
            slots={{
              loading: <FitLoading
                  label={t("matchesPage.loading", "Matching your profile to open roles…")}
                />,
              error: (
                <FitError>
                  {t(
                    "matchesPage.loadError",
                    "We couldn't load your matches right now. Please try again in a moment.",
                  )}
                </FitError>
              ),
              // FIT-1: matching switched off platform-side is not "no roles".
              gated: (
                <FitEmptyState>
                  {t(
                    "matchesPage.gated",
                    "Role matching is paused for now. It's a deliberate hold, not a problem with your profile — your matches will appear here once it's switched back on.",
                  )}
                </FitEmptyState>
              ),
              gatedNote: (
                <p role="note" className="mb-3 text-xs text-[#6b7280]">
                  {t(
                    "matchesPage.gatedNote",
                    "Role matching is still in limited release, so treat these as a first draft rather than a settled read.",
                  )}
                </p>
              ),
              // NP3 (N1-a): an empty list for want of PRISM is not "no roles".
              empty:
                emptyReason === "no_prism" ? (
                  <FitNoPrismState surface="matches" />
                ) : (
                  <FitEmptyState>
                    {t(
                      "matchesPage.empty",
                      "No published roles are available to match against yet. Check back once your organization publishes role blueprints.",
                    )}
                  </FitEmptyState>
                ),
              // BP-F5: one explanation for the page, from the first partial row.
              beforeList: <PartialProfileNote coverage={(data ?? []).find((m) => partialCoverage(m))} />,
            }}
          />
        )
        return careersAndJobs ? <PreviewedList rows={rows} render={list} /> : list(rows)
      })()}

      {/* JS-3 — every fit read and every save, from the server */}
      <FitHistoryPanel anchorId={careersAndJobs ? "fit-reports" : undefined} />
    </div>
  )
}
