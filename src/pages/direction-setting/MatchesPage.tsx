import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react"
import { Trans, useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { ArrowRight, ChevronDown, ListOrdered, Loader2, MapPin, Pause, SearchX, Target, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import { useMatches } from "@/hooks/direction-setting/useMatches"
import { useAdvanceJourney, useJourney } from "@/hooks/direction-setting/useJourney"
import { useFitDetail } from "@/hooks/job-fit/useFitDetail"
import { FIT_MATCHES_STALE_MS, useFitMatches } from "@/hooks/job-fit/useFitMatches"
import { useFitComponents } from "@/hooks/job-fit/useFitComponents"
import { useFitSharedDisplayEnabled } from "@/hooks/switches/useFitSharedDisplayEnabled"
import { useJobFitComponentsEnabled } from "@/hooks/switches/useJobFitComponentsEnabled"
import { useGoalsCompactLayoutEnabled } from "@/hooks/switches/useGoalsCompactLayoutEnabled"
import { displayFitPercent } from "@/components/fit/fit"
import { asOverall } from "@/components/fit/components"
import { hasLocalJobSet } from "@/lib/job-fit/matches"
import { withPrism } from "@/lib/withPrism"
import type { FitMethod, FitOrder } from "@/types/job-fit"
import { FitMatchList } from "@/components/fit/FitMatchList"
import { FitResult } from "@/components/fit/FitResult"

/**
 * Stages 7 and 8 — "which roles actually suit me?" and "how far off am I?".
 *
 * Both stages live on one page on purpose: a list of role names with no read of
 * the gap is a tease, and a gap read with no role attached is abstract. Picking
 * a match opens its breakdown in place, so the answer to "how far off am I?"
 * never costs a page load or a lost scroll position.
 *
 * Three things this page is built around:
 *
 * 1. **It reuses Job-Fit outright.** The rows come from the same
 *    `/v1/blueprint/fit/matches` read the Job-Fit vertical uses, the breakdown
 *    from the same `/v1/blueprint/fit/{jobId}`, and the percentages from the same
 *    `displayFitPercent` helper, drawn by the shared `@/components/fit` list and
 *    result (FIT-5) — so a number here and the same number over there can
 *    never drift. Only the chrome is Direction Setting's, because this vertical's
 *    surfaces are calm and neutral where Job-Fit's are teal-branded.
 * 2. **Self-advocacy leads the breakdown, gaps follow.** Someone using this page
 *    is often between jobs. The dimensions where they already meet or beat the
 *    benchmark are the ones they should be saying out loud in an interview, and
 *    they are the part a gap-first layout buries. So they go first, and they get
 *    the largest card on the page.
 * 3. **The empty state is the real state.** Matching runs against *published*
 *    role benchmarks — an organisation's own, plus a shared library open to
 *    everyone. Someone arriving without an employer sees only the shared library.
 *    That library was empty for a long time, which made this page's zero-row
 *    state the *normal* one; it now carries 32 org-agnostic roles, so the empty
 *    state is back to being genuinely exceptional. It still has to read as an
 *    honest "there's nothing to compare you with yet" when it happens — never as
 *    a fault in them, never as a bug, and never patched over with invented
 *    sample roles.
 *
 * One thing this page must NOT show: the gap engine's band beside a closeness
 * percentage (4.1, option D; see below).
 */

type TFn = ReturnType<typeof useTranslation>["t"]

/** A toggle option. `hint` is FIT-5b's (shared display on) and absent before it. */
type MethodOption = { value: FitMethod; label: string; hint?: string }

/** How the list is ordered. Both reads are live; the wording avoids jargon. */
const methodsFor = (t: TFn): MethodOption[] => [
  { value: "gap", label: t("matches.methods.gap", "Closest to the role") },
  { value: "closeness", label: t("matches.methods.closeness", "Best overall match") },
]

/**
 * FIT-5b, decision 3 — the same toggle while `fit_shared_display` is on.
 * "Overall" means Overall fit only, so both reads are named for what they are:
 * two PRISM reads. The plain-language framing stays, as the hint.
 */
const sharedMethodsFor = (t: TFn): MethodOption[] => [
  {
    value: "gap",
    label: t("matches.sharedMethods.gap.label", "PRISM: gap"),
    hint: t("matches.sharedMethods.gap.hint", "Closest to the role"),
  },
  {
    value: "closeness",
    label: t("matches.sharedMethods.closeness.label", "PRISM: closeness"),
    hint: t("matches.sharedMethods.closeness.hint", "Closest in shape to the role's profile"),
  },
]

/**
 * JF-14b — which jobs come first, for someone whose organisation has a local job
 * set. "Local jobs first" is the server's default (JF-14); "Best fit" is the
 * pure fit order. Either way each row still says Local or National.
 */
const ordersFor = (
  t: TFn
): { value: FitOrder; label: string; hint: string; icon: LucideIcon }[] => [
  {
    value: "local",
    label: t("matches.orders.local.label", "Local jobs first"),
    hint: t("matches.orders.local.hint", "Your organisation's own roles first, then every other role"),
    icon: MapPin,
  },
  {
    value: "fit",
    label: t("matches.orders.fit.label", "Best fit"),
    hint: t("matches.orders.fit.hint", "Every role in order of how well it fits you"),
    icon: ListOrdered,
  },
]

/** The journey stage whose artefact is the person's target role. */
const TARGET_STAGE = "7"

/** The stages that still work when matching has nothing to show. */
const elsewhereFor = (t: TFn, withoutCareers = false): { to: string; label: string; blurb: string }[] => [
  {
    to: ROUTES.DIRECTION_SETTING.CAREERS,
    label: t("matches.elsewhere.careers.label", "Career areas"),
    blurb: t("matches.elsewhere.careers.blurb", "Which kinds of work suit how you're wired — no job listings needed."),
  },
  {
    to: ROUTES.DIRECTION_SETTING.PORTRAIT,
    label: t("matches.elsewhere.portrait.label", "Who I am"),
    blurb: t("matches.elsewhere.portrait.blurb", "A plain-language read of your strengths you can borrow for a CV."),
  },
  {
    to: ROUTES.DIRECTION_SETTING.INTERVIEW,
    label: t("matches.elsewhere.interview.label", "Interview prep"),
    blurb: t("matches.elsewhere.interview.blurb", "Work out what to say about yourself, and practise saying it."),
  },
].filter((item) => !(withoutCareers && item.to === ROUTES.DIRECTION_SETTING.CAREERS))

/*
 * No fit tier and no Excellent/Good/Moderate/Poor band on this page (4.1,
 * option D). The band is the fit tier in other words, and the four-tier cut is
 * not calibrated; the percentage and the order carry the read. `fitBand`,
 * `displayBand`, `tier` and `baseTier` still arrive on the wire — they are just
 * not rendered here.
 */

/**
 * Nothing to match against.
 *
 * The most-visited state on this page, and the one that must not look broken.
 * It names the real cause (the shared library of role benchmarks is still being
 * reviewed), says plainly that it is not about the person, and hands them the
 * stages that do work today. No invented sample roles: a fake match here would
 * be the single most damaging thing this page could do.
 */
function NothingToMatchYet({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation("directionPages")
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <SearchX className="h-4 w-4 text-muted-foreground" aria-hidden />
          {t("matches.thereArenTAnyRoles", "There aren't any roles to compare you with yet")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3 text-sm text-muted-foreground">
          {compact ? (
            // DS-2.matches — the two explanatory paragraphs as one sentence. It
            // makes no claim about how far the shared library has got (M15).
            <p>
              {t("matches.compactEmpty", "Matching compares you with published role benchmarks — an employer's own, or the shared library — and none are available to you yet.")}
            </p>
          ) : (
            <>
              <p>
                <Trans i18nKey="matches.stepLinesUpAgainst" ns="directionPages">
                  {"This step lines your profile up against "}
                  <em>{"published role benchmarks"}</em>
                  {" — the detailed profiles of what a role actually asks for. Those come from two places: an employer's own library, and a shared library that's open to everyone."}
                </Trans>
              </p>
              <p>
                {t("matches.ifYouReNotAttached", "If you're not attached to an employer here, the shared library is all there is — and it's still being built. Every benchmark in it is read and checked by a person before it's published, and that work isn't finished, so right now there's nothing on the other side of the comparison.")}
              </p>
            </>
          )}
          <p className="font-medium text-foreground">
            {t("matches.nothingIsMissingFromYour", "Nothing is missing from your profile, and nothing has gone wrong. When the first benchmarks are published, your matches will appear here on their own — you won't have to redo anything.")}
          </p>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">{t("matches.inTheMeantimeTheseDo", "In the meantime, these do work:")}</p>
          <ul className="space-y-2">
            {elsewhereFor(t).map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:border-primary/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {item.blurb}
                    </span>
                  </span>
                  <ArrowRight
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * N1-b-a (2026-11-27). Nothing to match because the person has no PRISM on file.
 *
 * The server says so (`emptyReason: "no_prism"`, sent only on an empty list with
 * no authoritative PRISM). `NothingToMatchYet` tells everyone "nothing is
 * missing from your profile", which is false here, so this card says what is
 * missing and sends the person to Establish, Direction Setting's own door to
 * PRISM. Career areas is left out of "these do work": it needs PRISM too.
 */
function NoPrismToMatchYet({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation("directionPages")
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <SearchX className="h-4 w-4 text-muted-foreground" aria-hidden />
          {withPrism(t("matches.noPrism.title", "Matching needs your PRISM first"))}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3 text-sm text-muted-foreground">
          {/* DS-2.matches: the body restates the title, so compact drops it. */}
          {!compact && (
            <p>
              {withPrism(t("matches.noPrism.body", "This step lines your profile up against published role benchmarks, and your PRISM is your side of that comparison. Until it is on file there is nothing to compare."))}
            </p>
          )}
          <p>
            {withPrism(t("matches.noPrism.note", "Nothing has gone wrong and nothing you've done has been lost. Once your PRISM is added, your matches will appear here."))}
          </p>
        </div>
        <Button asChild>
          <Link to={ROUTES.DIRECTION_SETTING.ESTABLISH}>
            {withPrism(t("matches.noPrism.button", "Add your PRISM"))}
            <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <div>
          <p className="mb-2 text-sm font-medium">{t("matches.inTheMeantimeTheseDo", "In the meantime, these do work:")}</p>
          <ul className="space-y-2">
            {elsewhereFor(t, true).map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:border-primary/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.label}</span>
                    <span className="block text-xs text-muted-foreground">{item.blurb}</span>
                  </span>
                  <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * The paused card's operator note. Today it is always open. Under the compact
 * layout (DS-2.matches, K4) the same box sits behind a closed "Turning it on"
 * disclosure — kept, not deleted, because it is the only place the action is
 * written. Its wording, the flag names and the runbook path are the children,
 * untouched.
 */
function OperatorNote({ compact, children }: { compact: boolean; children: ReactNode }) {
  const { t } = useTranslation("directionPages")
  const [open, setOpen] = useState(false)
  const panelId = useId()
  if (!compact) {
    return (
      <div className="rounded-md border border-dashed bg-muted/40 p-3 text-xs">
        <p className="font-medium text-foreground">{t("matches.turningItOn", "Turning it on")}</p>
        {children}
      </div>
    )
  }
  return (
    <div className="rounded-md border border-dashed bg-muted/40 p-3 text-xs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("matches.turningItOn", "Turning it on")}
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={panelId} hidden={!open}>
        {children}
      </div>
    </div>
  )
}

/**
 * Matching switched off platform-side.
 *
 * Distinct from "nothing to match against", and worth its own words: an empty
 * library is a gap being filled, whereas this is a feature deliberately held
 * back. Telling someone "no results" when the truth is "we haven't turned it on"
 * would be a small lie with a long tail.
 */
function MatchingPaused({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation("directionPages")
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Pause className="h-4 w-4 text-muted-foreground" aria-hidden />
          {t("matches.roleMatchingIsSwitchedOff", "Role matching is switched off for now")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        {compact ? (
          <p>
            {t("matches.compactPaused", "We've paused this step while the matching is checked over. It's a deliberate hold, not a fault at your end — it'll come back on without you doing anything, and everything else in your journey is unaffected.")}
          </p>
        ) : (
          <>
            <p>
              {t("matches.weVePausedThisStep", "We've paused this step while the matching is checked over. It's a deliberate hold, not a fault at your end and nothing to do with your profile — it'll come back on without you doing anything.")}
            </p>
            <p>
              {t("matches.everythingElseInYourJourney", "Everything else in your journey is unaffected, and anything you finish now feeds straight into your matches the moment they're back.")}
            </p>
          </>
        )}
        {/* The operator note. Someone seeing this card is usually one env var
            away from matches working, and previously the page gave them nothing
            to act on — so the most common response was to go looking for a fault
            in the user's profile, where there isn't one. Plain text rather than
            a link: this is a deploy-time change, not something to click. */}
        <OperatorNote compact={compact}>
          <p className="mt-1">
            <Trans i18nKey="matches.turningItOnNote" ns="directionPages">
              {"Matching is always computed — this flag only controls who can see it. Set "}
              <code className="rounded bg-muted px-1">BLUEPRINT_MATCHING_ENABLED=true</code>
              {" on the blueprint-service Lambda via CDK ("}
              <code className="rounded bg-muted px-1">-c blueprintMatching=true</code>
              {"), not by editing the Lambda directly — a direct edit is reverted by the next deploy. Full steps in "}
              <code className="rounded bg-muted px-1">docs/runbooks/enable_role_matching.md</code>
              {"."}
            </Trans>
          </p>
          <p className="mt-1">
            {t("matches.thisGatesJobMatchesAnd", "This gates Job Matches, and Job Matches gates My Plan and Interview Prep — so all three come back together.")}
          </p>
        </OperatorNote>
        <Button asChild variant="outline" size="sm">
          <Link to={ROUTES.DIRECTION_SETTING.JOURNEY}>
            {t("matches.backToYourJourney", "Back to your journey")}
            <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

export default function MatchesPage() {
  const { t } = useTranslation("directionPages")
  const [method, setMethod] = useState<FitMethod>("gap")
  const [picked, setPicked] = useState<string | null>(null)
  // JF-14b — "local" is today's request (no `order` sent); only "fit" changes
  // anything, and only for someone whose organisation has a local job set.
  const [order, setOrder] = useState<FitOrder>("local")
  // Set once the person changes the order on this visit. From then on a default
  // that moved only because the order changed is NOT recorded as their target:
  // the stage-7 target changes only by an explicit pick (see the effect below).
  const orderChanged = useRef(false)
  const fitOrder = order === "fit"
  // FIT-5b — the shared fit display. Fails closed: off, loading or unreadable
  // all read as off, and off is FIT-5a's page exactly.
  const shared = useFitSharedDisplayEnabled()
  // DS-2.matches — the compact layout (`goals_compact_layout`). Read once here
  // with the other hooks. It changes wording and what is collapsed, nothing
  // else: the same rows, toggles, hooks, arguments and the writer effect below
  // run on every path. Fails closed: loading, error and 404 read as off, and
  // off is today's page byte for byte.
  const compact = useGoalsCompactLayoutEnabled()
  // Off: exactly FIT-5a's call — `useMatches(method)`, its own key and its
  // 60 s cache. On: idle, and the page reads Career Fit's key instead (one
  // matches hook, one cache, 5 minutes — decision 9), so moving between Career
  // Fit and here no longer costs a second GET and a second snapshot row.
  //
  // While the switch is still loading the page is OFF (fail closed), so a cold
  // first visit may already have its own read in flight when the switch says
  // on. Those rows come from the same endpoint under the same method, so they
  // are shown until the shared read lands rather than flashing the spinner.
  //
  // JF-14b: `order` is appended only when it is "fit", so the default calls are
  // argument-for-argument today's (pinned by jf14b-ds-default-golden).
  const dsArgs: Parameters<typeof useMatches> = shared
    ? fitOrder
      ? [method, { enabled: false }, "fit"]
      : [method, { enabled: false }]
    : fitOrder
      ? [method, undefined, "fit"]
      : [method]
  const dsQuery = useMatches(...dsArgs)
  const sharedOptions = { enabled: shared, staleTime: FIT_MATCHES_STALE_MS }
  const sharedArgs: Parameters<typeof useFitMatches> = fitOrder
    ? [method, sharedOptions, "fit"]
    : [method, sharedOptions]
  const sharedQuery = useFitMatches(...sharedArgs)
  const data = shared
    ? sharedQuery.data
      ? { matches: sharedQuery.data, gated: sharedQuery.gated, emptyReason: sharedQuery.emptyReason }
      : dsQuery.data
    : dsQuery.data
  const isLoading = shared ? sharedQuery.isLoading && !dsQuery.data : dsQuery.isLoading
  const isError = shared ? sharedQuery.isError : dsQuery.isError
  const advance = useAdvanceJourney()
  // DS-7 — what stage 7 already holds. `hasSavedTarget` comes from
  // `artefactKeys` (every backend sends it); `savedTarget` names the role and is
  // newer, so it may be absent. Until the journey has loaded, nothing is known,
  // and an unknown is never treated as "nothing saved".
  const { data: journey } = useJourney()
  const journeyLoaded = journey !== undefined
  const hasSavedTarget = journey?.artefactKeys?.includes(TARGET_STAGE) === true
  const savedTarget = journey?.savedTarget ?? null

  const matches = data?.matches ?? []
  const gated = data?.gated === true
  // N1-b-a: why the rows shown are empty, read from the query whose rows they are.
  const emptyReason = data?.emptyReason ?? null
  const inList = (jobId: string | null | undefined): jobId is string =>
    !!jobId && matches.some((m) => m.jobId === jobId)
  // A role picked on this visit, else the role already saved as the target (if
  // it is still in the list), else the best match — so nobody has to click to
  // see anything. Derived, not stored: a refetch that reorders the list can't
  // strand the page on a role that is no longer in it.
  const savedInList = savedTarget && inList(savedTarget.jobId) ? savedTarget.jobId : null
  const selectedId = inList(picked) ? picked : (savedInList ?? matches[0]?.jobId ?? null)
  const selected = matches.find((m) => m.jobId === selectedId) ?? null
  // JF-14b — offer the order only when it changes something: the server marked
  // at least one of the person's own organisation's roles `local`.
  // (Never while gated: the list, and this toggle inside it, is not drawn then.)
  const showOrder = hasLocalJobSet(matches)
  const chooseOrder = (next: FitOrder) => {
    if (next === order) return
    orderChanged.current = true
    setOrder(next)
  }

  // FIT-5b — Overall fit on the rows and the breakdown headline, read the way
  // Career Fit reads it (same route, same query key, so the two share a cache).
  // Only asked for while the shared display is on; the components switch is
  // not even read otherwise, so the off path makes no new request. Decision 7:
  // the rows stay in the server's order — Overall fit changes the figure on
  // each row, never which row is first, because `matches[0]` is what stage 7
  // records as the person's target role (FIT-3-F1, FIT-5-F3).
  const componentsOn = useJobFitComponentsEnabled(shared)
  const componentJobs = useMemo(
    () =>
      shared && !gated
        ? (sharedQuery.data ?? []).map((m) => ({ jobId: m.jobId, fitScore: displayFitPercent(m) }))
        : [],
    [shared, gated, sharedQuery.data],
  )
  const components = useFitComponents(componentJobs, shared && componentsOn)
  const overallJobs =
    shared && components.data?.mode === "overall" ? components.data.jobs : undefined
  const selectedOverall = selectedId ? asOverall(overallJobs?.[selectedId])?.overall : undefined

  const { data: detail, isLoading: detailLoading } = useFitDetail(
    selectedId ?? undefined,
    method
  )

  /**
   * Record stages 7 and 8 on the journey — the step this page was missing.
   *
   * Everything downstream (the plan, the ROI, the rehearsal's self-advocacy
   * read) is built from `direction_journey.artefacts`, keyed by stage. This
   * page renders both stages and was the only surface that could write them,
   * but never did: it read matches and fit detail and kept both in React
   * Query alone. So the plan reported "no target role and no gaps on file"
   * however long someone spent here, and the ROI refused to compute for want
   * of a target — and following the instruction to "work through stages 7 and
   * 8" changed nothing, because there was nothing to change.
   *
   * Stage 7 is wrapped as `{targetRole}` deliberately: `compute_plan` picks
   * that key out of the artefact, and the fit row nested underneath carries
   * `roleTitle` + `jobId`, which `normalise_target_role` reads. Stage 8 stores
   * the fit detail as-is — `collect_gaps` reads `criticalGaps`,
   * `coachingGaps`, `overdoneFlags` and `skillGaps` straight off it.
   *
   * Fire-and-forget, and only ever additive: this is bookkeeping that must not
   * cost the user a spinner, and a failed write leaves the stage where it was
   * rather than claiming progress that isn't stored.
   *
   * DS-7 — a visit never replaces a saved target. Only a role the person picks
   * is written over one. The pre-selected default is written only when stage 7
   * holds nothing at all (the journey has loaded and has no stage-7 artefact),
   * at most once per visit, and never after the order was changed: stage 8's
   * gaps feed stage 9's plan, so a first visit that wrote nothing would leave
   * the plan with "no target role and no gaps on file" for anyone who read the
   * default and never clicked.
   */
  const recorded = useRef<string | null>(null)
  const autoWritten = useRef(false)
  useEffect(() => {
    if (gated || !selected || !detail) return
    // The two reads are separate queries. `useFitDetail` currently clears its
    // data when the job id changes, so `detail` cannot lag `selected` — but
    // that is a caching detail, and adding `placeholderData` to smooth the
    // transition would silently start writing one role's gaps under another
    // role's target. Assert the pairing instead of depending on it.
    if (detail.jobId !== selected.jobId) return
    const chosen = picked === selected.jobId
    if (!chosen) {
      // DS-7: not known yet, or already saved — write nothing.
      if (!journeyLoaded || hasSavedTarget) return
      // JF-14b: a default that moved because the list was re-ordered is not a
      // choice, and must not replace the target already recorded on this visit.
      if (orderChanged.current) return
      // DS-7: one default per visit. The journey refetch that would show it as
      // saved can lag a re-ordering refetch of the matches.
      if (autoWritten.current) return
    }
    // One write per role. Without this the effect re-fires on every refetch
    // and rewrites the same artefact indefinitely.
    if (recorded.current === selected.jobId) return
    recorded.current = selected.jobId
    if (!chosen) autoWritten.current = true

    advance.mutate({
      stageId: TARGET_STAGE,
      state: "complete",
      artefact: { targetRole: selected as unknown as Record<string, unknown> },
    })
    advance.mutate({
      stageId: "8",
      state: "complete",
      artefact: detail as unknown as Record<string, unknown>,
    })
    // `advance` is a stable mutation object; including it would re-run this on
    // every render for no benefit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gated, selected, detail, picked, journeyLoaded, hasSavedTarget])

  // DS-7 — say what stays saved, so a list headed by another role never reads
  // as the target having changed. Only before the person picks something.
  const targetNote = !picked && hasSavedTarget
    ? savedInList
      ? t("matches.savedTargetIs", {
          defaultValue: "Your saved target role is {{role}}. Pick another role to change it.",
          role: savedTarget?.roleTitle || t("matches.theOneSelectedBelow", "the one selected below"),
        })
      : savedTarget
        ? savedTarget.roleTitle
          ? t("matches.savedTargetNotInListNamed", {
              defaultValue: "Your saved target role, {{role}}, isn't in this list right now. It stays your target unless you pick a role here.",
              role: savedTarget.roleTitle,
            })
          : t("matches.savedTargetNotInListUnnamed", "Your saved target role isn't in this list right now. It stays your target unless you pick a role here.")
        : t("matches.savedTargetUnnamed", "You already have a target role saved. It stays your target unless you pick a role here.")
    : null

  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">{t("matches.jobMatches", "Job matches")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {compact
            ? t("matches.compactSub", "Roles that suit you, and how far you are from each.")
            : t("matches.whichRolesSuitTheWay", "Which roles suit the way you're actually wired, and how far you are from each one. Pick a role to see where you already match it and where there's ground to make up.")}
        </p>
      </header>
      <FitMatchList
        variant="ds"
        matches={matches}
        selectedId={selectedId}
        onSelect={setPicked}
        components={overallJobs}
        state={{ isLoading, isError, gated, gatedHidesRows: true }}
        slots={{
          loading: (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              {t("matches.liningYourProfileUpAgainst", "Lining your profile up against published roles…")}
            </div>
          ),
          error: (
            <Card>
              <CardContent className="p-6">
                <p className="text-sm text-muted-foreground">
                  {t("matches.weCouldnTLoadYour", "We couldn't load your matches just now. Refresh to try again — nothing you've done has been lost.")}
                </p>
              </CardContent>
            </Card>
          ),
          gated: <MatchingPaused compact={compact} />,
          empty: emptyReason === "no_prism" ? <NoPrismToMatchYet compact={compact} /> : <NothingToMatchYet compact={compact} />,
          wrapList: (list) => (
            <>
              <section aria-labelledby="ds-matches-heading">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 id="ds-matches-heading" className="flex items-center gap-2 text-sm font-medium">
                    <Target className="h-4 w-4 text-muted-foreground" aria-hidden />
                    {matches.length === 1
                      ? t("matches.rolesToCompareOne", {
                          defaultValue: "{{total}} role to compare with",
                          total: matches.length,
                        })
                      : t("matches.rolesToCompareMany", {
                          defaultValue: "{{total}} roles to compare with",
                          total: matches.length,
                        })}
                  </h2>
                  <div
                    role="radiogroup"
                    aria-label={t("matches.howToOrderYourMatches", "How to order your matches")}
                    className="inline-flex rounded-lg border border-border p-0.5"
                  >
                    {(shared ? sharedMethodsFor(t) : methodsFor(t)).map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        role="radio"
                        title={m.hint}
                        aria-checked={method === m.value}
                        onClick={() => setMethod(m.value)}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-xs transition-colors",
                          method === m.value
                            ? "bg-primary/10 font-medium text-primary"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {showOrder && (
                  <div
                    data-jf14b-order-toggle=""
                    className="mb-2 flex flex-wrap items-center justify-end gap-2"
                  >
                    <span aria-hidden className="text-xs text-muted-foreground">
                      {t("matches.show", "Show")}
                    </span>
                    <div
                      role="radiogroup"
                      aria-label={t("matches.whichJobsComeFirst", "Which jobs come first")}
                      className="inline-flex rounded-lg border border-border p-0.5"
                    >
                      {ordersFor(t).map((o) => {
                        const Icon = o.icon
                        return (
                          <button
                            key={o.value}
                            type="button"
                            role="radio"
                            title={o.hint}
                            aria-checked={order === o.value}
                            onClick={() => chooseOrder(o.value)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs transition-colors",
                              order === o.value
                                ? "bg-primary/10 font-medium text-primary"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden />
                            {o.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {targetNote && (
                  <p data-ds7-target-note="" className="mb-2 text-xs text-muted-foreground">
                    {targetNote}
                  </p>
                )}

                {list}
              </section>

              <section aria-labelledby="ds-breakdown-heading">
                <h2 id="ds-breakdown-heading" className="mb-2 text-sm font-medium">
                  {t("matches.whereYouStand", "Where you stand")}
                </h2>
                {detailLoading && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    {t("matches.workingOutWhereYouStand", "Working out where you stand against this role…")}
                  </div>
                )}
                {!detailLoading && detail && selected && <FitResult variant="ds" data={detail} overall={selectedOverall} compact={compact || undefined} />}
                {!detailLoading && !detail && (
                  <Card>
                    <CardContent className="p-6">
                      <p className="text-sm text-muted-foreground">
                        {t("matches.weCouldnTOpenThe", "We couldn't open the breakdown for this role. Pick another, or try again in a moment.")}
                      </p>
                    </CardContent>
                  </Card>
                )}
              </section>
            </>
          ),
        }}
      />
    </div>
  )
}
