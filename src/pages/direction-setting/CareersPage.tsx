import { useId, useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { ArrowRight, ChevronDown, Compass, Loader2, ListOrdered, Scale } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import {
  useCareerAreas,
  useRecordStageComplete,
} from "@/hooks/direction-setting/useJourney"
import { useMarketSalaries } from "@/hooks/direction-setting/useMarket"
import { SalaryRangeCard } from "@/pages/direction-setting/SalaryPage"
import type { CareerSkillLadder, RoleFamilyAffinity } from "@/types/direction-setting"
import { withPrism } from "@/lib/withPrism"
import { useGoalsCompactLayoutEnabled } from "@/hooks/switches/useGoalsCompactLayoutEnabled"

/**
 * Stage 3 — "what kind of work suits me?"
 *
 * Ranked role families, scored against the caller's PRISM. Three things this
 * page insists on:
 *
 * 1. **An empty result is not an error.** The backend answers 200 with
 *    `families: []` and a `note` when there's no PRISM on file — the normal
 *    state of someone who reached Stage 3 before Stage 1. The note is the copy;
 *    rendering a red failure box over it would be both wrong and discouraging.
 *    (`useCareerAreas` sets `retry: false` for exactly this reason: a real
 *    failure here is a real fault, worth surfacing straight away.)
 * 2. **Determinism is a feature, said out loud.** The same profile always
 *    produces the same ranking, and every number on the page is inspectable —
 *    the affinity, the distance it came from, and how many dimensions fed it.
 *    A user who can't tell whether a score is a measurement or a mood has no
 *    reason to trust it.
 * 3. **A ranking is a shortlist, not a verdict.** Nothing here says a person
 *    can't do the work at the bottom of the list — it says which families ask
 *    for less adaptation from how they already prefer to work.
 */

/**
 * Pivot-difficulty bands. The backend owns the vocabulary, so this is a lookup
 * with a neutral default rather than an exhaustive union — an unrecognised band
 * renders plainly instead of disappearing.
 */
const PIVOT_CLASS: Record<string, string> = {
  low: "bg-emerald-100 text-emerald-800 border-emerald-200",
  easy: "bg-emerald-100 text-emerald-800 border-emerald-200",
  moderate: "bg-amber-100 text-amber-800 border-amber-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  high: "bg-orange-100 text-orange-800 border-orange-200",
  hard: "bg-orange-100 text-orange-800 border-orange-200",
}

/** Plain-language read of a band, so the badge isn't jargon on its own. */
const PIVOT_MEANING_KEY: Record<string, string> = {
  low: "close",
  easy: "close",
  moderate: "stretch",
  medium: "stretch",
  high: "gear",
  hard: "gear",
}

function bandKey(band: string): string {
  return band.trim().toLowerCase()
}

function FamilyRow({ family, rank }: { family: RoleFamilyAffinity; rank: number }) {
  const { t } = useTranslation("directionPages")
  const key = bandKey(family.pivotDifficulty)
  const pivotMeanings: Record<string, string> = {
    close: t("careers.pivotMeaning.close", "close to how you already work"),
    stretch: t("careers.pivotMeaning.stretch", "a real but ordinary stretch"),
    gear: t("careers.pivotMeaning.gear", "a deliberate change of gear"),
  }
  return (
    <li className="rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-muted text-xs font-medium text-muted-foreground">
          {rank}
        </span>
        <span className="font-medium">{family.family}</span>
        <Badge className={cn("border", PIVOT_CLASS[key])}>
          {t("careers.pivotBadge", {
            defaultValue: "{{difficulty}} pivot",
            difficulty: family.pivotDifficulty,
          })}
        </Badge>
        <span className="ml-auto text-sm text-muted-foreground">
          {t("careers.affinityOutOf100", {
            defaultValue: "{{score}} / 100",
            score: Math.round(family.affinity),
          })}
        </span>
      </div>

      <Progress
        className="mt-3"
        value={family.affinity}
        aria-label={t("careers.familyAffinityAria", {
          defaultValue: "{{family}} affinity",
          family: family.family,
        })}
      />

      <p className="mt-2 text-sm text-muted-foreground">
        {t("careers.familyScoreDetail", {
          defaultValue:
            "{{meaning}} — scored across {{dimensions}} of your behavioural dimensions, at a distance of {{distance}} from the family's profile.",
          meaning:
            pivotMeanings[PIVOT_MEANING_KEY[key]] ??
            t(
              "careers.pivotMeaning.default",
              "moving into this asks for some adaptation"
            ),
          dimensions: family.dimensionsConsidered,
          distance: family.distance.toFixed(2),
        })}
      </p>
    </li>
  )
}

/** No PRISM on file. The backend explains why; we add the way out. */
function NoDataYet({ note, compact = false }: { note: ReactNode; compact?: boolean }) {
  const { t } = useTranslation("directionPages")
  return (
    <Card className="border-dashed">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{t("careers.nothingToRankYet", "Nothing to rank yet")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <p>{note}</p>
        {!compact && <p>
          {t("careers.thisStageWorksByComparing", "This stage works by comparing how you prefer to work against what each kind of role tends to ask for — so it needs your side of that comparison before it can say anything worth reading. Nothing here is lost in the meantime.")}
        </p>}
        <Button asChild>
          <Link to={ROUTES.DIRECTION_SETTING.ESTABLISH}>
            {withPrism(t("careers.addYourPrism", "Add your PRISM"))}
            <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

/**
 * DS-2 (Goals/Direction consolidation): the Career areas page under the compact
 * layout (`goals_compact_layout` ON). Same query, same families, same order, the
 * same numbers: nothing is removed, the repeats are folded.
 *
 *  - one-line sub and footer instead of two long explainers;
 *  - each row's "scored across N dimensions, at a distance of D" sentence is behind
 *    a per-row "Score Method" pill, closed by default (still one click away);
 *  - the separate ladder grid is merged into that pill's panel for the family it
 *    belongs to (the server only returns ladders for families it also ranked);
 *  - each row has a "Salary" pill that opens the area's pay (the Salary page's
 *    range card, compacted), and the rows sit at most three to a line;
 *  - the no-PRISM card keeps its note and its way out, and drops the paragraph
 *    that restated the note.
 * The stage-3 writer (`useRecordStageComplete("3", …)`) is called by `CareersPage`
 * above this branch, on the same value, so it fires exactly as it does today.
 */
/** One pill that opens a panel under the row (`aria-expanded` / `aria-controls`). */
function RowPill({
  label,
  open,
  controls,
  onToggle,
}: {
  label: string
  open: boolean
  controls: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        open ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground",
      )}
    >
      {label}
      <ChevronDown className={cn("h-3 w-3 transition-transform", open && "rotate-180")} aria-hidden />
    </button>
  )
}

/**
 * The career area's pay, in the Salary page's own range card, compacted. Mounted
 * only once the Salary pill has been opened, so the pay request is made on the
 * first click and not on page load; it is the Salary page's own query, so the
 * two share one cache entry. An area with no wage data says so and never `$0`.
 */
function AreaSalary({ family }: { family: string }) {
  const { t } = useTranslation("directionPages")
  const { data, isLoading, isError } = useMarketSalaries()
  if (isLoading) {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        {t("careers.compact.salaryLoading", "Loading pay data…")}
      </p>
    )
  }
  if (isError) {
    return (
      <p role="alert" className="text-xs text-muted-foreground">
        {t("careers.compact.salaryError", "We couldn't load pay data. Try again in a moment.")}
      </p>
    )
  }
  const area = data?.areas.find((a) => a.family === family)
  if (!area?.range) {
    return (
      <p className="text-xs text-muted-foreground">
        {area?.note ?? t("salary.noWageDataAreaYet", "No wage data on file for this career area yet.")}{" "}
        {t("salary.compact.noFigureShort", "A gap in our data, not a statement about pay.")}
      </p>
    )
  }
  return <SalaryRangeCard role={family} range={area.range} compact />
}

function CompactFamilyRow({
  family,
  rank,
  ladder,
}: {
  family: RoleFamilyAffinity
  rank: number
  ladder?: CareerSkillLadder
}) {
  const { t } = useTranslation("directionPages")
  const [scoreOpen, setScoreOpen] = useState(false)
  const [salaryOpen, setSalaryOpen] = useState(false)
  const scorePanelId = useId()
  const salaryPanelId = useId()
  const key = bandKey(family.pivotDifficulty)
  const pivotMeanings: Record<string, string> = {
    close: t("careers.pivotMeaning.close", "close to how you already work"),
    stretch: t("careers.pivotMeaning.stretch", "a real but ordinary stretch"),
    gear: t("careers.pivotMeaning.gear", "a deliberate change of gear"),
  }
  return (
    <li className="rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-muted text-[11px] font-medium text-muted-foreground">
          {rank}
        </span>
        <span className="text-sm font-medium">{family.family}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <Badge className={cn("border px-1.5 py-0 text-[11px]", PIVOT_CLASS[key])}>
          {t("careers.pivotBadge", {
            defaultValue: "{{difficulty}} pivot",
            difficulty: family.pivotDifficulty,
          })}
        </Badge>
        <span className="ml-auto text-xs text-muted-foreground">
          {t("careers.affinityOutOf100", {
            defaultValue: "{{score}} / 100",
            score: Math.round(family.affinity),
          })}
        </span>
      </div>

      <Progress
        className="mt-2 h-1.5"
        value={family.affinity}
        aria-label={t("careers.familyAffinityAria", {
          defaultValue: "{{family}} affinity",
          family: family.family,
        })}
      />

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <RowPill
          label={t("careers.compact.salary", "Salary")}
          open={salaryOpen}
          controls={salaryPanelId}
          onToggle={() => setSalaryOpen((o) => !o)}
        />
        <RowPill
          label={t("careers.compact.scoreMethod", "Score Method")}
          open={scoreOpen}
          controls={scorePanelId}
          onToggle={() => setScoreOpen((o) => !o)}
        />
      </div>

      <div id={salaryPanelId} hidden={!salaryOpen} className="mt-2" data-testid="career-salary">
        {salaryOpen && <AreaSalary family={family.family} />}
      </div>

      <div id={scorePanelId} hidden={!scoreOpen} className="mt-2 space-y-3">
        <p className="text-sm text-muted-foreground">
          {t("careers.familyScoreDetail", {
            defaultValue:
              "{{meaning}} — scored across {{dimensions}} of your behavioural dimensions, at a distance of {{distance}} from the family's profile.",
            meaning:
              pivotMeanings[PIVOT_MEANING_KEY[key]] ??
              t("careers.pivotMeaning.default", "moving into this asks for some adaptation"),
            dimensions: family.dimensionsConsidered,
            distance: family.distance.toFixed(2),
          })}
        </p>
        {ladder && (
          <div data-testid="career-ladder">
            <h3 className="flex items-center gap-1.5 text-sm font-medium">
              <ListOrdered className="h-4 w-4 text-muted-foreground" aria-hidden />
              {t("careers.howYouDActuallyGet", "How you'd actually get there")}
            </h3>
            <ol className="mt-2 space-y-2">
              {ladder.steps.map((step, i) => (
                <li key={step} className="flex gap-2 text-sm">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border bg-muted text-[11px] text-muted-foreground">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </li>
  )
}

function CompactCareers({
  families,
  ladders,
}: {
  families: RoleFamilyAffinity[]
  ladders: CareerSkillLadder[]
}) {
  const { t } = useTranslation("directionPages")
  return (
    <div className="space-y-6 p-6" data-testid="careers-compact">
      <header>
        <h1 className="text-2xl font-semibold">{t("careers.whatKindOfWorkSuits", "What kind of work suits you")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("careers.compact.sub", "A shortlist to explore, not a ceiling.")}
        </p>
      </header>

      {families.length === 0 ? (
        <NoDataYet
          compact
          note={withPrism(
            t(
              "careers.noPrismNote",
              "Add or complete your PRISM assessment and your career areas will appear here."
            )
          )}
        />
      ) : (
        <section aria-labelledby="career-families">
          <h2 id="career-families" className="mb-2 flex items-center gap-1.5 text-sm font-medium">
            <Compass className="h-4 w-4 text-muted-foreground" aria-hidden />
            {t("careers.roleFamiliesBestMatchFirst", "Role families, best match first")}
          </h2>
          <ul className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {families.map((family, i) => (
              <CompactFamilyRow
                key={family.family}
                family={family}
                rank={i + 1}
                ladder={ladders.find((l) => l.family === family.family)}
              />
            ))}
          </ul>
        </section>
      )}

      <footer className="border-t pt-4">
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {t("careers.compact.footer", "Same profile, same order — no model, no randomness.")}
        </p>
      </footer>
    </div>
  )
}

export default function CareersPage() {
  const { t } = useTranslation("directionPages")
  const { data, isLoading, isError } = useCareerAreas()
  // DS-2: the compact layout, ONLY when the `goals_compact_layout` server switch is on
  // (fails closed: loading, error and 404 read as off). Read here, with the other hooks.
  const compact = useGoalsCompactLayoutEnabled()

  // Ranked families, not a page view. With no PRISM on file the route returns
  // `families: []` plus a note explaining why — the page working correctly, but
  // no outcome, so the stage stays unstarted.
  useRecordStageComplete("3", (data?.families?.length ?? 0) > 0)

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("careers.workingOutWhichKindsOf", "Working out which kinds of work suit you…")}
        </div>
      </div>
    )
  }

  // `retry: false` means a failure lands here immediately. Say so plainly —
  // this is a fault on our side, not a gap in what the user has given us.
  if (isError || !data) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            {t("careers.weCouldnTWorkOut", "We couldn't work out your career areas just now. Refresh to try again — nothing you've added has been lost.")}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (compact) {
    return <CompactCareers families={data.families ?? []} ladders={data.skillLadders ?? []} />
  }

  const families = data.families ?? []
  const ladders = data.skillLadders ?? []
  const empty = families.length === 0

  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">{t("careers.whatKindOfWorkSuits", "What kind of work suits you")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("careers.familiesOfRolesOrderedBy", "Families of roles, ordered by how closely each one matches the way you already prefer to work. It's a shortlist to explore, not a ceiling — nothing further down this list is off-limits to you.")}
        </p>
      </header>

      {empty ? (
        <NoDataYet
          // CC-1: the server's `note` is English-only copy; this key says the same in every language.
          note={withPrism(
            t(
              "careers.noPrismNote",
              "Add or complete your PRISM assessment and your career areas will appear here."
            )
          )}
        />
      ) : (
        <>
          <section aria-labelledby="career-families">
            <div className="mb-2 flex items-baseline justify-between">
              <h2
                id="career-families"
                className="flex items-center gap-1.5 text-sm font-medium"
              >
                <Compass className="h-4 w-4 text-muted-foreground" aria-hidden />
                {t("careers.roleFamiliesBestMatchFirst", "Role families, best match first")}
              </h2>
              {data.dimensionsEvaluated !== undefined && (
                <span className="text-xs text-muted-foreground">
                  {t("careers.dimensionsEvaluated", {
                    defaultValue: "{{dimensions}} dimensions evaluated",
                    dimensions: data.dimensionsEvaluated,
                  })}
                </span>
              )}
            </div>
            <ul className="space-y-3">
              {families.map((family, i) => (
                <FamilyRow key={family.family} family={family} rank={i + 1} />
              ))}
            </ul>
          </section>

          {ladders.length > 0 && (
            <section aria-labelledby="career-ladders" className="space-y-3">
              <h2
                id="career-ladders"
                className="flex items-center gap-1.5 text-sm font-medium"
              >
                <ListOrdered className="h-4 w-4 text-muted-foreground" aria-hidden />
                {t("careers.howYouDActuallyGet", "How you'd actually get there")}
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {ladders.map((ladder) => (
                  <Card key={ladder.family}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{ladder.family}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ol className="space-y-2">
                        {ladder.steps.map((step, i) => (
                          <li key={step} className="flex gap-2 text-sm">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border bg-muted text-[11px] text-muted-foreground">
                              {i + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <footer className="space-y-2 border-t pt-4">
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {t("careers.thisRankingIsDeterministicThe", "This ranking is deterministic: the same profile always produces the same order. There's no model guessing here and no randomness — every number above comes from comparing your dimensions with the ones a family of roles tends to ask for, and you can see all of them.")}
        </p>
      </footer>
    </div>
  )
}
