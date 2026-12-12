import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import {
  discoveryErrorMessage,
  useDiscoveryEducation,
  useDiscoverySchools,
} from "@/hooks/career-discovery/useCareerDiscovery"
import { US_STATES, type EducationPath, type SchoolsQuery } from "@/types/career-discovery"
import ComingNextPage from "./ComingNextPage"
import { DiscoveryError, DiscoveryLoading, NoticeCard, StageHeader } from "./DiscoveryParts"
import { ProgramsAtSchool } from "./ProgramsAtSchool"
import { useDiscoveryContext } from "./discoveryContext"
import { isHouseStyleOn } from "@/lib/house/areaSwitch"
import { learningBlockOf, learningOf, LEARNING_TITLE, type LearningMark } from "@/lib/career-discovery/learningSection"
import { dedupeSchools } from "@/lib/career-discovery/dedupeListing"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { ChevronDown } from "lucide-react"
import { LearningButtons, LocalOptions } from "./LearningParts"

/**
 * Education paths (DISC-2). The server decides whether this stage exists on
 * this tier: when its `education` stage is not `available`, this renders the
 * exact "Coming next" page the route rendered before DISC-2.
 */
export default function EducationPage() {
  const { journey } = useDiscoveryContext()
  const on = journey.stages.some((s) => s.id === "education" && s.available)
  if (!on) return <ComingNextPage stage="education" />
  // DISC-3: each school links to its cost and payback only when that stage is on.
  const costOn = journey.stages.some((s) => s.id === "cost" && s.available)
  // JF-10: the server's Learning and Education mark; null keeps today's page.
  const learning = learningOf(journey.stages)
  return <EducationPaths enabled={journey.mayProceed} costOn={costOn} learning={learning} />
}

function EducationPaths({
  enabled,
  costOn,
  learning,
}: {
  enabled: boolean
  costOn: boolean
  learning: LearningMark | null
}) {
  const { t } = useTranslation("careerDiscoveryPages")
  const { data, isLoading, isError, error } = useDiscoveryEducation(enabled)
  const [state, setState] = useState("")
  const [query, setQuery] = useState<SchoolsQuery | null>(null)
  // QW9: the first career area is open, the rest are closed until asked for.
  const [openIds, setOpenIds] = useState<Set<string> | null>(null)

  if (isLoading) return <DiscoveryLoading label={t("eduLoading", "Working out education paths")} />
  if (isError || !data) return <DiscoveryError message={discoveryErrorMessage(error)} />

  // JF-10: present only when `job_fit_v2` applies to this person (server-decided).
  const block = learningBlockOf(data)
  const header = block ? (
    <>
      <StageHeader
        title={LEARNING_TITLE}
        lead={t(
          "eduLearningLead",
          "For each career area that suits you: what people usually study to get there, and the colleges, training providers, licences and apprenticeships that lead there. These are routes, not rankings."
        )}
      />
      {learning ? <LearningButtons learning={learning} current="education" /> : null}
    </>
  ) : (
    <StageHeader
      title={t("eduTitle", "Education paths")}
      lead={t(
        "eduLead",
        "For each career area that suits you: what people usually study to get there, and schools that offer it. These are routes, not rankings."
      )}
    />
  )
  // DISC-4: a school's own programs, only when the server offers them.
  const programs = data.programsAvailable ? <ProgramsAtSchool /> : null
  if (data.paths.length === 0) {
    return (
      <div className="space-y-6">
        {header}
        {programs}
        <NoticeCard title={t("eduEmptyTitle", "Nothing to show yet")}>
          <p>{data.note}</p>
          <Link className="underline" to={ROUTES.CAREER_DISCOVERY.CAREERS}>
            {t("eduGoToCareers", "Go to Career areas")}
          </Link>
        </NoticeCard>
      </div>
    )
  }

  // House style: a greyed-out button always says why, beside it.
  const house = isHouseStyleOn("career-education")
  const openSet = openIds ?? new Set(data.paths.slice(0, 1).map((p) => p.id))
  const toggle = (id: string, next: boolean) => {
    const cur = new Set(openSet)
    if (next) cur.add(id)
    else cur.delete(id)
    setOpenIds(cur)
  }
  const choose = (path: EducationPath, level: number) =>
    setQuery({ cip: path.field.code, level, state })

  return (
    <div className="space-y-6">
      {header}
      {programs}
      {block && !state ? (
        <p className="max-w-3xl text-sm" role="status">
          {block.homeStateNote}
        </p>
      ) : null}
      <label className="flex max-w-sm flex-col gap-1 text-sm">
        <span className="font-medium">{block ? t("eduStateLabelBlock", "Your state (or any other state)") : t("eduStateLabel", "Where would you study?")}</span>
        <select
          className="rounded-md border bg-background px-3 py-2"
          value={state}
          onChange={(e) => {
            setState(e.target.value)
            setQuery((q) => (q && e.target.value ? { ...q, state: e.target.value } : null))
          }}
        >
          <option value="">{block ? t("eduChooseStateBlock", "Choose your state") : t("eduChooseState", "Choose a state to see schools")}</option>
          {US_STATES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">{t("eduStateNote", "Used only to look up schools. It isn't saved.")}</span>
      </label>
      <ol className="space-y-4">
        {data.paths.map((p) => (
          <li key={p.id}>
            <Collapsible open={openSet.has(p.id)} onOpenChange={(o) => toggle(p.id, o)}>
            <Card>
              <CardHeader className="pb-2">
                <CollapsibleTrigger asChild>
                  <button type="button" className="flex w-full items-start justify-between gap-2 text-left">
                    <span>
                      <CardTitle className="text-base">{p.field.title}</CardTitle>
                      <span className="block text-xs text-muted-foreground">
                        {p.careerArea}
                        {p.fit !== null
                          ? ` · ${t("eduNaturalFit", { defaultValue: "{{percent}}% natural fit", percent: Math.round(p.fit) })}`
                          : ""}
                      </span>
                    </span>
                    <ChevronDown className={cn("mt-1 h-4 w-4 shrink-0 transition-transform", openSet.has(p.id) && "rotate-180")} aria-hidden="true" />
                  </button>
                </CollapsibleTrigger>
              </CardHeader>
              <CollapsibleContent>
              <CardContent className="space-y-3 text-sm">
                <p>{p.why}</p>
                {p.notes.map((n) => (
                  <p key={n} className="text-muted-foreground">
                    {n}
                  </p>
                ))}
                <div className="flex flex-wrap gap-2">
                  {p.credentials.map((c) => (
                    <Button
                      key={c.level}
                      size="sm"
                      variant="outline"
                      disabled={!state}
                      aria-describedby={house && !state ? `cd-schools-why-${p.id}` : undefined}
                      onClick={() => choose(p, c.level)}
                    >
                      {t("eduSchoolsButton", { defaultValue: "Schools: {{title}}", title: c.title })}
                    </Button>
                  ))}
                </div>
                {house && !state ? (
                  <p id={`cd-schools-why-${p.id}`} className="text-xs text-muted-foreground">
                    {t("eduChooseStateFirst", "Choose a state above first. Schools are listed by state.")}
                  </p>
                ) : null}
                {query && query.cip === p.field.code && p.credentials.some((c) => c.level === query.level) ? (
                  <SchoolList query={query} costOn={costOn} />
                ) : null}
                {block ? <LocalOptions path={p} state={state} block={block} /> : null}
              </CardContent>
              </CollapsibleContent>
            </Card>
            </Collapsible>
          </li>
        ))}
      </ol>
      <div className="max-w-3xl space-y-1 text-xs text-muted-foreground">
        <p>{data.crosswalkSource}</p>
        <p>{data.entrySource}</p>
        <p>{data.schoolsSource}</p>
      </div>
    </div>
  )
}

/** Scorecard URLs sometimes come without a scheme. */
function href(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

function SchoolList({ query, costOn }: { query: SchoolsQuery; costOn: boolean }) {
  const { t } = useTranslation("careerDiscoveryPages")
  const { data, isLoading, isError, error } = useDiscoverySchools(query)
  if (isLoading) return <DiscoveryLoading label={t("eduFindingSchools", "Finding schools")} />
  if (isError || !data) return <DiscoveryError message={discoveryErrorMessage(error)} />
  if (data.unavailable || data.schools.length === 0) {
    return (
      <NoticeCard title={
          data.unavailable ? t("eduSchoolsUnavailable", "School lists unavailable") : t("eduNoSchools", "No schools found")
        }>
        <p>{data.note}</p>
      </NoticeCard>
    )
  }
  // QW6: the same institution listed twice is shown once (display only).
  const list = dedupeSchools(data.schools, query.state)
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {data.total !== null && data.total > list.length
          ? t("eduSchoolsShowing", {
              defaultValue: "Showing {{shown}} of {{total}} schools, A to Z.",
              shown: list.length,
              total: data.total,
            })
          : list.length === 1
            ? t("eduSchoolsOne", { defaultValue: "{{shown}} school, A to Z.", shown: list.length })
            : t("eduSchoolsMany", { defaultValue: "{{shown}} schools, A to Z.", shown: list.length })}
      </p>
      <ul className="space-y-1">
        {list.map((s) => (
          <li key={`${s.id ?? s.name}`}>
            {s.url ? (
              <a className="underline" href={href(s.url)} target="_blank" rel="noopener noreferrer">
                {s.name}
              </a>
            ) : (
              <span>{s.name}</span>
            )}
            {s.city ? <span className="text-muted-foreground"> — {s.city}</span> : null}
            {costOn && s.id !== null ? (
              <>
                {" "}
                <Link
                  className="text-xs underline"
                  to={`${ROUTES.CAREER_DISCOVERY.COST}?cip=${query.cip}&level=${query.level}&school=${s.id}`}
                >
                  {t("eduCostAndPayback", "Cost and payback")}
                </Link>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
