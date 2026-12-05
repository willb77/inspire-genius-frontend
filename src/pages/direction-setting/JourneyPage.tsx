import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CircleDashed,
  Download,
  Loader2,
  Lock,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import {
  useJourney,
  useJourneyReport,
  useResetJourney,
} from "@/hooks/direction-setting/useJourney"
import type {
  JourneyStage,
  ReportFormat,
  StageState,
} from "@/types/direction-setting"
import { withPrism } from "@/lib/withPrism"

/**
 * The journey map — the home surface of Direction Setting.
 *
 * Its single job is to answer "what is the one next thing?". Everything else on
 * the page is context for that answer.
 *
 * Two deliberate product choices, both worth preserving:
 *
 * 1. **Nothing is locked.** Every stage is enterable regardless of what came
 *    before. A stage missing its inputs explains what it is missing instead of
 *    refusing — a new user meeting a wall of padlocks is the exact failure the
 *    self-serve door exists to avoid.
 * 2. **The next action is the first INCOMPLETE stage, not the furthest
 *    reached.** Someone who got to job matches but never did the goal interview
 *    is sent back to the goal interview, because everything downstream of it is
 *    reading half a person. That decision is made server-side; this page renders
 *    it rather than recomputing it.
 */

/** Where each stage id lives. Ids are the backend's, so this map is the seam. */
const STAGE_ROUTE: Record<string, string> = {
  "0": ROUTES.DIRECTION_SETTING.ESTABLISH,
  "1": ROUTES.DIRECTION_SETTING.ESTABLISH,
  "2": ROUTES.DIRECTION_SETTING.PORTRAIT,
  "3": ROUTES.DIRECTION_SETTING.CAREERS,
  "4": ROUTES.DIRECTION_SETTING.SALARY,
  "5": ROUTES.DIRECTION_SETTING.GOALS,
  "6": ROUTES.DIRECTION_SETTING.ALIGNMENT,
  "7": ROUTES.DIRECTION_SETTING.MATCHES,
  "8": ROUTES.DIRECTION_SETTING.MATCHES,
  "9": ROUTES.DIRECTION_SETTING.PLAN,
  "10": ROUTES.DIRECTION_SETTING.PLAN,
  "11": ROUTES.DIRECTION_SETTING.INTERVIEW,
  "12": ROUTES.DIRECTION_SETTING.REHEARSE,
}

/**
 * The same needs, in one or two words, for the tile chip.
 *
 * A tile in a 7-column grid is about 165px wide, so "your PRISM results" wraps
 * to three lines and the sentence around it to five. The long form is still
 * what the tooltip says — this is only what fits on the face.
 */
// Resolved at render inside `StageTile` (hooks cannot run at module level); the
// backend's `needs` ids are the keys, and an unknown id falls through to itself.

function StateIcon({ state }: { state: StageState }) {
  if (state === "complete") {
    return <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
  }
  if (state === "in_progress") {
    return <Loader2 className="h-3.5 w-3.5 text-primary" aria-hidden />
  }
  if (state === "skipped") {
    return <CircleDashed className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
  }
  return <CircleDashed className="h-3.5 w-3.5 text-muted-foreground/50" aria-hidden />
}

/**
 * One stage, as a tile in the map.
 *
 * This was a full-width row per stage — thirteen of them, so the map needed
 * scrolling before you could see the shape of the journey, which is the one
 * thing a map is for.
 *
 * **Why the tile is this terse.** Thirteen stages in two rows fixes the grid at
 * seven columns, and seven columns inside the max-w-4xl journey body is ~120px
 * per tile (DS-COMPACT-1 shrank it from ~165px). At that width every sentence wraps to four or five lines and the tiles
 * end up taller than the rows they replaced. So the face carries only what
 * stays on one or two lines — number, name, and the state as a chip — and the
 * prose moves into `title`.
 *
 * Nothing is *lost*: the tooltip carries the stage's question, its outcome and
 * the full readiness sentence, and the readiness chip keeps the distinction
 * visible on the face. That distinction is the reason to look at this page at
 * all — "ready" and "thin without PRISM" are the difference between a door you
 * can open now and one that will disappoint you — so it is a coloured chip
 * rather than a hover, even though its wording had to shrink to fit.
 */
function StageTile({
  stage,
  isNext,
  onOpen,
}: {
  stage: JourneyStage
  isNext: boolean
  onOpen: (id: string) => void
}) {
  const { t } = useTranslation("directionPages")
  const done = stage.state === "complete" || stage.state === "skipped"
  const NEEDS_SHORT: Record<string, string> = {
    prism: "PRISM",
    goals: t("journey.needsShort.goals", "goals"),
    careers: t("journey.needsShort.careers", "careers"),
    blueprints: t("journey.needsShort.blueprints", "benchmarks"),
    gaps: t("journey.needsShort.gaps", "gaps"),
    plan: t("journey.needsShort.plan", "plan"),
    salary: t("journey.needsShort.salary", "salary"),
    guide: t("journey.needsShort.guide", "guide"),
  }
  /** Plain-language reason a stage will be thin, keyed by the backend's `needs`. */
  const NEEDS_LABEL: Record<string, string> = {
    prism: t("journey.needsLabel.prism", "your PRISM results"),
    goals: t("journey.needsLabel.goals", "your goals"),
    careers: t("journey.needsLabel.careers", "your career areas"),
    blueprints: t("journey.needsLabel.blueprints", "published role benchmarks"),
    gaps: t("journey.needsLabel.gaps", "your gap analysis"),
    plan: t("journey.needsLabel.plan", "your plan"),
    salary: t("journey.needsLabel.salary", "salary data"),
    guide: t("journey.needsLabel.guide", "your interview guide"),
  }
  // `unmetNeeds` is the live view; `needs` is the standing list. Fall back only
  // when the backend predates the field — `?? stage.needs` on an empty served
  // array would wrongly re-list satisfied requirements.
  const missing = stage.unmetNeeds ?? stage.needs
  const thin = !done && missing.length > 0
  const ready = !done && missing.length === 0 && stage.needs.length > 0

  // Everything the face can't hold. Assembled here so the tile stays readable
  // and so hovering any tile answers "what is this stage and can I open it?".
  const tooltip = [
    stage.question,
    stage.outcome,
    thin
      ? t("journey.thinWithoutTooltip", {
          defaultValue: "Thin without {{needs}} — you can still open it",
          needs: missing
            .map((n) => NEEDS_LABEL[n] ?? n)
            .join(t("journey.needsJoiner", " and ")),
        })
      : ready
        ? t("journey.readyTooltip", "Ready — everything it needs is on file")
        : null,
  ]
    .filter(Boolean)
    .join("\n\n")

  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={() => onOpen(stage.id)}
        aria-current={isNext ? "step" : undefined}
        title={tooltip || undefined}
        className={cn(
          "flex h-full w-full flex-col gap-0.5 rounded-md border px-1.5 py-1 text-left transition-colors",
          isNext
            ? "border-primary bg-primary/5"
            : "border-border bg-background hover:border-primary/50"
        )}
      >
        <span className="flex items-center gap-1">
          <span
            className={cn(
              "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px] font-medium",
              done
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : isNext
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-muted text-muted-foreground"
            )}
          >
            {stage.id}
          </span>
          <StateIcon state={stage.state} />
          <ArrowRight
            className="ml-auto h-3 w-3 shrink-0 text-muted-foreground"
            aria-hidden
          />
        </span>

        <span className="line-clamp-2 block text-[11px] font-medium leading-tight">
          {stage.name}
        </span>

        <span className="mt-auto flex flex-wrap items-center gap-0.5">
          {isNext && (
            <span className="rounded bg-primary/10 px-1 text-[9px] leading-[14px] font-medium text-primary">
              {t("journey.next", "Next")}
            </span>
          )}
          {stage.optional && !done && (
            <span className="rounded bg-muted px-1 text-[9px] leading-[14px] font-medium text-muted-foreground">
              {t("journey.optional", "Optional")}
            </span>
          )}
          {/* Only what is missing *now*. `unmetNeeds` is served; the fallback to
              `needs` keeps an older backend rendering something true-ish rather
              than nothing, but on a current one a satisfied requirement stops
              being mentioned at all. */}
          {thin && (
            <span className="inline-flex items-center gap-0.5 rounded bg-muted px-1 text-[9px] leading-[14px] font-medium text-muted-foreground">
              <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden />
              {t("journey.thinChip", {
                defaultValue: "Thin: {{needs}}",
                needs: missing.map((n) => NEEDS_SHORT[n] ?? n).join(", "),
              })}
            </span>
          )}
          {ready && (
            <span className="rounded bg-emerald-50 px-1 text-[9px] leading-[14px] font-medium text-emerald-700">
              {t("journey.ready", "Ready")}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

/**
 * Export the journey as a document the person keeps.
 *
 * The backend has composed this since the vertical shipped — 13 sections, every
 * format the doc engine supports — and nothing called it. This is that button.
 *
 * Three choices worth stating, because each is about not overselling the file:
 *
 * 1. **Says how much is real before the click, not after.** `done of total` is
 *    rendered on the card. The document itself states completion on the cover,
 *    per section and in the footer, but someone deciding whether to send it to a
 *    mentor should know it is four-thirteenths of a journey without downloading
 *    it first.
 * 2. **No download until the URL exists.** The response is a presigned link, so
 *    the browser fetches from storage directly and a large file never travels
 *    through the SPA. The anchor is created only on success.
 * 3. **A failure says so.** Report generation is the one thing here that can
 *    fail server-side (502 from the doc engine), and a silent no-op on a button
 *    press is indistinguishable from a dead button.
 */
function ExportPanel({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation("directionPages")
  const [format, setFormat] = useState<ReportFormat>("docx")
  const report = useJourneyReport()

  const run = () => {
    report.mutate(format, {
      onSuccess: (data) => {
        if (!data?.downloadUrl) return
        // Deliberately not `window.open`: a popup blocker silently eats it, and
        // a download that does nothing looks identical to a broken button.
        const a = document.createElement("a")
        a.href = data.downloadUrl
        if (data.filename) a.download = data.filename
        document.body.appendChild(a)
        a.click()
        a.remove()
      },
    })
  }

  // Rendered inside the combined action tile on the journey page (DS-COMPACT-1),
  // so it carries no Card of its own — only its heading and controls.
  return (
    <div data-testid="journey-export" className="space-y-2">
      <h2 className="text-base font-semibold leading-none">
        {t("journey.takeItWithYou", "Take it with you")}
      </h2>
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          {t("journey.everythingYouVeDoneSo", "Everything you've done so far, as one document — your portrait, career areas, goals, target role, gaps and plan. Steps you haven't reached yet are listed as not done rather than left out, so nobody reading it can mistake a short document for a thin person.")}
        </p>
        <p className="text-sm">
          <span className="font-medium">
            {t("journey.exportStepsCount", {
              defaultValue: "{{done}} of {{total}} steps",
              done,
              total,
            })}
          </span>{" "}
          <span className="text-muted-foreground">
            {done === 0
              ? t("journey.exportMostlyEmpty", "— you can still export it, it will just be mostly empty.")
              : t("journey.exportAreInDocument", "are in the document.")}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label={t("journey.fileFormat", "File format")} className="flex gap-1">
            {(["docx", "pdf", "md", "html"] as ReportFormat[]).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={format === f}
                onClick={() => setFormat(f)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs uppercase transition-colors",
                  format === f
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/50"
                )}
              >
                {f}
              </button>
            ))}
          </div>
          <Button type="button" size="sm" disabled={report.isPending} onClick={run}>
            {report.isPending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Download className="mr-1.5 h-4 w-4" aria-hidden />
            )}
            {report.isPending
              ? t("journey.building", "Building…")
              : t("journey.download", "Download")}
          </Button>
        </div>
        {report.isError && (
          <p className="flex items-start gap-1.5 text-sm text-amber-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {t("journey.weCouldnTBuildThe", "We couldn't build the document just now. Try again — nothing you've done has been lost.")}
          </p>
        )}
      </div>
    </div>
  )
}

export default function JourneyPage() {
  const { t } = useTranslation("directionPages")
  const navigate = useNavigate()
  const { data: journey, isLoading, isError } = useJourney()
  const reset = useResetJourney()

  const open = (id: string) => {
    const to = STAGE_ROUTE[id]
    if (to) navigate(to)
  }

  const progress = useMemo(() => {
    const stages = journey?.stages ?? []
    if (!stages.length) return { done: 0, total: 0, pct: 0 }
    const done = stages.filter(
      (s) => s.state === "complete" || s.state === "skipped"
    ).length
    return { done, total: stages.length, pct: Math.round((done / stages.length) * 100) }
  }, [journey])

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("journey.loadingYourJourney", "Loading your journey…")}
        </div>
      </div>
    )
  }

  if (isError || !journey) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">
              {t("journey.weCouldnTLoadYour", "We couldn't load your journey just now. Refresh to try again — nothing you've done has been lost.")}
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const next = journey.nextAction
  const finished = next.id === null

  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">Direction Setting</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("journey.aGuidedPathFromI", "A guided path from “I don't know what I should be doing” to a named role, an honest read of the gap, and a plan to close it. Come back to it whenever — nothing here expires, and every step is saved.")}
        </p>
      </header>

      {/* DS-COMPACT-1 layout: the map first, as compact tiles, then ONE tile
          holding the next action (left) and the export (right). The map and
          the action tile share a max width so the tiles stay small rather than
          stretching across a wide screen. */}
      <div data-testid="journey-body" className="max-w-4xl space-y-4">
      <section aria-labelledby="journey-progress" data-testid="journey-map">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 id="journey-progress" className="text-sm font-medium">
            {t("journey.allSteps", {
              defaultValue: "All {{total}} steps",
              total: progress.total,
            })}
          </h2>
          <span className="text-xs text-muted-foreground">
            {t("journey.progressDone", {
              defaultValue: "{{done}} of {{total}} done",
              done: progress.done,
              total: progress.total,
            })}
          </span>
        </div>
        <div
          className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={progress.pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t("journey.journeyProgress", "Journey progress")}
        >
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${progress.pct}%` }}
          />
        </div>

        {/* Two rows at desktop width: 13 stages over 7 columns is 7 + 6, inside
            the max-w-4xl body so each tile is ~120px rather than stretching.
            The column count steps down on smaller screens rather than forcing
            a horizontal scroll — a map you have to drag is not a map. */}
        <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
          {journey.stages.map((s) => (
            <StageTile
              key={s.id}
              stage={s}
              isNext={s.id === next.id}
              onOpen={open}
            />
          ))}
        </ul>
      </section>

      {/* The one next action, with the export beside it. Next step on the
          left (the reason the page exists), take-it-with-you on the right;
          they stack on narrow screens. */}
      <Card data-testid="journey-actions" className="border-primary/30 bg-primary/[0.03] py-4">
        <CardContent className="grid gap-4 px-4 md:grid-cols-2 md:gap-6">
          <div data-testid="journey-next-step" className="space-y-2">
            <h2 className="text-base font-semibold leading-none">
              {finished
                ? t("journey.allTheWayThrough", "You've been all the way through")
                : t("journey.yourNextStep", "Your next step")}
            </h2>
            <div>
              <p className="font-medium">
                {finished
                  ? next.outcome
                  : t("journey.nextNameQuestion", {
                      defaultValue: "{{name}} — {{question}}",
                      name: next.name,
                      question: next.question,
                    })}
              </p>
              {!finished && (
                <p className="mt-1 text-sm text-muted-foreground">{next.outcome}</p>
              )}
            </div>
            {!finished && next.id && (
              <Button type="button" size="sm" onClick={() => open(next.id as string)}>
                {next.state === "in_progress"
                  ? t("journey.continue", "Continue")
                  : t("journey.start", "Start")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
          <div className="border-t pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
            <ExportPanel done={progress.done} total={progress.total} />
          </div>
        </CardContent>
      </Card>
      </div>

      {progress.done > 0 && (
        <footer className="border-t pt-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={reset.isPending}
            onClick={() => reset.mutate()}
          >
            <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden />
            {t("journey.startOver", "Start over")}
          </Button>
          <p className="mt-1 text-xs text-muted-foreground">
            {withPrism(t("journey.clearsYourProgressThroughThese", "Clears your progress through these steps. Your PRISM results, documents and goals are untouched."))}
          </p>
        </footer>
      )}
    </div>
  )
}
