import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { ROUTES } from "@/constants/routes"
import {
  discoveryErrorMessage,
  isNotOffered,
  useDegreePlan,
  useProgramSchools,
  useSaveDegreePlanInputs,
} from "@/hooks/career-discovery/useCareerDiscovery"
import { exportDegreePlanPdf } from "@/lib/exportDegreePlan"
import { learningOf } from "@/lib/career-discovery/learningSection"
import type { DegreePlanPending, DegreePlanReady, PlanLoad, PlanSeason, PlanTerm } from "@/types/career-discovery"
import ComingNextPage from "./ComingNextPage"
import { DiscoveryError, DiscoveryLoading, NoticeCard, StageHeader } from "./DiscoveryParts"
import { useDiscoveryContext } from "./discoveryContext"
import { withPrism } from "@/lib/withPrism"

/**
 * DISC-5: the degree plan. The server builds every term, credit and refusal;
 * this page shows what it says and never re-orders it. When the server hasn't
 * switched the plan on (403), the page says so instead of failing.
 */
export default function DegreePlanPage() {
  const { journey } = useDiscoveryContext()
  const on = journey.stages.some((s) => s.id === "education" && s.available)
  if (!on) return <ComingNextPage stage="education" />
  return <DegreePlanView enabled={journey.mayProceed} />
}

function DegreePlanView({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation("careerDiscoveryPages")
  const { data, isLoading, isError, error } = useDegreePlan(enabled)
  const header = (
    <StageHeader
      title={t("dpTitle", "Degree plan")}
      lead={t(
        "dpLead",
        "Your chosen program, course by course and term by term: what's left, when you could finish, where it leads and what it costs to get there. Built from your school's published catalog."
      )}
    />
  )
  if (isLoading) return <DiscoveryLoading label={t("dpBuilding", "Building your degree plan")} />
  if (isError || !data) {
    return (
      <div className="space-y-6">
        {header}
        {isNotOffered(error) ? (
          <NoticeCard title={t("dpNotOnTitle", "Not switched on here yet")}>
            <p>{discoveryErrorMessage(error)}</p>
          </NoticeCard>
        ) : (
          <DiscoveryError message={discoveryErrorMessage(error)} />
        )}
      </div>
    )
  }
  if (data.plan === null) {
    return (
      <div className="space-y-6">
        {header}
        <NoPlanYet data={data} />
      </div>
    )
  }
  return (
    <div className="space-y-6">
      {header}
      {data.carriedForward ? (
        <NoticeCard title={t("dpMovedTitle", "Your plan moved to the new catalog")}>
          <p>{data.carriedForward.note}</p>
        </NoticeCard>
      ) : null}
      <PlanSettings data={data} />
      <PlanBody data={data} />
    </div>
  )
}

/**
 * No plan yet. When a school could be chosen, this is unchanged: the server's
 * note and the way back to Education paths, where the program is picked. When NO
 * school has published a catalog (or catalogs can't be read here) there is
 * nothing to pick, and that link only led to a card saying the same thing — so
 * the page says so plainly and offers what does work: Cost and payback for a
 * public school, and the training and school lists on Education paths.
 * CSA: docs/analysis/2026-12-09-careers-jobs-degree-plan-dead-end-csa.md (monorepo).
 */
function NoPlanYet({ data }: { data: DegreePlanPending }) {
  const { t } = useTranslation("careerDiscoveryPages")
  const { journey } = useDiscoveryContext()
  const schools = useProgramSchools(true)
  // A plan that moved to a newer catalog is a different state: keep it as it was.
  const dead = !data.carriedForward && (!data.available || (schools.isSuccess && noPublishedSchool(schools.data)))
  if (!data.carriedForward && data.available && schools.isLoading) {
    return <DiscoveryLoading label={t("dpBuilding", "Building your degree plan")} />
  }
  if (!dead) {
    return (
      <NoticeCard title={t("dpNoPlanTitle", "No plan yet")}>
        {data.carriedForward ? <p>{data.carriedForward.note}</p> : null}
        <p>{data.note}</p>
        <Link className="underline" to={ROUTES.CAREER_DISCOVERY.EDUCATION}>
          {t("dpGoToEducation", "Go to Education paths")}
        </Link>
      </NoticeCard>
    )
  }
  const costOn = journey.stages.some((s) => s.id === "cost" && s.available)
  const learning = learningOf(journey.stages) !== null
  return (
    <NoticeCard title={t("dpNoCatalogTitle", "No school has published a catalog yet")}>
      <p>
        {t(
          "dpNoCatalogBody",
          "A course-by-course plan is built from a school's published catalog, and none is available here yet. These can help in the meantime:"
        )}
      </p>
      <ul className="list-disc space-y-1 pl-5">
        {costOn ? (
          <li>
            <Link className="underline" to={ROUTES.CAREER_DISCOVERY.COST}>
              {t("costTitle", "Cost and payback")}
            </Link>
          </li>
        ) : null}
        <li>
          <Link className="underline" to={ROUTES.CAREER_DISCOVERY.EDUCATION}>
            {learning
              ? t("learnTrainingButton", "Training, licences and apprenticeships")
              : t("dpNoCatalogSchools", "Find schools by state")}
          </Link>
        </li>
      </ul>
    </NoticeCard>
  )
}

/** The server's answer when it was read and no school has a published catalog. */
function noPublishedSchool(s: { available: boolean; schools: unknown[] } | undefined): boolean {
  return !!s && (!s.available || s.schools.length === 0)
}

// ─── settings: the self-report checklist, load, start term ──────────────

const SEASONS: PlanSeason[] = ["fall", "spring", "summer"]

const makeSettingsSchema = (t: TFunction) =>
  z
    .object({
      load: z.enum(["full_time", "part_time"]),
      creditsPerTerm: z.coerce.number(),
      season: z.enum(["fall", "spring", "summer"]),
      year: z.coerce.number().int(),
      summer: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const band = v.load === "part_time" ? { min: 6, max: 9 } : { min: 12, max: 15 }
      if (!(v.creditsPerTerm >= band.min && v.creditsPerTerm <= band.max)) {
        ctx.addIssue({
          code: "custom",
          path: ["creditsPerTerm"],
          message:
            v.load === "part_time"
              ? t("dpErrPartTime", {
                  defaultValue: "Part-time is {{min}} to {{max}} credits a term.",
                  min: band.min,
                  max: band.max,
                })
              : t("dpErrFullTime", {
                  defaultValue: "Full-time is {{min}} to {{max}} credits a term.",
                  min: band.min,
                  max: band.max,
                }),
        })
      }
      if (v.season === "summer" && !v.summer) {
        ctx.addIssue({
          code: "custom",
          path: ["season"],
          message: t("dpErrSummer", "Turn on summer terms to start in a summer."),
        })
      }
    })
type SettingsSchema = ReturnType<typeof makeSettingsSchema>
type SettingsIn = z.input<SettingsSchema>
type SettingsOut = z.output<SettingsSchema>

function seasonLabel(t: TFunction, s: string): string {
  if (s === "fall") return t("dpSeasonFall", "Fall")
  if (s === "spring") return t("dpSeasonSpring", "Spring")
  if (s === "summer") return t("dpSeasonSummer", "Summer")
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function PlanSettings({ data }: { data: DegreePlanReady }) {
  const { t } = useTranslation("careerDiscoveryPages")
  const settingsSchema = useMemo(() => makeSettingsSchema(t), [t])
  const save = useSaveDegreePlanInputs()
  const primary = data.inputs.programIds[0]
  const [completed, setCompleted] = useState<string[]>(data.checklist.filter((c) => c.completed).map((c) => c.id))
  const [extras, setExtras] = useState<string[]>(data.inputs.programIds.slice(1))
  const form = useForm<SettingsIn, unknown, SettingsOut>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      load: data.inputs.load,
      creditsPerTerm: data.inputs.creditsPerTerm,
      season: data.inputs.startTerm.season,
      year: data.inputs.startTerm.year,
      summer: data.inputs.summer,
    },
  })
  const errors = form.formState.errors
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  const onSubmit = form.handleSubmit((v) =>
    save.mutate({
      completedCourseIds: completed,
      load: v.load as PlanLoad,
      creditsPerTerm: v.creditsPerTerm,
      startTerm: { season: v.season as PlanSeason, year: v.year },
      summer: v.summer,
      extraProgramIds: extras,
    })
  )
  const others = data.options.programs.filter((p) => p.id !== primary)
  const tooMany = extras.length > data.options.maxExtraPrograms

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{t("dpSettingsTitle", "What you've done and how you'll study")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("dpCompletedLegend", "Courses you've already completed")}</legend>
            <p className="text-xs text-muted-foreground">
              {t("dpCompletedHelp", "Tick what you've passed. Only the course is saved — no grades.")}
            </p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {data.checklist.map((c) => (
                <li key={c.id}>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={completed.includes(c.id)}
                      onChange={() => setCompleted((l) => toggle(l, c.id))}
                    />
                    <span>
                      <span className="font-medium">{c.code}</span> {c.title}
                      {c.credits !== null ? ` · ${t("dpCreditsShort", { defaultValue: "{{credits}} cr", credits: c.credits })}` : ""}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {data.inputs.droppedCompleted > 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("dpDropped", {
                  defaultValue: "{{dropped}} course(s) you ticked before aren't in your school's newest catalog.",
                  dropped: data.inputs.droppedCompleted,
                })}
              </p>
            ) : null}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="dp-load">{t("dpLoadLabel", "Load")}</Label>
              <select
                id="dp-load"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register("load", {
                  onChange: (e) =>
                    form.setValue(
                      "creditsPerTerm",
                      data.options.loads[e.target.value as PlanLoad]?.default ?? 15
                    ),
                })}
              >
                <option value="full_time">
                  {t("dpFullTimeOption", {
                    defaultValue: "Full-time ({{min}}–{{max}} credits)",
                    min: data.options.loads.full_time.min,
                    max: data.options.loads.full_time.max,
                  })}
                </option>
                <option value="part_time">
                  {t("dpPartTimeOption", {
                    defaultValue: "Part-time ({{min}}–{{max}} credits)",
                    min: data.options.loads.part_time.min,
                    max: data.options.loads.part_time.max,
                  })}
                </option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dp-credits">{t("dpCreditsLabel", "Credits a term")}</Label>
              <input
                id="dp-credits"
                type="number"
                step="1"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register("creditsPerTerm")}
              />
              {errors.creditsPerTerm ? (
                <p className="text-sm text-destructive">{errors.creditsPerTerm.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dp-season">{t("dpStartTerm", "Start term")}</Label>
              <div className="flex gap-2">
                <select
                  id="dp-season"
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register("season")}
                >
                  {SEASONS.map((s) => (
                    <option key={s} value={s}>
                      {seasonLabel(t, s)}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={t("dpStartYear", "Start year")}
                  type="number"
                  className="h-9 w-24 rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register("year")}
                />
              </div>
              {errors.season ? <p className="text-sm text-destructive">{errors.season.message}</p> : null}
            </div>
            <label className="flex items-center gap-2 self-end text-sm">
              <input type="checkbox" {...form.register("summer")} />
              {t("dpSummerToo", "Take courses in summer terms too")}
            </label>
          </div>

          {others.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                {t("dpAlsoPlan", { defaultValue: "Also plan (up to {{max}})", max: data.options.maxExtraPrograms })}
              </legend>
              <p className="text-xs text-muted-foreground">
                {t("dpAlsoPlanHelp", "A second program or a minor. Courses they share are planned once.")}
              </p>
              <ul className="space-y-1">
                {others.map((p) => (
                  <li key={p.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={extras.includes(p.id)}
                        onChange={() => setExtras((l) => toggle(l, p.id))}
                      />
                      {p.title} ({[p.credential, p.code].filter(Boolean).join(", ")})
                    </label>
                  </li>
                ))}
              </ul>
              {tooMany ? (
                <p className="text-sm text-destructive">
                  {t("dpTooMany", {
                    defaultValue: "Choose at most {{max}} programs beside your main one.",
                    max: data.options.maxExtraPrograms,
                  })}
                </p>
              ) : null}
            </fieldset>
          ) : null}

          {save.isError ? <DiscoveryError message={discoveryErrorMessage(save.error)} /> : null}
          <Button type="submit" disabled={save.isPending || tooMany}>
            {t("dpUpdate", "Update my plan")}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

// ─── the plan itself ────────────────────────────────────────────────────

const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n)

function PlanBody({ data }: { data: DegreePlanReady }) {
  const { t } = useTranslation("careerDiscoveryPages")
  const plan = data.plan
  const [pdfError, setPdfError] = useState<string | null>(null)
  const download = () => {
    setPdfError(null)
    exportDegreePlanPdf(data).catch(() => setPdfError(t("dpPdfFailed", "The PDF couldn't be made. Try again.")))
  }
  return (
    <>
      <section aria-labelledby="dp-summary" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="dp-summary" className="text-lg font-semibold">
            {t("dpYourPlan", "Your plan")}
          </h2>
          <Button size="sm" variant="outline" onClick={download}>
            {t("dpDownloadPdf", "Download PDF")}
          </Button>
        </div>
        {pdfError ? <DiscoveryError message={pdfError} /> : null}
        <p className="text-sm text-muted-foreground">
          {t("dpCatalogYear", { defaultValue: "{{year}} catalog", year: data.catalog.catalogYear })} ·{" "}
          {(plan.programs ?? []).map((p) => `${p.title ?? p.code} (${p.credential ?? ""})`).join(" + ")}
        </p>
        {plan.refused ? (
          <Card role="alert" className="border-destructive/40">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t("dpRefusedTitle", "This plan can't be built yet")}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <p>{plan.refused.statement}</p>
            </CardContent>
          </Card>
        ) : plan.alreadyComplete ? (
          <NoticeCard title={t("dpNothingLeftTitle", "Nothing left to take")}>
            <p>
              {t("dpNothingLeftBody", {
                defaultValue: "Every course these programs name is done ({{credits}} credits).",
                credits: plan.creditsDone,
              })}
            </p>
          </NoticeCard>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-3">
            <Stat label={t("dpCreditsDone", "Credits done")} value={String(plan.creditsDone ?? 0)} />
            <Stat label={t("dpCreditsToGo", "Credits to go")} value={String(plan.creditsLeft ?? 0)} />
            <Stat label={t("dpExpectedFinish", "Expected to finish")} value={plan.expectedCompletion?.label ?? "—"} />
          </dl>
        )}
      </section>

      {plan.refused ? null : (
        <section aria-label={t("dpTerms", "Terms")} className="space-y-3">
          {(plan.terms ?? []).map((term) => (
            <TermCard key={term.label} term={term} />
          ))}
          {(plan.notes ?? []).length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              {(plan.notes ?? []).map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          ) : null}
        </section>
      )}

      <Careers data={data} />
      <CostToFinishCard data={data} />
      <GapsCard data={data} />
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
    </div>
  )
}

function TermCard({ term }: { term: PlanTerm }) {
  const { t } = useTranslation("careerDiscoveryPages")
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          {term.label}
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {t("dpTermCredits", { defaultValue: "{{credits}} credits", credits: term.credits })}
            {term.overLoad ? ` · ${t("dpOverLoad", "over your load")}` : ""}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {term.courses.length === 0 ? <p className="text-muted-foreground">{term.note}</p> : null}
        <ul className="space-y-2">
          {term.courses.map((c) => (
            <li key={c.code}>
              <p>
                <span className="font-medium">{c.code}</span> {c.title} · {t("dpTermCredits", { defaultValue: "{{credits}} credits", credits: c.credits })}
              </p>
              <p className="text-xs text-muted-foreground">{c.whyNow}</p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function Careers({ data }: { data: DegreePlanReady }) {
  const { t } = useTranslation("careerDiscoveryPages")
  if (data.careers.length === 0) {
    return (
      <NoticeCard title={t("dpLeadsTitle", "Where it leads")}>
        <p>{t("dpNoCareers", "This program hasn't been linked to careers yet.")}</p>
      </NoticeCard>
    )
  }
  return (
    <section aria-labelledby="dp-careers" className="space-y-2">
      <h2 id="dp-careers" className="text-lg font-semibold">
        {t("dpLeadsTitle", "Where it leads")}
      </h2>
      {data.fit.available ? null : <p className="text-xs text-muted-foreground">{data.fit.reason}</p>}
      <ul className="space-y-1 text-sm">
        {data.careers.map((c, i) => (
          <li key={`${c.program}-${c.role?.id ?? c.roleFamily}-${i}`}>
            <span className="font-medium">{c.role?.title ?? c.roleFamily}</span>
            {c.socCode ? <span className="text-muted-foreground"> · {c.socCode}</span> : null}
            {c.overallFit !== null ? <span>
                {" "}
                · {t("dpOverallFit", { defaultValue: "Overall fit {{percent}}%", percent: Math.round(c.overallFit) })}
              </span> : null}
            {c.prismFit !== null ? <span>
                {" "}
                · {withPrism(t("dpPrismFit", { defaultValue: "PRISM fit {{percent}}%", percent: Math.round(c.prismFit) }))}
              </span> : null}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{data.socCodeNote}</p>
    </section>
  )
}

function CostToFinishCard({ data }: { data: DegreePlanReady }) {
  const { t } = useTranslation("careerDiscoveryPages")
  const c = data.costToFinish
  return (
    <NoticeCard title={t("dpCostTitle", "Cost to finish")}>
      {c.available ? (
        <>
          <p className="text-foreground">
            {c.terms === 0
              ? c.note
              : c.terms === 1
                ? t("dpCostOneTerm", {
                    defaultValue: "{{low}} to {{high}} after grants, over {{terms}} term.",
                    low: money(c.low),
                    high: money(c.high),
                    terms: c.terms,
                  })
                : t("dpCostManyTerms", {
                    defaultValue: "{{low}} to {{high}} after grants, over {{terms}} terms.",
                    low: money(c.low),
                    high: money(c.high),
                    terms: c.terms,
                  })}
          </p>
          {c.basis ? <p className="text-xs">{c.basis}</p> : null}
          {c.note && c.terms > 0 ? <p className="text-xs">{c.note}</p> : null}
        </>
      ) : (
        <>
          <p>{c.note ?? t("dpNoCost", "There's no cost to finish for this plan yet.")}</p>
          {c.missingStatements.map((s) => (
            <p key={s} className="text-xs">
              {s}
            </p>
          ))}
        </>
      )}
    </NoticeCard>
  )
}

function GapsCard({ data }: { data: DegreePlanReady }) {
  const { t } = useTranslation("careerDiscoveryPages")
  const g = data.gaps
  return (
    <NoticeCard title={t("dpGapsTitle", "Still to work on")}>
      {!g.available ? (
        <p>{g.note}</p>
      ) : g.items.length === 0 ? (
        <p>{g.note ?? t("dpNoGaps", "No behaviour or skill growth areas are on file.")}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-foreground">
          {g.items.map((item, i) => (
            <li key={`${item.title}-${i}`}>{item.title ?? item.competency}</li>
          ))}
        </ul>
      )}
    </NoticeCard>
  )
}
