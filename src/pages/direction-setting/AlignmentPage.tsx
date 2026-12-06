import { useId, useState, type ReactNode } from "react"
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  CircleDashed,
  FileQuestion,
  Loader2,
  RefreshCw,
  Scale,
  Sprout,
  Waves,
} from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useNavigate } from "react-router-dom"
import { ROUTES } from "@/constants/routes"
import { cn } from "@/lib/utils"
import { useGoalsCompactLayoutEnabled } from "@/hooks/switches/useGoalsCompactLayoutEnabled"
import { useAlignment } from "@/hooks/direction-setting/useAlignment"
import type {
  AlignmentDimension,
  AlignmentGoal,
  AlignmentResultPayload,
} from "@/types/direction-setting"
import { withPrism } from "@/lib/withPrism"

/**
 * Stage 6 — "Do my goals and my wiring agree?"
 *
 * This is the stage that has to tell someone their stated goal may fight the
 * way they're built, and it has to do that without sounding like a verdict.
 * The whole design rests on one sentence: **a tension is information, not a
 * problem with the person.** Plenty of people succeed at things that run
 * against their grain; they just pay for it in energy, and knowing the price in
 * advance is the difference between a considered choice and a slow burnout.
 *
 * So the vocabulary here is deliberate and should survive future edits:
 *   - "supported by" rather than "you're good at"
 *   - "runs against" / "at tension" rather than "weakness" or "mismatch"
 *   - conflicts are put as a **question for the person**, never as a
 *     recommendation. We do not get to decide which of two things they want
 *     more.
 *
 * ## The backend, and the shape of this file
 *
 * The analysis is real now: `useAlignment` reads `GET /alignment` on mount,
 * starts `POST /alignment/jobs`, and polls the job to a terminal status. The
 * stage is on the async job path because it cannot finish inside API Gateway's
 * 30-second cap, so **waiting is a first-class state on this page**, not a
 * spinner — it says what is being computed while it computes it.
 *
 * The presentational components below are untouched from the placeholder build
 * and take the same props they always did. What sits between them and the wire
 * is `toReportView`, one adapter, in one place. That is where every judgement
 * about how a computed number becomes a sentence lives, and it is the only
 * thing to read when the wording needs to change.
 *
 * ## What the adapter will not do
 *
 * The backend's `conflicts[]` is the at-tension goals over again — it does not
 * detect *pairs* of goals that pull against each other, which is what
 * `GoalConflict` describes. So `conflicts` comes out empty, and
 * `ConflictCallout` waits for a backend that produces pairs. Manufacturing "you
 * want A and B, which will you drop?" out of two independently-scored goals
 * would be inventing a finding, and someone could reasonably drop a real goal
 * over it.
 */

/* ────────────────────────────────────────────────────────────────────────────
 * The view model.
 *
 * Deliberately not the wire shape. The wire carries scores and dimension
 * vectors; these types carry sentences. Keeping them apart is what stops a
 * rounding change on the backend from rewriting the page's tone by accident.
 * ──────────────────────────────────────────────────────────────────────────── */

/** A goal the person's wiring makes easier. */
export type SupportedGoal = {
  goal: string
  /** The behavioural read that supports it, in plain words. */
  supportedBy: string
  /** Optional "so what" — how to spend the advantage. */
  note?: string
}

/** A goal that runs against the grain. Reachable; just not free. */
export type GoalTension = {
  goal: string
  /** The wiring it pulls against. */
  runsAgainst: string
  /** What it will actually cost, stated concretely. */
  cost: string
  /** What makes it survivable. Never omitted — a cost with no answer is a verdict. */
  whatHelps: string
}

/** Two things the person wants that cannot both be maximised. */
export type GoalConflict = {
  /** The two goals, named as the person named them. */
  goals: [string, string]
  /** Why they pull apart. Descriptive, not prescriptive. */
  explanation: string
  /** The question only they can answer. We never answer it for them. */
  question: string
}

/** Neither clearly supported nor clearly at tension — workable, at a price. */
export type MixedGoal = {
  goal: string
  /** How it reads against the role family, with the numbers behind it. */
  readsAs: string
  /** Where the effort will go, when the profile names somewhere specific. */
  whatItCosts?: string
}

/**
 * A goal we could not place against any career family.
 *
 * The matcher is conservative by design — it only accepts a whole-word match —
 * so this list is expected to have things in it. **It is always rendered.** A
 * goal quietly disappearing from someone's own alignment report is a worse
 * failure than admitting we couldn't place it.
 */
export type UnplacedGoal = {
  goal: string
  why: string
}

/**
 * Goals on file that cannot be scored at all, because there is no behavioural
 * assessment to score them against.
 *
 * A separate state from a low score, and it must never be rendered as one. With
 * no PRISM every dimension imputes to neutral and every goal lands near 50 —
 * a screenful of middling verdicts that look measured and are not.
 */
export type UnscoredGoals = {
  goals: string[]
  why: string
}

export type AlignmentReport = {
  supported: SupportedGoal[]
  tensions: GoalTension[]
  conflicts: GoalConflict[]
  mixed?: MixedGoal[]
  unplaced?: UnplacedGoal[]
  unscored?: UnscoredGoals
  /** Present when the report is thin for an explainable reason (no PRISM, no goals). */
  note?: string
}

/* ────────────────────────────────────────────────────────────────────────────
 * Wire → view model.
 * ──────────────────────────────────────────────────────────────────────────── */

/**
 * The translate function the adapter below writes its sentences with. The page
 * hands in the real `t`; called bare (a unit test, a non-React caller) the
 * adapter falls back to the English default carried at each call site, so the
 * wording is identical either way.
 */
type Tr = (
  key: string,
  options: { defaultValue: string; [name: string]: unknown }
) => string

const englishTr: Tr = (_key, { defaultValue, ...vars }) =>
  defaultValue.replace(/\{\{(\w+)\}\}/g, (_match, name: string) =>
    String(vars[name] ?? "")
  )

/** 63.0 → "63", 63.4 → "63.4". Trailing zeroes read as false precision. */
function num(value: number): string {
  return String(Number(value.toFixed(1)))
}

/**
 * One driving dimension, with **both** numbers.
 *
 * "You're low on Investigative & Analytical" is an opinion. "You 34, this kind
 * of work usually asks 90" is a fact the person can check against their own
 * PRISM report — and can disagree with, which is the point.
 *
 * `yourScore` is null when the dimension was imputed rather than measured. That
 * says "nothing on file" and never a number: printing the neutral placeholder
 * would be reporting a measurement that was never taken.
 */
function describeDimension(dimension: AlignmentDimension, tr: Tr): string {
  if (dimension.yourScore === null || dimension.yourScore === undefined) {
    return tr("alignment.dimensionNothingOnFile", {
      defaultValue: "{{dimension}} (nothing on file for this one yet)",
      dimension: dimension.dimension,
    })
  }
  return tr("alignment.dimensionYouVersusRole", {
    defaultValue:
      "{{dimension}} (you {{yours}}, this kind of work usually asks {{needs}})",
    dimension: dimension.dimension,
    yours: num(dimension.yourScore),
    needs: num(dimension.roleNeeds),
  })
}

function describeDimensions(
  dimensions: AlignmentDimension[] | undefined,
  tr: Tr
): string {
  return (dimensions ?? []).map((d) => describeDimension(d, tr)).join("; ")
}

/** "the Research & Analysis family", or a neutral fallback when unnamed. */
function familyPhrase(goal: AlignmentGoal, tr: Tr): string {
  return goal.family
    ? tr("alignment.familyWork", {
        defaultValue: "{{family}} work",
        family: goal.family,
      })
    : tr("alignment.thisKindOfWork", { defaultValue: "this kind of work" })
}

function toSupported(goal: AlignmentGoal, tr: Tr): SupportedGoal {
  const carrying = describeDimensions(goal.drivers?.supporting, tr)
  return {
    goal: goal.title,
    supportedBy:
      carrying ||
      tr("alignment.supportedByShape", {
        defaultValue: "the shape of {{family}} overall",
        family: familyPhrase(goal, tr),
      }),
    note:
      goal.score === null
        ? undefined
        : tr("alignment.supportedNote", {
            defaultValue:
              "You score {{score}} out of 100 against {{family}}. This is the one you don't have to force.",
            score: num(goal.score),
            family: familyPhrase(goal, tr),
          }),
  }
}

function toTension(goal: AlignmentGoal, tr: Tr): GoalTension {
  const opposing = describeDimensions(goal.drivers?.opposing, tr)
  const carrying = describeDimensions(goal.drivers?.supporting, tr)
  const score = goal.score === null ? null : num(goal.score)

  return {
    goal: goal.title,
    runsAgainst:
      opposing ||
      tr("alignment.tensionRunsAgainstWhole", {
        defaultValue:
          "{{family}} as a whole — no single dimension dominates, the distance is spread across the profile",
        family: familyPhrase(goal, tr),
      }),
    cost: score
      ? tr("alignment.tensionCostScored", {
          defaultValue:
            "You score {{score}} out of 100 against {{family}}. That distance is effort: work leaning on a dimension you sit below takes more out of your day than it takes out of someone who sits above it.",
          score,
          family: familyPhrase(goal, tr),
        })
      : tr("alignment.tensionCostUnscored", {
          defaultValue:
            "The distance between you and {{family}} will show up as effort — more out of your day than it takes out of someone whose profile sits closer to it.",
          family: familyPhrase(goal, tr),
        }),
    // Never omitted. A cost with no answer next to it is a verdict, and this
    // page does not get to hand down verdicts about someone's own goals.
    whatHelps: carrying
      ? tr("alignment.tensionHelpsCarrying", {
          defaultValue:
            "Lean on what is already carrying it — {{carrying}}. Build the approach around those rather than around the parts that drain you.",
          carrying,
        })
      : tr("alignment.tensionHelpsNoLever", {
          defaultValue:
            "Your profile doesn't point at one specific lever here. That's worth taking to a coach along with the numbers above, rather than guessing at an answer.",
        }),
  }
}

function toMixed(goal: AlignmentGoal, tr: Tr): MixedGoal {
  const opposing = describeDimensions(goal.drivers?.opposing, tr)
  const score = goal.score === null ? null : num(goal.score)
  return {
    goal: goal.title,
    readsAs: score
      ? tr("alignment.mixedReadsAsScored", {
          defaultValue:
            "You score {{score}} out of 100 against {{family}} — close enough to be workable, far enough to cost you something.",
          score,
          family: familyPhrase(goal, tr),
        })
      : tr("alignment.mixedReadsAsUnscored", {
          defaultValue:
            "A mixed read against {{family}} — workable, and not free.",
          family: familyPhrase(goal, tr),
        }),
    whatItCosts: opposing
      ? tr("alignment.mixedWhereEffortGoes", {
          defaultValue: "Where the effort goes: {{dimensions}}.",
          dimensions: opposing,
        })
      : undefined,
  }
}

/**
 * The whole translation, in one function.
 *
 * Every goal the backend reports comes out somewhere. Nothing is filtered on the
 * way through — an `unmapped` goal becomes an unplaced row and an `unscored`
 * goal becomes an unscored one, because the alternative is a person's goal
 * silently absent from their own report.
 */
// Why the fast-refresh rule is waived for this one export: this is the single
// place the report's wording is decided, and it belongs beside the components
// that render it — an editor changing the tone should find the sentences and
// the markup in the same file. It is exported so it can be tested directly
// rather than only through rendered output. The cost is a full HMR reload when
// this file is edited, which is the right side of that trade.
// eslint-disable-next-line react-refresh/only-export-components
export function toReportView(
  payload: AlignmentResultPayload,
  tr: Tr = englishTr
): AlignmentReport {
  const goals = payload.goals ?? []
  const by = (verdict: AlignmentGoal["verdict"]) =>
    goals.filter((goal) => goal.verdict === verdict)

  const unscored = by("unscored")

  return {
    supported: by("supported").map((goal) => toSupported(goal, tr)),
    tensions: by("at-tension").map((goal) => toTension(goal, tr)),
    // Empty on purpose — the backend scores goals individually and never pairs
    // them. See the note at the top of this file.
    conflicts: [],
    mixed: by("mixed").map((goal) => toMixed(goal, tr)),
    unplaced: (payload.unmapped ?? []).map((goal) => ({
      goal: goal.title,
      why: goal.statement,
    })),
    unscored: unscored.length
      ? {
          goals: unscored.map((goal) => goal.title),
          why:
            unscored[0]?.statement ??
            tr("alignment.unscoredDefaultWhy", {
              defaultValue:
                "These are on file but there's no behavioural assessment to compare them against yet.",
            }),
        }
      : undefined,
    note: payload.note,
  }
}

/* ────────────────────────────────────────────────────────────────────────────
 * Presentational pieces. Pure props in, markup out — no data fetching, so they
 * are independently testable and unaffected by how the report is fetched.
 * ──────────────────────────────────────────────────────────────────────────── */

export function SupportedGoalRow({ item }: { item: SupportedGoal }) {
  const { t } = useTranslation("directionPages")
  return (
    <li className="flex gap-3 rounded-lg border border-emerald-200/70 bg-emerald-50/40 p-3">
      <Sprout className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">{item.goal}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.supportedBy", "Supported by:")}</span>{" "}
          {item.supportedBy}
        </p>
        {item.note && (
          <p className="mt-1 text-xs text-muted-foreground">{item.note}</p>
        )}
      </div>
    </li>
  )
}

export function AtTensionRow({ item }: { item: GoalTension }) {
  const { t } = useTranslation("directionPages")
  return (
    <li className="flex gap-3 rounded-lg border border-amber-200/80 bg-amber-50/40 p-3">
      <Scale className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{item.goal}</p>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.runsAgainst", "Runs against:")}</span>{" "}
          {item.runsAgainst}
        </p>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.whatThatCosts", "What that costs:")}</span>{" "}
          {item.cost}
        </p>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.whatHelps", "What helps:")}</span>{" "}
          {item.whatHelps}
        </p>
        {/* Said every time, not once at the top of the list. Someone reading a
            single row about their own goal needs it in front of them. */}
        <p className="pt-0.5 text-xs text-muted-foreground/90">
          {t("alignment.thisDoesnTMeanDon", "This doesn't mean don't. It means go in knowing the price.")}
        </p>
      </div>
    </li>
  )
}

export function ConflictCallout({ item }: { item: GoalConflict }) {
  const { t } = useTranslation("directionPages")
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium">
            {item.goals[0]} <span className="text-muted-foreground">{t("alignment.vs", "vs")}</span>{" "}
            {item.goals[1]}
          </p>
          <p className="text-sm text-muted-foreground">{item.explanation}</p>
          <p className="text-sm font-medium">{item.question}</p>
        </div>
      </div>
    </div>
  )
}

/** Workable and not free. Same register as the tension row, lower temperature. */
export function MixedGoalRow({ item }: { item: MixedGoal }) {
  const { t } = useTranslation("directionPages")
  return (
    <li className="flex gap-3 rounded-lg border border-sky-200/70 bg-sky-50/40 p-3">
      <Waves className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{item.goal}</p>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.howItReads", "How it reads:")}</span>{" "}
          {item.readsAs}
        </p>
        {item.whatItCosts && (
          <p className="text-sm text-muted-foreground">{item.whatItCosts}</p>
        )}
      </div>
    </li>
  )
}

/**
 * A goal we couldn't place. Rendered, always — the alternative is dropping it.
 *
 * Worded so the limitation lands on us and not on the person. "We couldn't
 * place this" is a statement about our matcher; "your goal was too vague" is a
 * statement about them, and it isn't ours to make.
 */
export function UnplacedGoalRow({ item }: { item: UnplacedGoal }) {
  return (
    <li className="flex gap-3 rounded-lg border border-border bg-muted/30 p-3">
      <FileQuestion
        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
        aria-hidden
      />
      <div className="min-w-0">
        <p className="font-medium">{item.goal}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{item.why}</p>
      </div>
    </li>
  )
}

/**
 * The no-PRISM state, said plainly.
 *
 * Not a score, not a grey bar, not a zero. These goals were never measured, and
 * the only honest thing on the screen is the reason and the way to fix it.
 */
export function UnscoredNotice({
  item,
  onEstablish,
}: {
  item: UnscoredGoals
  onEstablish?: () => void
}) {
  const { t } = useTranslation("directionPages")
  return (
    <section
      aria-labelledby="alignment-unscored"
      className="rounded-lg border border-border bg-muted/40 p-4"
    >
      <div className="flex items-start gap-3">
        <CircleDashed
          className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <div className="min-w-0 space-y-2">
          <h2 id="alignment-unscored" className="text-sm font-medium">
            {withPrism(t("alignment.notScoredYetWeNeed", "Not scored yet — we need your PRISM first"))}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("alignment.unscoredExplanation", {
              defaultValue:
                "{{why}} Nothing below is a low score; these goals simply haven't been measured against anything, and we'd rather say that than show you a number we made up.",
              why: item.why,
            })}
          </p>
          <ul className="space-y-1">
            {item.goals.map((goal, index) => (
              <li key={`${goal}-${index}`} className="text-sm font-medium">
                {goal}
              </li>
            ))}
          </ul>
          {onEstablish && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onEstablish}
            >
              {withPrism(t("alignment.takeThePrismAssessment", "Take the PRISM assessment"))}
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}

/** The report itself, once there is one. Rendered by the page when data exists. */
export function AlignmentReportView({
  report,
  onEstablish,
}: {
  report: AlignmentReport
  onEstablish?: () => void
}) {
  const { t } = useTranslation("directionPages")
  const mixed = report.mixed ?? []
  const unplaced = report.unplaced ?? []

  return (
    <div className="space-y-6">
      {report.note && (
        <p className="text-sm text-muted-foreground">{report.note}</p>
      )}

      {/* First, because it explains why everything under it is thin. */}
      {report.unscored && (
        <UnscoredNotice item={report.unscored} onEstablish={onEstablish} />
      )}

      <section aria-labelledby="alignment-supported">
        <h2 id="alignment-supported" className="mb-2 text-sm font-medium">
          {t("alignment.goalsYourWiringIsBehind", "Goals your wiring is behind")}
        </h2>
        {report.supported.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("alignment.nothingHereYetThatUsually", "Nothing here yet — that usually means the goals and the profile haven't both been done, not that none of your goals fit.")}
          </p>
        ) : (
          <ul className="space-y-2">
            {report.supported.map((item) => (
              <SupportedGoalRow key={item.goal} item={item} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="alignment-tensions">
        <h2 id="alignment-tensions" className="mb-2 text-sm font-medium">
          {t("alignment.goalsThatWillCostYou", "Goals that will cost you something")}
        </h2>
        {report.tensions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("alignment.noneFoundThatSA", "None found. That's a real result, not a blank.")}
          </p>
        ) : (
          <ul className="space-y-2">
            {report.tensions.map((item) => (
              <AtTensionRow key={item.goal} item={item} />
            ))}
          </ul>
        )}
      </section>

      {mixed.length > 0 && (
        <section aria-labelledby="alignment-mixed">
          <h2 id="alignment-mixed" className="mb-2 text-sm font-medium">
            {t("alignment.goalsThatCouldGoEither", "Goals that could go either way")}
          </h2>
          <ul className="space-y-2">
            {mixed.map((item, index) => (
              <MixedGoalRow key={`${item.goal}-${index}`} item={item} />
            ))}
          </ul>
        </section>
      )}

      {unplaced.length > 0 && (
        <section aria-labelledby="alignment-unplaced">
          <h2 id="alignment-unplaced" className="mb-2 text-sm font-medium">
            {t("alignment.goalsWeCouldnTPlace", "Goals we couldn't place")}
          </h2>
          <p className="mb-2 text-sm text-muted-foreground">
            {t("alignment.theseAreYoursAndThey", "These are yours and they still count — our matcher just couldn't tell which kind of work they point at, so it declined to guess. That is a limit of ours, not a judgement on the goal.")}
          </p>
          <ul className="space-y-2">
            {unplaced.map((item, index) => (
              <UnplacedGoalRow key={`${item.goal}-${index}`} item={item} />
            ))}
          </ul>
        </section>
      )}

      {report.conflicts.length > 0 && (
        <section aria-labelledby="alignment-conflicts" className="space-y-2">
          <h2 id="alignment-conflicts" className="text-sm font-medium">
            {t("alignment.twoThingsYouWantThat", "Two things you want that pull apart")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("alignment.weReNamingTheseRather", "We're naming these rather than quietly averaging them. Which way you go is yours to decide.")}
          </p>
          {report.conflicts.map((item) => (
            <ConflictCallout key={item.goals.join("|")} item={item} />
          ))}
        </section>
      )}
    </div>
  )
}

/**
 * The waiting state.
 *
 * The compute is genuinely slow — a behavioural profile hydrated, the goal store
 * read, every goal scored against nine career families — so this page waits for
 * real seconds and a bare spinner would read as a stall. It says what is
 * happening instead, and says the work survives leaving the page, because it
 * does.
 */
export function AlignmentWaiting() {
  const { t } = useTranslation("directionPages")
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
          {t("alignment.readingYourGoalsAgainstYour", "Reading your goals against your profile — this takes a moment")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>{t("alignment.pullingTheGoalsYouSet", "Pulling the goals you set in the goal interview")}</li>
          <li>{t("alignment.readingYourBehaviouralProfile", "Reading your behavioural profile")}</li>
          <li>{t("alignment.scoringEachGoalAgainstThe", "Scoring each goal against the nine career families")}</li>
        </ul>
        <p className="text-sm text-muted-foreground">
          {t("alignment.youCanLeaveThisPage", "You can leave this page — it keeps going without you, and the result will be here when you come back.")}
        </p>
      </CardContent>
    </Card>
  )
}

/* ────────────────────────────────────────────────────────────────────────────
 * DS-2 (Goals/Direction consolidation): the compact page, rendered ONLY when the
 * `goals_compact_layout` server switch is on. Everything in this block is an
 * addition — today's page and its exported pieces are not edited.
 * CSA: docs/analysis/2026-12-06-ds2-alignment-csa.md
 *
 * Rules this keeps:
 *  - purely presentational: every state, the job and the report live in
 *    `AlignmentPage` and arrive by props, so the switch settling after first
 *    render swaps layout without remounting the hook or ordering a compute;
 *  - every state keeps its own card (waiting, failed, lost, idle, ready); failure
 *    is never rendered as emptiness and emptiness never as failure;
 *  - each run control exists once, disabled while a start is in flight;
 *  - every goal is still on screen, in the server's order; a cost is never shown
 *    without its "what helps", and every score sentence is one click away.
 * ──────────────────────────────────────────────────────────────────────────── */

/** A native, collapsed-by-default disclosure for the detail of one row. */
function RowDetail({ children }: { children: ReactNode }) {
  const { t } = useTranslation("directionPages")
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("alignment.compact.detail", "How this was worked out")}
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={panelId} hidden={!open} className="mt-1 space-y-1">
        {children}
      </div>
    </div>
  )
}

function CompactSupportedRow({ item }: { item: SupportedGoal }) {
  const { t } = useTranslation("directionPages")
  return (
    <li className="flex gap-3 rounded-lg border border-emerald-200/70 bg-emerald-50/40 p-3">
      <Sprout className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{item.goal}</p>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.supportedBy", "Supported by:")}</span>{" "}
          {item.supportedBy}
        </p>
        {item.note && (
          <RowDetail>
            <p className="text-xs text-muted-foreground">{item.note}</p>
          </RowDetail>
        )}
      </div>
    </li>
  )
}

function CompactTensionRow({ item }: { item: GoalTension }) {
  const { t } = useTranslation("directionPages")
  return (
    <li className="flex gap-3 rounded-lg border border-amber-200/80 bg-amber-50/40 p-3">
      <Scale className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{item.goal}</p>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.runsAgainst", "Runs against:")}</span>{" "}
          {item.runsAgainst}
        </p>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.whatHelps", "What helps:")}</span>{" "}
          {item.whatHelps}
        </p>
        <p className="text-xs text-muted-foreground/90">
          {t("alignment.thisDoesnTMeanDon", "This doesn't mean don't. It means go in knowing the price.")}
        </p>
        <RowDetail>
          <p className="text-sm text-muted-foreground">
            <span className="text-foreground/70">{t("alignment.whatThatCosts", "What that costs:")}</span>{" "}
            {item.cost}
          </p>
        </RowDetail>
      </div>
    </li>
  )
}

function CompactMixedRow({ item }: { item: MixedGoal }) {
  const { t } = useTranslation("directionPages")
  return (
    <li className="flex gap-3 rounded-lg border border-sky-200/70 bg-sky-50/40 p-3">
      <Waves className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{item.goal}</p>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground/70">{t("alignment.howItReads", "How it reads:")}</span>{" "}
          {item.readsAs}
        </p>
        {item.whatItCosts && (
          <RowDetail>
            <p className="text-sm text-muted-foreground">{item.whatItCosts}</p>
          </RowDetail>
        )}
      </div>
    </li>
  )
}

function CompactReportView({
  report,
  onEstablish,
}: {
  report: AlignmentReport
  onEstablish?: () => void
}) {
  const { t } = useTranslation("directionPages")
  const mixed = report.mixed ?? []
  const unplaced = report.unplaced ?? []
  // "None found" is only true when goals were actually SCORED and none sat at
  // tension. A report with no goals, only unscored goals (no PRISM) or only
  // unplaced goals means nothing was evaluated, which is not the same result.
  const anyEvaluated = report.supported.length > 0 || mixed.length > 0
  const anyScored = anyEvaluated || report.tensions.length > 0
  // Goals are on file and the profile is fine, but the matcher placed none of them
  // against a role family: nothing was scored. Two section headings with nothing
  // under them, or "Nothing here yet — the goals and the profile haven't both been
  // done", would both say the wrong thing, so one plain line stands in for them.
  // (Not when the profile is the problem: the "Not scored yet" notice says that.)
  const noneScored = !anyScored && unplaced.length > 0 && !report.unscored

  return (
    <div className="space-y-6">
      {report.note && <p className="text-sm text-muted-foreground">{report.note}</p>}

      {report.unscored && <UnscoredNotice item={report.unscored} onEstablish={onEstablish} />}

      {noneScored && (
        <p className="text-sm text-muted-foreground" data-testid="alignment-none-scored">
          {t("alignment.compact.noneScored", "None of your goals could be scored yet. They are listed below, and they still count.")}
        </p>
      )}

      {!noneScored && (
        <section aria-labelledby="alignment-supported">
          <h2 id="alignment-supported" className="mb-2 text-sm font-medium">
            {t("alignment.goalsYourWiringIsBehind", "Goals your wiring is behind")}
          </h2>
          {report.supported.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("alignment.nothingHereYetThatUsually", "Nothing here yet — that usually means the goals and the profile haven't both been done, not that none of your goals fit.")}
            </p>
          ) : (
            <ul className="space-y-2">
              {report.supported.map((item) => (
                <CompactSupportedRow key={item.goal} item={item} />
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Only when something was scored: a heading with nothing under it reads as a broken page. */}
      {anyScored && (
        <section aria-labelledby="alignment-tensions">
          <h2 id="alignment-tensions" className="mb-2 text-sm font-medium">
            {t("alignment.goalsThatWillCostYou", "Goals that will cost you something")}
          </h2>
          {report.tensions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("alignment.noneFoundThatSA", "None found. That's a real result, not a blank.")}
            </p>
          ) : (
            <ul className="space-y-2">
              {report.tensions.map((item) => (
                <CompactTensionRow key={item.goal} item={item} />
              ))}
            </ul>
          )}
        </section>
      )}

      {mixed.length > 0 && (
        <section aria-labelledby="alignment-mixed">
          <h2 id="alignment-mixed" className="mb-2 text-sm font-medium">
            {t("alignment.goalsThatCouldGoEither", "Goals that could go either way")}
          </h2>
          <ul className="space-y-2">
            {mixed.map((item, index) => (
              <CompactMixedRow key={`${item.goal}-${index}`} item={item} />
            ))}
          </ul>
        </section>
      )}

      {unplaced.length > 0 && (
        <section aria-labelledby="alignment-unplaced">
          <h2 id="alignment-unplaced" className="mb-2 text-sm font-medium">
            {t("alignment.goalsWeCouldnTPlace", "Goals we couldn't place")}
          </h2>
          <p className="mb-2 text-sm text-muted-foreground">
            {t("alignment.compact.unplaced", "Yours, and they still count — a limit of our matcher, not a judgement on the goal.")}
          </p>
          <ul className="space-y-2">
            {unplaced.map((item, index) => (
              <UnplacedGoalRow key={`${item.goal}-${index}`} item={item} />
            ))}
          </ul>
        </section>
      )}

      {report.conflicts.length > 0 && (
        <section aria-labelledby="alignment-conflicts" className="space-y-2">
          <h2 id="alignment-conflicts" className="text-sm font-medium">
            {t("alignment.twoThingsYouWantThat", "Two things you want that pull apart")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("alignment.weReNamingTheseRather", "We're naming these rather than quietly averaging them. Which way you go is yours to decide.")}
          </p>
          {report.conflicts.map((item) => (
            <ConflictCallout key={item.goals.join("|")} item={item} />
          ))}
        </section>
      )}
    </div>
  )
}

function CompactAlignment({
  phase,
  view,
  jobError,
  isStarting,
  start,
  storedFailed,
  goEstablish,
}: {
  phase: ReturnType<typeof useAlignment>["phase"]
  view: AlignmentReport | null
  jobError: string | null | undefined
  isStarting: boolean
  start: () => void
  storedFailed: boolean | undefined
  goEstablish: () => void
}) {
  const { t } = useTranslation("directionPages")
  const navigate = useNavigate()

  return (
    <div className="space-y-6 p-6" data-testid="alignment-compact">
      <header>
        <h1 className="text-2xl font-semibold">
          {t("alignment.doMyGoalsAndMy", "Do my goals and my wiring agree?")}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("alignment.compact.sub", "A tension is information about a trade-off, not a judgement about you.")}
        </p>
      </header>

      {phase === "loading" && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("alignment.checkingWhatWeAlreadyHave", "Checking what we already have…")}
        </div>
      )}

      {phase === "waiting" && <AlignmentWaiting />}

      {phase === "failed" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {t("alignment.thatRunDidnTFinish", "That run didn't finish")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("alignment.somethingBrokeOnOurSide", "Something broke on our side part-way through. Nothing you've entered was lost, and running it again is safe.")}
            </p>
            {jobError && (
              <p className="rounded border border-border bg-muted/40 p-2 text-xs text-muted-foreground">
                {jobError}
              </p>
            )}
            <Button type="button" onClick={start} disabled={isStarting}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
              {t("alignment.tryAgain", "Try again")}
            </Button>
          </CardContent>
        </Card>
      )}

      {phase === "lost" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {t("alignment.weVeLostTrackOf", "We've lost track of that run")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("alignment.thatJobIsnTThere", "That job isn't there any more. Starting a fresh one costs you nothing but the wait.")}
            </p>
            <Button type="button" onClick={start} disabled={isStarting}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
              {t("alignment.startANewOne", "Start a new one")}
            </Button>
          </CardContent>
        </Card>
      )}

      {phase === "idle" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CircleDashed className="h-4 w-4 text-muted-foreground" aria-hidden />
              {t("alignment.nothingHasBeenRunYet", "Nothing has been run yet")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {storedFailed && (
              <p className="text-sm text-muted-foreground">
                {t("alignment.weCouldnTCheckWhether", "We couldn't check whether you've already run this — that's a fault on our side, not a sign there's nothing here. Running it again is safe either way.")}
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              {t("alignment.compact.idle", "Computed on request: it reads your goals and your profile, and tells you what it was missing rather than pretending.")}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" onClick={start} disabled={isStarting}>
                {t("alignment.runTheAlignment", "Run the alignment")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(ROUTES.DIRECTION_SETTING.GOALS)}
              >
                {t("alignment.setMyGoals", "Set my goals")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(ROUTES.DIRECTION_SETTING.PORTRAIT)}
              >
                {t("alignment.seeWhoIAm", "See who I am")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {view && phase !== "loading" && (
        <div className="space-y-4">
          {phase !== "ready" && (
            <p className="text-sm text-muted-foreground">
              {t("alignment.belowIsYourMostRecent", "Below is your most recent completed run.")}
            </p>
          )}
          <CompactReportView report={view} onEstablish={goEstablish} />
          {phase === "ready" && (
            <div className="border-t pt-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={start}
                disabled={isStarting}
              >
                <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
                {t("alignment.runItAgain", "Run it again")}
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("alignment.compact.again", "Worth doing after you change your goals or take a new assessment.")}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ──────────────────────────────────────────────────────────────────────────── */

export default function AlignmentPage() {
  const { t } = useTranslation("directionPages")
  const navigate = useNavigate()
  const { phase, report, jobError, isStarting, start, storedFailed } =
    useAlignment()
  // DS-2: the compact layout, ONLY when the `goals_compact_layout` server switch is on
  // (fails closed: loading, error and 404 read as off). Read here, beside useAlignment();
  // all state stays in this component and reaches the compact body by props.
  const compact = useGoalsCompactLayoutEnabled()

  const view = report
    ? toReportView(report, (key, options) => String(t(key, options)))
    : null
  const goEstablish = () => navigate(ROUTES.DIRECTION_SETTING.ESTABLISH)

  if (compact) {
    return (
      <CompactAlignment
        phase={phase}
        view={view}
        jobError={jobError}
        isStarting={isStarting}
        start={start}
        storedFailed={storedFailed}
        goEstablish={goEstablish}
      />
    )
  }

  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">
          {t("alignment.doMyGoalsAndMy", "Do my goals and my wiring agree?")}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("alignment.step6OfTheJourney", "Step 6 of the journey. It lays your goals next to the career areas you picked and next to how you're actually built, and says plainly where those three agree and where they don't.")}
        </p>
      </header>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t("alignment.whatThisStepDoes", "What this step does")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            {t("alignment.someOfWhatYouWant", "Some of what you want will come easily to you. Some of it will take more out of you than it takes out of other people. That's worth knowing before you build a plan on top of it — not so you drop the hard thing, but so you go in with your eyes open and some support in place.")}
          </p>
          <p>
            {t("alignment.whereTwoOfYourGoals", "Where two of your goals genuinely pull against each other, this step says so instead of smoothing it over. A tension is information about a trade-off, not a judgement about you, and nothing here is a score.")}
          </p>
        </CardContent>
      </Card>

      {phase === "loading" && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("alignment.checkingWhatWeAlreadyHave", "Checking what we already have…")}
        </div>
      )}

      {phase === "waiting" && <AlignmentWaiting />}

      {phase === "failed" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {t("alignment.thatRunDidnTFinish", "That run didn't finish")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("alignment.somethingBrokeOnOurSide", "Something broke on our side part-way through. Nothing you've entered was lost, and running it again is safe.")}
            </p>
            {jobError && (
              <p className="rounded border border-border bg-muted/40 p-2 text-xs text-muted-foreground">
                {jobError}
              </p>
            )}
            <Button type="button" onClick={start} disabled={isStarting}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
              {t("alignment.tryAgain", "Try again")}
            </Button>
          </CardContent>
        </Card>
      )}

      {phase === "lost" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {t("alignment.weVeLostTrackOf", "We've lost track of that run")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("alignment.thatJobIsnTThere", "That job isn't there any more. Starting a fresh one costs you nothing but the wait.")}
            </p>
            <Button type="button" onClick={start} disabled={isStarting}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
              {t("alignment.startANewOne", "Start a new one")}
            </Button>
          </CardContent>
        </Card>
      )}

      {phase === "idle" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CircleDashed
                className="h-4 w-4 text-muted-foreground"
                aria-hidden
              />
              {t("alignment.nothingHasBeenRunYet", "Nothing has been run yet")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {storedFailed && (
              <p className="text-sm text-muted-foreground">
                {t("alignment.weCouldnTCheckWhether", "We couldn't check whether you've already run this — that's a fault on our side, not a sign there's nothing here. Running it again is safe either way.")}
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              {t("alignment.thisOneIsComputedRather", "This one is computed rather than stored, so it has to be asked for. It reads your goals and your behavioural profile and takes a little while — long enough that we hand it off and come back for it.")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("alignment.youCanRunItNow", "You can run it now whatever state those two steps are in. It will tell you what it was missing rather than pretend it wasn't.")}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" onClick={start} disabled={isStarting}>
                {t("alignment.runTheAlignment", "Run the alignment")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(ROUTES.DIRECTION_SETTING.GOALS)}
              >
                {t("alignment.setMyGoals", "Set my goals")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(ROUTES.DIRECTION_SETTING.PORTRAIT)}
              >
                {t("alignment.seeWhoIAm", "See who I am")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* The report outlives the phase it was produced in: a failed re-run or a
          lost job id shouldn't take the last good answer off the screen. */}
      {view && phase !== "loading" && (
        <div className="space-y-4">
          {phase !== "ready" && (
            <p className="text-sm text-muted-foreground">
              {t("alignment.belowIsYourMostRecent", "Below is your most recent completed run.")}
            </p>
          )}
          <AlignmentReportView report={view} onEstablish={goEstablish} />
          {phase === "ready" && (
            <div className="border-t pt-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={start}
                disabled={isStarting}
              >
                <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
                {t("alignment.runItAgain", "Run it again")}
              </Button>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("alignment.worthDoingAfterYouChange", "Worth doing after you change your goals or take a new assessment. Nothing else about this reads differently.")}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
