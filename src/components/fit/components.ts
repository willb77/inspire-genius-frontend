import type { Tone } from "./fit"
import type {
  ComponentKey,
  ExperienceMatchComponent,
  GoalAlignmentComponent,
  GoalVerdict,
  JobComponents,
  JobComponentsV1,
  JobOverall,
  OverallPerson,
  OverallSignal,
  OverallSignalKey,
} from "@/types/job-fit/components"

/** The v1 shape of one role's components (the composite), else undefined. */
export function asV1(job: JobComponents | undefined): JobComponentsV1 | undefined {
  return job && job.status === "ok" && "composite" in job ? job : undefined
}

/** FIT-3: one role's Overall fit, else undefined (switch off, or not found). */
export function asOverall(job: JobComponents | undefined): JobOverall | undefined {
  return job && job.status === "ok" && "overall" in job ? job : undefined
}

/** FIT-3 — the five signals, in the order they are weighed. */
export const OVERALL_SIGNALS: OverallSignalKey[] = ["prism", "function", "seniority", "skills", "goal"]

export const OVERALL_LABEL: Record<OverallSignalKey, string> = {
  prism: "PRISM fit",
  function: "Your field",
  seniority: "Your level",
  skills: "Your experience",
  goal: "Your goals",
}

/** The level table's names (agent-engine components.LEVEL_NAMES). */
export const LEVEL_NAME: Record<number, string> = {
  1: "entry",
  2: "associate / specialist",
  3: "senior / lead",
  4: "manager / head",
  5: "director",
  6: "VP / chief",
}

/** Why a signal is absent — said out loud, never a zero. */
export function overallAbsentReason(key: OverallSignalKey, s: OverallSignal | undefined): string {
  const status = s?.status ?? "missing"
  switch (status) {
    case "no_prism":
      return "Complete PRISM to see your PRISM fit."
    case "not_set_up":
      return "Not set up on this service yet."
    case "role_unmapped":
      return "This role isn't linked to a career field yet."
    case "role_unlevelled":
      return "This role's title doesn't name a level."
    case "no_activities":
      return "This role doesn't list its critical activities yet."
    case "no_resume":
      return "Add your résumé to see how your experience covers this role's activities."
    case "no_goals":
      return "You haven't published any goals yet."
    case "no_mapped_goal":
      return "None of your goals names a career field we can match yet."
    case "no_input":
    case "unclassified":
      return key === "seniority"
        ? "We couldn't read a level from your résumé or profile."
        : "We couldn't read your field from your résumé or profile."
    default:
      return "Not known yet."
  }
}

/** Signal statuses whose cause is the ROLE's record (server: job_fit/components.py). */
const ROLE_SIDE_STATUSES = new Set(["role_unmapped", "role_unlevelled", "no_activities"])
/** Signal statuses whose cause is what we know about the PERSON. */
const PERSON_SIDE_STATUSES = new Set(["no_resume", "no_goals", "no_mapped_goal", "no_input", "unclassified"])

/**
 * Why Overall fit could not be combined: "role" only when at least one signal
 * is missing for a role-side reason and none for a person-side reason; else
 * "person" (the long-standing wording, also for missing or unknown signals).
 * PRISM is ignored. Note `no_activities` is evaluated before `no_resume` on the
 * server, so it can mask a missing résumé: role-side wording must not claim the
 * résumé was read.
 */
export function overallBlocker(signals: Partial<Record<OverallSignalKey, OverallSignal>> | undefined): "role" | "person" {
  let role = false
  for (const key of OVERALL_SIGNALS) {
    if (key === "prism") continue
    const status = signals?.[key]?.status
    if (!status) continue
    if (PERSON_SIDE_STATUSES.has(status)) return "person"
    if (ROLE_SIDE_STATUSES.has(status)) role = true
  }
  return role ? "role" : "person"
}

/** Plain labels for the three components, in the order they are weighed. */
export const COMPONENT_LABEL: Record<ComponentKey, string> = {
  behavioural: "Behavioural fit",
  goalAlignment: "Fits your goals",
  experienceMatch: "Your experience",
}

export const VERDICT_LABEL: Record<GoalVerdict, string> = {
  supported: "Supports your goals",
  mixed: "Mixed for your goals",
  "at-tension": "Pulls against your goals",
}

export const VERDICT_TONE: Record<GoalVerdict, Tone> = {
  supported: "green",
  mixed: "amber",
  "at-tension": "red",
}

/** Why a goal-alignment component is absent — said out loud, never a zero. */
export function goalAbsentReason(c: GoalAlignmentComponent): string | null {
  switch (c.status) {
    case "scored":
      return null
    case "unmapped":
      return "This role isn't linked to a career family yet, so it can't be read against your goals."
    case "no_linked_goal":
      return `None of your published goals point toward ${c.family ?? "this kind of role"}.`
    case "unscored":
      return "Complete PRISM to see how this role sits with your goals."
  }
}

export function experienceAbsentReason(c: ExperienceMatchComponent): string | null {
  switch (c.status) {
    case "scored":
      return null
    case "no_resume":
      return "Add your résumé to see how your experience covers this role's activities."
    case "no_activities":
      return "This role doesn't list its critical activities yet."
  }
}

/** Order for "Sort by my goals": supported → mixed → not linked → at-tension. */
export function goalSortRank(c: GoalAlignmentComponent | undefined): number {
  if (!c || c.status !== "scored") return 2
  return { supported: 0, mixed: 1, "at-tension": 3 }[c.verdict]
}

/** FIT-3 — how the list is ordered while Overall fit is on (owner, Q1: option A). */
export type ListOrder = "overall" | "prism"

/** A per-viewer convenience, never a gate: storage can be absent or throw. */
const ORDER_KEY = "jobfit.listOrder"

export function readOrder(): ListOrder {
  try {
    return window.localStorage.getItem(ORDER_KEY) === "prism" ? "prism" : "overall"
  } catch {
    return "overall"
  }
}

export function writeOrder(order: ListOrder) {
  try {
    window.localStorage.setItem(ORDER_KEY, order)
  } catch {
    // a private window or blocked storage: the choice simply isn't remembered
  }
}

/**
 * FIT-3 — order by Overall fit (default) or by PRISM fit (the order the server
 * served). Rows with no Overall fit go after the scored ones, in PRISM order.
 * Applied here, in the person's own browser: the server's order and the
 * snapshot a manager's view reads are never touched.
 */
export function orderRows<T extends { jobId: string }>(
  rows: T[],
  jobs: Record<string, JobComponents> | undefined,
  order: ListOrder,
): T[] {
  if (order === "prism" || !jobs) return rows
  return rows
    .map((m, i) => ({ m, i, s: asOverall(jobs[m.jobId])?.overall.score ?? null }))
    .sort((a, b) => {
      if (a.s == null && b.s == null) return a.i - b.i
      if (a.s == null) return 1
      if (b.s == null) return -1
      return b.s - a.s || a.i - b.i
    })
    .map(({ m }) => m)
}

/**
 * "Sort by my goals" — the same stable sort MatchesPage always applied, moved
 * here unchanged so the page and the "can this change anything?" check below
 * share one implementation. Ties keep the order the list arrived in.
 */
export function sortByGoals<T extends { jobId: string }>(
  list: T[],
  jobs: Record<string, JobComponents>,
): T[] {
  return list
    .map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const ca = jobs[a.m.jobId]
      const cb = jobs[b.m.jobId]
      const ra = goalSortRank(ca?.status === "ok" ? ca.goalAlignment : undefined)
      const rb = goalSortRank(cb?.status === "ok" ? cb.goalAlignment : undefined)
      return ra - rb || a.i - b.i
    })
    .map(({ m }) => m)
}

const sameOrder = (a: { jobId: string }[], b: { jobId: string }[]) =>
  a.length === b.length && a.every((m, i) => m.jobId === b[i].jobId)

/**
 * CF-5 (3.3): can "Sort by my goals" change the order of THIS list? Only when
 * sorting it by goal differs from the list as it stands. The caller keeps the
 * checkbox usable while it is already ticked, so it can always be unticked.
 */
export function goalSortCanChange<T extends { jobId: string }>(
  list: T[],
  jobs: Record<string, JobComponents> | undefined,
): boolean {
  if (!jobs) return false
  return !sameOrder(list, sortByGoals(list, jobs))
}

/**
 * CF-5 (3.3): can "Order by" change THIS list? Only when Overall order and
 * PRISM order differ for these rows. `reason` says why not, for the line shown
 * beside the disabled control.
 */
export function orderCanChange<T extends { jobId: string }>(
  rows: T[],
  jobs: Record<string, JobComponents> | undefined,
): { canChange: boolean; reason: "no_overall" | "same_order" | null } {
  if (!jobs || !rows.some((m) => asOverall(jobs[m.jobId])?.overall.score != null)) {
    return { canChange: false, reason: "no_overall" }
  }
  const differs = !sameOrder(orderRows(rows, jobs, "overall"), orderRows(rows, jobs, "prism"))
  return { canChange: differs, reason: differs ? null : "same_order" }
}

/**
 * CF-5 (3.2a): what we can honestly say about reading the person's profile for
 * the roles on the page. "request_failed" = the components call failed;
 * "missing" = it answered but has no usable entry for some roles (count).
 * Anything else is null — a genuine person-side gap is `overallBlocker`'s job.
 */
export type ProfileReadState =
  | { kind: "request_failed" }
  | { kind: "missing"; count: number }
  | null

export function profileReadState(
  rows: { jobId: string }[],
  jobs: Record<string, JobComponents> | undefined,
  requestFailed: boolean,
): ProfileReadState {
  if (requestFailed) return { kind: "request_failed" }
  if (!jobs) return null
  const count = rows.filter((m) => !jobs[m.jobId] || jobs[m.jobId].status === "not_found").length
  return count > 0 ? { kind: "missing", count } : null
}

/**
 * CF-5 (3.2b): the provenance of a scored Overall fit, from the `person` block
 * the server already returns — never invented. Prefers the field evidence,
 * falls back to the level evidence; null when neither was classified.
 */
export function overallProvenance(
  person: OverallPerson | undefined,
): { from: "title" | "classifier" | "other"; evidence: string } | null {
  for (const c of [person?.function, person?.seniority]) {
    if (c?.status === "classified" && c.evidence) {
      return { from: c.source === "title" ? "title" : c.source === "classifier" ? "classifier" : "other", evidence: c.evidence }
    }
  }
  return null
}

/**
 * CF-5 (3.2): how many roles on the page could not be combined into an Overall
 * fit, split by whose side blocks it (the same `overallBlocker` call the card
 * used to make per row). Roles with a score, no entry, or an Overall that is
 * "not set up" on this service are not counted.
 */
export function overallBlockerCounts(
  rows: { jobId: string }[],
  jobs: Record<string, JobComponents> | undefined,
): { person: number; role: number } {
  const out = { person: 0, role: 0 }
  if (!jobs) return out
  for (const m of rows) {
    const o = asOverall(jobs[m.jobId])?.overall
    if (!o || o.score != null || o.status === "not_set_up") continue
    out[overallBlocker(o.signals)] += 1
  }
  return out
}

/** CF-5 (3.4): "What is this?" open/closed, per person; storage may be absent or throw. */
const PURPOSE_KEY = "jobfit.purposeOpen"
const purposeKey = (personId?: string | null) => (personId ? `${PURPOSE_KEY}.${personId}` : PURPOSE_KEY)

export function readPurposeOpen(personId?: string | null): boolean {
  try {
    return window.localStorage.getItem(purposeKey(personId)) === "1"
  } catch {
    return false
  }
}

export function writePurposeOpen(open: boolean, personId?: string | null) {
  try {
    window.localStorage.setItem(purposeKey(personId), open ? "1" : "0")
  } catch {
    // blocked storage: the choice simply isn't remembered
  }
}
