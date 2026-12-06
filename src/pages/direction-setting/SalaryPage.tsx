import { useId, useState } from "react"
import {
  ArrowRight,
  ChevronDown,
  CircleDashed,
  Info,
  Loader2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ROUTES } from "@/constants/routes"
import { cn } from "@/lib/utils"
import { useGoalsCompactLayoutEnabled } from "@/hooks/switches/useGoalsCompactLayoutEnabled"
import { useRecordStageComplete } from "@/hooks/direction-setting/useJourney"
import { useMarketSalaries } from "@/hooks/direction-setting/useMarket"
import type {
  MarketArea,
  MarketOccupation,
  MarketOutlook,
} from "@/types/direction-setting"

/**
 * Stage 4 — "What does that pay?"
 *
 * The stage that puts a number next to each career area the previous step
 * turned up, so nobody spends three months retraining towards something that
 * can't cover their rent.
 *
 * ## The constraint this file exists to enforce
 *
 * **A range, with its source and its date. Never a point estimate.**
 *
 * Someone reads a salary figure on a page like this and then signs a lease, or
 * turns down an offer, or tells their partner it's going to be fine. A single
 * number implies a precision that market data does not have, and an undated one
 * is a rumour with a font. So `SalaryRange` below requires `low`, `median`,
 * `high`, `source` and `asOf` — a bare median is not expressible in the type,
 * and `SalaryRangeCard` additionally refuses at runtime if the provenance is
 * blank or the bounds are out of order, because the data arrives from an API
 * and types stop at the network boundary.
 *
 * That is a correctness guard. Please don't relax it to make a layout easier.
 *
 * ## Where the numbers come from, and why the page says so
 *
 * `GET /market/salaries` (via `useMarketSalaries`) prices the same career areas
 * Stage 3 ranked. Today the provider is a **curated static table** approximating
 * BLS OEWS May 2024, with employment projections on a `2023-2033` horizon, and
 * every payload states as much in its own `source` and `asOf` strings. Those are
 * rendered next to every figure on this page, not tucked into a tooltip: the
 * difference between a planning aid and an implied forecast is very largely
 * whether the reader can see the vintage. When a licensed provider is
 * configured the same fields start carrying its attribution, and nothing here
 * changes.
 *
 * ## Absence
 *
 * There is deliberately **no fallback figure** anywhere in this path. An
 * occupation we hold no wage series for arrives as `salary: null`, and an area
 * with nothing behind it arrives as `range: null` plus a sentence saying so.
 * (GRANT's old `_FALLBACK`, which invented $38,000 for anything it didn't
 * recognise, was retired this phase for exactly this reason.) So a null renders
 * as an explained gap — never as `$0`, never as a greyed-out example, and never
 * silently dropped from the list.
 *
 * Growth is signed. Some occupations are shrinking — one in today's table sits
 * at −5% — and it renders as a fall rather than being clamped at zero or hidden.
 */

/* ────────────────────────────────────────────────────────────────────────────
 * The shape the market adapter fills.
 * ──────────────────────────────────────────────────────────────────────────── */

/**
 * A pay range with the provenance that makes it usable.
 *
 * Every field below is required on purpose. Adding `median?: number` alone, or
 * dropping `source`, would let a point estimate through — which is the one
 * outcome this type exists to prevent. The backend's `WageRange` requires the
 * same five fields for the same reason, so the contract holds at both ends.
 */
export type SalaryRange = {
  /** Lower bound of the reported range, in whole currency units. */
  low: number
  median: number
  /** Upper bound of the reported range, in whole currency units. */
  high: number
  /** Who published it, named plainly enough that a reader could go and check. */
  source: string
  /** ISO date (`YYYY-MM` or `YYYY-MM-DD`) the source was published or refreshed. */
  asOf: string
  /** ISO 4217. Defaults to USD when the adapter doesn't say. */
  currency?: string
  /** Where the range applies. A national figure and a city figure differ a lot. */
  region?: string
  /** Which occupation sets each end of a family roll-up. Absent on a single occupation. */
  lowOccupation?: { soc: string; title: string } | null
  highOccupation?: { soc: string; title: string } | null
}

export type RoleSalary = {
  /** The career area or role family this range belongs to. */
  role: string
  range: SalaryRange
}

/* ────────────────────────────────────────────────────────────────────────────
 * Presentation.
 * ──────────────────────────────────────────────────────────────────────────── */

type TFn = ReturnType<typeof useTranslation>["t"]

const monthNames = (t: TFn): string[] => [
  t("salary.months.january", "January"),
  t("salary.months.february", "February"),
  t("salary.months.march", "March"),
  t("salary.months.april", "April"),
  t("salary.months.may", "May"),
  t("salary.months.june", "June"),
  t("salary.months.july", "July"),
  t("salary.months.august", "August"),
  t("salary.months.september", "September"),
  t("salary.months.october", "October"),
  t("salary.months.november", "November"),
  t("salary.months.december", "December"),
]

/**
 * "2026-06-01" → "June 2026". Fixed month names rather than `toLocaleDateString`
 * so the rendered vintage is identical everywhere and in tests.
 *
 * Anything that isn't a `YYYY-MM` date is returned untouched, which is a
 * passthrough rather than a fallback: a family roll-up spanning vintages arrives
 * as `"mixed: 2024-05, 2023-10"`, and an outlook arrives as a projection window
 * like `"2023-2033"`. Both read more honestly as written than as a guessed month.
 */
function formatAsOf(asOf: string, t: TFn): string {
  const match = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(asOf)
  if (!match) return asOf
  const month = monthNames(t)[Number(match[2]) - 1]
  return month
    ? t("salary.asOfMonthYear", {
        defaultValue: "{{month}} {{year}}",
        month,
        year: match[1],
      })
    : asOf
}

function formatMoney(value: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value)
}

/**
 * A signed percentage, with the sign kept.
 *
 * `-5` renders as `-5%`, not `5%` and not `0%`. A projection that can only be
 * positive is a brochure, and a shrinking occupation is exactly the thing
 * somebody re-planning their working life needs told.
 */
function formatGrowth(pct: number): string {
  const rounded = Math.round(pct * 10) / 10
  return `${rounded > 0 ? "+" : ""}${rounded}%`
}

/** Where the median sits within the range, as a percentage. Clamped for safety. */
function medianOffset(range: SalaryRange): number {
  const span = range.high - range.low
  if (span <= 0) return 50
  const pct = ((range.median - range.low) / span) * 100
  return Math.min(100, Math.max(0, pct))
}

/**
 * One role's pay range.
 *
 * Renders low / median / high with the source and vintage attached, or refuses
 * to render numbers at all when the provenance is missing or the bounds are
 * incoherent. Refusing is the correct behaviour: an unsourced number here is
 * worse than a gap, because a gap doesn't get acted on.
 */
export function SalaryRangeCard({ role, range, compact = false }: RoleSalary & { compact?: boolean }) {
  const { t } = useTranslation("directionPages")
  const currency = range.currency ?? "USD"
  const unsourced = !range.source.trim() || !range.asOf.trim()
  const incoherent = !(range.low <= range.median && range.median <= range.high)
  // A roll-up's ends are set by one occupation each; say which, so the top is
  // not read as what the whole area typically pays.
  const lowTitle = range.lowOccupation?.title?.trim() || null
  const highTitle = range.highOccupation?.title?.trim() || null

  if (unsourced || incoherent) {
    return (
      <Card>
        <CardContent className="p-4">
          <p className="font-medium">{role}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("salary.unusablePayData", "We have pay data for this one, but not in a state we'd put in front of you —")}{" "}
            {unsourced
              ? t("salary.unusableNoSource", "it arrived without a source or a date.")
              : t("salary.unusableIncoherent", "the reported figures don't line up.")}{" "}
            {t("salary.wedRatherShowNothing", "We'd rather show you nothing than a number you can't check.")}
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className={cn(compact && "shadow-none")}>
      <CardContent className={cn(compact ? "space-y-2 p-3" : "space-y-3 p-4")}>
        {/* Compact (DS-2.careers-salary): the area is named by the row it sits in, so only the region shows. */}
        {(!compact || range.region) && (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            {!compact && <p className="font-medium">{role}</p>}
            {range.region && (
              <span className="text-xs text-muted-foreground">{range.region}</span>
            )}
          </div>
        )}

        <div>
          <div
            className="relative h-2 w-full rounded-full bg-muted"
            role="img"
            aria-label={t("salary.payRangeAria", {
              defaultValue:
                "Pay range for {{role}}: {{low}} to {{high}}, midpoint {{median}}",
              role,
              low: formatMoney(range.low, currency),
              high: formatMoney(range.high, currency),
              median: formatMoney(range.median, currency),
            })}
          >
            <div
              className="absolute top-1/2 h-3 w-0.5 -translate-y-1/2 rounded bg-primary"
              style={{ left: `${medianOffset(range)}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">
              {formatMoney(range.low, currency)}
            </span>
            <span className="font-medium">
              {formatMoney(range.median, currency)}
            </span>
            <span className="text-muted-foreground">
              {formatMoney(range.high, currency)}
            </span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between text-[11px] text-muted-foreground">
            <span>{t("salary.lowerEnd", "Lower end")}</span>
            <span>{t("salary.midpoint", "Midpoint")}</span>
            <span>{t("salary.upperEnd", "Upper end")}</span>
          </div>
        </div>

        {lowTitle && highTitle && (
          <p className="text-xs text-muted-foreground">
            {t("salary.rangeSetBy", {
              defaultValue: "Lower end set by {{low}}; upper end set by {{high}}.",
              low: lowTitle,
              high: highTitle,
            })}
          </p>
        )}

        {/* Never optional, never in a tooltip. If it's on the page, it's sourced. */}
        <p className="text-xs text-muted-foreground">
          {t("salary.sourceAsOf", {
            defaultValue: "Source: {{source}} · as of {{asOf}}",
            source: range.source,
            asOf: formatAsOf(range.asOf, t),
          })}
        </p>
      </CardContent>
    </Card>
  )
}

/**
 * An employment projection, with its direction, its window and its source.
 *
 * A fall is stated as a fall. It is also stated as *shrinking, not closed* — a
 * declining occupation still employs a very large number of people, and a
 * reader who has just been made redundant does not need this page sounding like
 * a door closing.
 */
export function OutlookLine({ outlook }: { outlook: MarketOutlook }) {
  const { t } = useTranslation("directionPages")
  const falling = outlook.growthPct < 0
  const flat = outlook.growthPct === 0
  const Icon = falling ? TrendingDown : TrendingUp

  return (
    <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
      <Icon
        className={
          falling
            ? "mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
            : "mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
        }
        aria-hidden
      />
      <span>
        {t("salary.employment", "Employment")}{" "}
        {falling
          ? t("salary.projectedToFall", "projected to fall")
          : flat
            ? t("salary.projectedFlat", "projected flat")
            : t("salary.projectedToGrow", "projected to grow")}{" "}
        <span className="font-medium">{formatGrowth(outlook.growthPct)}</span>{" "}
        {t("salary.outlookWindow", {
          defaultValue: "over {{years}} years ({{asOf}}).",
          years: outlook.horizonYears,
          asOf: formatAsOf(outlook.asOf, t),
        })}{" "}
        {falling ? (
          <>
            {t("salary.shrinkingNotClosed", "Shrinking is not the same as closed.")}{" "}
          </>
        ) : null}
        {t("salary.sourceOnly", {
          defaultValue: "Source: {{source}}",
          source: outlook.source,
        })}
      </span>
    </p>
  )
}

/**
 * One occupation inside a career area.
 *
 * Both halves are independently absent-able and both absences are spoken. A
 * suppressed wage series is a real and common thing in published data; it is
 * not a reason to print a plausible number, and it is not a reason to drop the
 * occupation off the list either.
 */
export function OccupationRow({
  occupation,
  alsoIn = [],
}: {
  occupation: MarketOccupation
  /** The other career areas this same occupation is listed under. */
  alsoIn?: string[]
}) {
  const { t } = useTranslation("directionPages")
  return (
    <li className="rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{occupation.title}</span>
        <span className="text-xs text-muted-foreground">{occupation.code}</span>
      </div>
      {alsoIn.length > 0 && (
        <p className="mt-0.5 text-xs text-muted-foreground">
          {t("salary.alsoListedUnder", {
            defaultValue: "Also listed under {{areas}}",
            areas: alsoIn.join(", "),
          })}
        </p>
      )}

      {occupation.salary ? (
        <p className="mt-1 text-sm">
          {formatMoney(occupation.salary.low, "USD")} –{" "}
          {formatMoney(occupation.salary.high, "USD")}{" "}
          <span className="text-muted-foreground">
            {t("salary.midpointParen", {
              defaultValue: "(midpoint {{median}})",
              median: formatMoney(occupation.salary.median, "USD"),
            })}
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {t("salary.sourceAsOf", {
              defaultValue: "Source: {{source}} · as of {{asOf}}",
              source: occupation.salary.source,
              asOf: formatAsOf(occupation.salary.asOf, t),
            })}
          </span>
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          {t("salary.noWageDataOnFile", "No wage data on file for this occupation. That's a gap in what we hold, not a statement that the work pays nothing — we'd rather leave it blank than fill it with a stand-in figure.")}
        </p>
      )}

      {occupation.outlook ? (
        <OutlookLine outlook={occupation.outlook} />
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">
          {t("salary.noEmploymentProjectionOnFile", "No employment projection on file for this occupation.")}
        </p>
      )}
    </li>
  )
}

/**
 * One career area: the roll-up range, then the occupations behind it.
 *
 * The area-level range carries its own source and vintage — and when the
 * occupations under it disagree about either, the backend says `mixed: …` in
 * the `asOf` rather than quietly picking one. That string is printed as written.
 */
export function CareerAreaCard({
  area,
  areasByOccupation,
}: {
  area: MarketArea
  /** Occupation code -> every career area listing it. Drives the "also listed under" marker. */
  areasByOccupation?: Map<string, string[]>
}) {
  const { t } = useTranslation("directionPages")
  return (
    <section className="space-y-3" aria-label={area.family}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">{area.family}</h3>
        {area.affinity !== null && (
          <Badge variant="outline">
            {t("salary.affinityFit", {
              defaultValue: "{{score}} / 100 fit",
              score: Math.round(area.affinity),
            })}
          </Badge>
        )}
        {area.pivotDifficulty && (
          <Badge variant="outline">
            {t("salary.pivotBadge", {
              defaultValue: "{{difficulty}} pivot",
              difficulty: area.pivotDifficulty,
            })}
          </Badge>
        )}
      </div>

      {area.range ? (
        <SalaryRangeCard role={area.family} range={area.range} />
      ) : (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">
              {area.note ?? t("salary.noWageDataAreaYet", "No wage data on file for this career area yet.")}{" "}
              {t("salary.noFigureBecause", "We haven't put a figure here, because a made-up one is worse than an empty space — this is a gap in our data, not a claim about what the work pays.")}
            </p>
          </CardContent>
        </Card>
      )}

      {area.occupations.length > 0 && (
        <ul className="space-y-2">
          {area.occupations.map((occupation) => (
            <OccupationRow
              key={occupation.code}
              occupation={occupation}
              alsoIn={(areasByOccupation?.get(occupation.code) ?? []).filter(
                (family) => family !== area.family
              )}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

/* ──────────────────────────────────────────────────────────────────────────── */

/**
 * DS-2 (Goals/Direction consolidation): the compact page, rendered ONLY when the
 * `goals_compact_layout` server switch is on. Everything below is an addition —
 * today's page, below it, is not edited.
 *
 * Rules this keeps (the CSA, docs/analysis/2026-12-06-ds2-salary-csa.md):
 *  - a range is only ever drawn by the unchanged `SalaryRangeCard`; no summary,
 *    chip or collapsed line shows a bare number;
 *  - the area-level range is never folded — only the occupation list behind it —
 *    and the closed button says how many occupations there are and how many have
 *    wage data, so a gap is never hidden by the fold;
 *  - an area with no range keeps its spoken gap in the open, and never `$0`;
 *  - the occupations are today's `OccupationRow`, unchanged, when opened.
 */
function CompactAreaCard({
  area,
  areasByOccupation,
}: {
  area: MarketArea
  areasByOccupation: Map<string, string[]>
}) {
  const { t } = useTranslation("directionPages")
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const pricedOccupations = area.occupations.filter((o) => o.salary).length

  return (
    <section className="space-y-3" aria-label={area.family}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">{area.family}</h3>
        {area.affinity !== null && (
          <Badge variant="outline">
            {t("salary.affinityFit", {
              defaultValue: "{{score}} / 100 fit",
              score: Math.round(area.affinity),
            })}
          </Badge>
        )}
        {area.pivotDifficulty && (
          <Badge variant="outline">
            {t("salary.pivotBadge", {
              defaultValue: "{{difficulty}} pivot",
              difficulty: area.pivotDifficulty,
            })}
          </Badge>
        )}
      </div>

      {area.range ? (
        <SalaryRangeCard role={area.family} range={area.range} />
      ) : (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">
              {area.note ?? t("salary.noWageDataAreaYet", "No wage data on file for this career area yet.")}{" "}
              {t("salary.compact.noFigureShort", "A gap in our data, not a statement about pay.")}
            </p>
          </CardContent>
        </Card>
      )}

      {area.occupations.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("salary.compact.occupations", {
              defaultValue: "Occupations in this area ({{total}}) · {{priced}} with wage data",
              total: area.occupations.length,
              priced: pricedOccupations,
            })}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
          <ul id={panelId} hidden={!open} className="mt-2 space-y-2">
            {area.occupations.map((occupation) => (
              <OccupationRow
                key={occupation.code}
                occupation={occupation}
                alsoIn={(areasByOccupation.get(occupation.code) ?? []).filter(
                  (family) => family !== area.family
                )}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function CompactSalary({
  data,
  areas,
  priced,
  distinctOccupations,
  areasByOccupation,
  isLoading,
  isError,
  isFetching,
  refetch,
}: {
  data: ReturnType<typeof useMarketSalaries>["data"]
  areas: MarketArea[]
  priced: number
  distinctOccupations: number
  areasByOccupation: Map<string, string[]>
  isLoading: boolean
  isError: boolean
  isFetching: boolean
  refetch: () => unknown
}) {
  const { t } = useTranslation("directionPages")
  const navigate = useNavigate()

  return (
    <div className="space-y-6 p-6" data-testid="salary-compact">
      <header>
        <h1 className="text-2xl font-semibold">{t("salary.whatDoesThatPay", "What does that pay?")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("salary.compact.sub", "Reference pay ranges for your career areas, with source and date.")}
        </p>
      </header>

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("salary.lookingUpWhatTheseAreas", "Looking up what these areas pay…")}
        </div>
      )}

      {isError && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {t("salary.weCouldnTLoadThe", "We couldn't load the pay data")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("salary.thatSAFaultOn", "That's a fault on our side, not a sign there's nothing to show. Nothing you've done has been lost, and trying again is safe.")}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
              {t("salary.tryAgain", "Try again")}
            </Button>
          </CardContent>
        </Card>
      )}

      {data && areas.length > 0 && (
        <section aria-labelledby="salary-ranges" className="space-y-6">
          <div>
            <h2 id="salary-ranges" className="text-sm font-medium">
              {data.ranked
                ? t("salary.yourCareerAreas", "Your career areas")
                : t("salary.everyCareerArea", "Every career area")}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("salary.figuresFrom", "Figures from")}{" "}
              <span className="font-medium">{data.provider}</span>
              {t("salary.vintage", {
                defaultValue: ", vintage {{asOf}}.",
                asOf: formatAsOf(data.asOf, t),
              })}{" "}
              {t("salary.pricedOfAreas", {
                defaultValue:
                  "{{priced}} of {{total}} career areas have wage data on file. Occupations listed: {{occupations}}.",
                priced,
                total: areas.length,
                occupations: distinctOccupations,
              })}
            </p>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {data.ranked
                ? data.note
                : t(
                    "salary.unrankedDisclaimer",
                    "Wage figures are reference ranges — entry, median and experienced — not offers, and not a prediction of what any individual will be paid. Every range carries the source and the year it describes."
                  )}
            </p>
          </div>

          {!data.ranked && (
            <Card>
              <CardContent className="space-y-3 p-4">
                <p className="text-sm text-muted-foreground">
                  {t("salary.theseArenTRankedFor", "These aren't ranked for you yet — that needs a behavioural profile on file. They're still worth reading: this is what the work pays, whoever is looking.")}
                </p>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate(ROUTES.DIRECTION_SETTING.ESTABLISH)}
                  >
                    {t("salary.startWithWhoIAm", "Start with who I am")}
                    <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {areas.map((area) => (
            <CompactAreaCard
              key={area.family}
              area={area}
              areasByOccupation={areasByOccupation}
            />
          ))}
        </section>
      )}

      {data && areas.length === 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CircleDashed
                className="h-4 w-4 text-muted-foreground"
                aria-hidden
              />
              {t("salary.thereSNothingToPrice", "There's nothing to price yet")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{data.note}</p>
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(ROUTES.DIRECTION_SETTING.CAREERS)}
              >
                {t("salary.lookAtCareerAreas", "Look at career areas")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

/* ──────────────────────────────────────────────────────────────────────────── */

export default function SalaryPage() {
  const { t } = useTranslation("directionPages")
  const navigate = useNavigate()
  const { data, isLoading, isError, isFetching, refetch } = useMarketSalaries()
  // DS-2: the compact layout, ONLY when the `goals_compact_layout` server switch is on
  // (fails closed: loading, error and 404 read as off). Read here, with the other hooks.
  const compact = useGoalsCompactLayoutEnabled()

  const areas = data?.areas ?? []
  const priced = areas.filter((area) => area.range).length

  // The same occupation can legitimately sit under more than one career area
  // (the backend's family table is deliberately overlapping: teaching is both
  // "People & Care" and "Communication & Advocacy"). Keep every listing, but
  // count each occupation once and tell the reader where else it appears.
  const areasByOccupation = new Map<string, string[]>()
  for (const area of areas) {
    for (const occ of area.occupations) {
      areasByOccupation.set(occ.code, [
        ...(areasByOccupation.get(occ.code) ?? []),
        area.family,
      ])
    }
  }
  const distinctOccupations = areasByOccupation.size
  const sharedOccupations = [...areasByOccupation.values()].some(
    (families) => families.length > 1
  )

  // Stage 4 is "what does that pay?", so the outcome is a PRICED area. Areas
  // can come back with `range: null` when there is genuinely no wage data —
  // that is the route being honest, not the stage being done.
  useRecordStageComplete("4", priced > 0)

  if (compact) {
    return (
      <CompactSalary
        data={data}
        areas={areas}
        priced={priced}
        distinctOccupations={distinctOccupations}
        areasByOccupation={areasByOccupation}
        isLoading={isLoading}
        isError={isError}
        isFetching={isFetching}
        refetch={refetch}
      />
    )
  }

  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">{t("salary.whatDoesThatPay", "What does that pay?")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("salary.step4OfTheJourney", "Step 4 of the journey. It puts real pay figures next to the career areas you're considering, so money is part of the decision from the start rather than a surprise three months in.")}
        </p>
      </header>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t("salary.howWeLlShowIt", "How we'll show it")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            {t("salary.alwaysARangeTheLower", "Always a range — the lower end, the midpoint and the upper end — never a single number. Pay varies enormously by employer, city and what you walk in with, and one figure hides all of that.")}
          </p>
          <p className="flex gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              {t("salary.everyRangeWillSayWhere", "Every range will say where it came from and when it was collected. If we can't tell you that, we won't show you the number.")}
            </span>
          </p>
        </CardContent>
      </Card>

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("salary.lookingUpWhatTheseAreas", "Looking up what these areas pay…")}
        </div>
      )}

      {isError && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {t("salary.weCouldnTLoadThe", "We couldn't load the pay data")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("salary.thatSAFaultOn", "That's a fault on our side, not a sign there's nothing to show. Nothing you've done has been lost, and trying again is safe.")}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
              {t("salary.tryAgain", "Try again")}
            </Button>
          </CardContent>
        </Card>
      )}

      {data && areas.length > 0 && (
        <section aria-labelledby="salary-ranges" className="space-y-6">
          <div>
            <h2 id="salary-ranges" className="text-sm font-medium">
              {data.ranked
                ? t("salary.yourCareerAreas", "Your career areas")
                : t("salary.everyCareerArea", "Every career area")}
            </h2>
            {/* The provenance of the whole screen, said once and up front. The
                per-figure attribution below is not a substitute for it: a reader
                is entitled to know which dataset they are looking at before they
                read a single number off it. */}
            <p className="mt-1 text-xs text-muted-foreground">
              {t("salary.figuresFrom", "Figures from")}{" "}
              <span className="font-medium">{data.provider}</span>
              {t("salary.vintage", {
                defaultValue: ", vintage {{asOf}}.",
                asOf: formatAsOf(data.asOf, t),
              })}{" "}
              {t("salary.pricedOfAreas", {
                defaultValue:
                  "{{priced}} of {{total}} career areas have wage data on file. Occupations listed: {{occupations}}.",
                priced,
                total: areas.length,
                occupations: distinctOccupations,
              })}
              {sharedOccupations && (
                <>
                  {" "}
                  {t(
                    "salary.sharedOccupationsNote",
                    "Some occupations fit more than one career area, so they are listed under each and marked."
                  )}
                </>
              )}
            </p>
            {/* When there is no profile the backend's note is the Stage 3
                "add your PRISM and your areas will appear" line, which reads as
                a contradiction above a populated list. The unranked card below
                already carries that message, so say the standing caveat instead. */}
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {data.ranked
                ? data.note
                : t(
                    "salary.unrankedDisclaimer",
                    "Wage figures are reference ranges — entry, median and experienced — not offers, and not a prediction of what any individual will be paid. Every range carries the source and the year it describes."
                  )}
            </p>
          </div>

          {!data.ranked && (
            <Card>
              <CardContent className="space-y-3 p-4">
                <p className="text-sm text-muted-foreground">
                  {t("salary.theseArenTRankedFor", "These aren't ranked for you yet — that needs a behavioural profile on file. They're still worth reading: this is what the work pays, whoever is looking.")}
                </p>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate(ROUTES.DIRECTION_SETTING.ESTABLISH)}
                  >
                    {t("salary.startWithWhoIAm", "Start with who I am")}
                    <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {areas.map((area) => (
            <CareerAreaCard
              key={area.family}
              area={area}
              areasByOccupation={areasByOccupation}
            />
          ))}
        </section>
      )}

      {data && areas.length === 0 && (
        /* Honest empty state — no example figures, not even greyed-out ones. */
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CircleDashed
                className="h-4 w-4 text-muted-foreground"
                aria-hidden
              />
              {t("salary.thereSNothingToPrice", "There's nothing to price yet")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{data.note}</p>
            <p className="text-sm text-muted-foreground">
              {t("salary.pickingYourCareerAreasIs", "Picking your career areas is the step this one reads from, so it's the useful thing to do next.")}
            </p>
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(ROUTES.DIRECTION_SETTING.CAREERS)}
              >
                {t("salary.lookAtCareerAreas", "Look at career areas")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
