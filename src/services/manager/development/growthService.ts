/**
 * Growth-service API wrappers — Team Development Studio data layer.
 *
 * Service layer (Service → Hook → Component). Raw axios calls only, no React.
 * Reached via `getApi()` (agentApi → API Gateway → growth-service) at base
 * path `/v1/growth`. All payloads are camelCase matching `@/types/development`.
 *
 * Responses are wrapped in the `BaseApiResponse<T>` envelope, same as
 * `manager.service.ts`; callers unwrap `res.data?.data`.
 */
import { getApi } from "@/lib/agentApi"
import type { BaseApiResponse } from "@/types/api"
import type {
  GoalReviewList,
  BulkMembersResult,
  CareerMatch,
  DevelopmentGap,
  FullPrismProfileResponse,
  GapSeverity,
  GoalCategoryCoverage,
  LearningItem,
  MemberCreateInput,
  MemberCreateResult,
  MemberDossier,
  MemberFitMatches,
  MemberFitOnDemand,
  MemberFitOnDemandRoles,
  OrgChartResponse,
  Milestone,
  RosterMember,
  SelfPrismResponse,
  SummitGoal,
} from "@/types/development"

const BASE = "/v1/growth"

/** GET /roster → RosterMember[] */
export function getTeamDevelopmentRoster() {
  return getApi().get<BaseApiResponse<RosterMember[]>>(`${BASE}/roster`)
}

/**
 * GET /members/{id}/dossier?refresh=bool.
 *
 * Async compute: the ~60s dossier is never computed synchronously (it would
 * exceed the API Gateway 30s cap). A warm cache returns 200 with the
 * MemberDossier; a cold/computing dossier returns **202** with
 * `{status:"computing", jobId}` and the caller polls until 200. Inspect
 * `res.status` to distinguish (see useMemberDossier).
 */
export function getMemberDossier(memberId: string, refresh = false) {
  return getApi().get<BaseApiResponse<MemberDossier>>(
    `${BASE}/members/${memberId}/dossier`,
    { params: refresh ? { refresh: true } : undefined },
  )
}

/** POST /members/{id}/dossier/recompute → 202 {status:"computing", jobId}. */
/**
 * Every PRISM scale on file for one member — up to 88, not the 8 behaviours.
 *
 * The full-profile counterpart to the dossier's `profile.prism`, which carries
 * the behaviour radar and nothing else. This is the only read that returns
 * ADAPTED scores; the dossier path is Underlying-only by construction, because
 * `long_term._load_prism_from_assessments` filters the query to
 * `score_type = 'Underlying'`.
 *
 * Gated server-side by `assert_member_coaching_access` — the gate that denies
 * unless it can prove the caller coaches this member, and fails CLOSED. That is
 * stricter than the permissive `assert_member_access` behind the dossier this
 * surface already reads, so adding this call narrows nothing and widens nothing.
 *
 * Callers must honour `isConflicted`. See `FullPrismProfileResponse`.
 */
export function getMemberFullPrism(memberId: string) {
  return getApi().get<BaseApiResponse<FullPrismProfileResponse>>(
    `${BASE}/members/${memberId}/profile`,
  )
}

/**
 * The caller's own organisation's reporting tree.
 *
 * Takes no arguments on purpose: the organisation is resolved server-side from
 * the caller's signed token, so there is no id a client could change to read a
 * different company. A caller whose org cannot be established gets an empty
 * chart, not an error and not everyone.
 */
export function getOrgChart() {
  return getApi().get<BaseApiResponse<OrgChartResponse>>(`${BASE}/org-chart`)
}

export function recomputeDossier(memberId: string) {
  return getApi().post<BaseApiResponse<{ status?: string; jobId?: string }>>(
    `${BASE}/members/${memberId}/dossier/recompute`,
  )
}

export type DevelopmentGoalsResponse = {
  goals: SummitGoal[]
  coverage: GoalCategoryCoverage[]
  goalsPending?: boolean
  prismNeeded?: boolean
  /** Goals offering, Phase 2/4 — the three share states the tab renders,
   *  none of them the empty list:
   *    shared      → goalsSharedUntil = the grant's expiry (null for self /
   *                  super-admin, who hold no grant)
   *    not shared  → goalsNotShared = true
   *    no account  → goalsNotShared = true AND goalsNoAccount = true */
  goalsNotShared?: boolean
  goalsSharedUntil?: string | null
  goalsNoAccount?: boolean
  /** 3.4 P5a — the role each goal is aimed at and its roadmap's shape. Present
   *  only on the shared path while the tier's switch is on; null otherwise.
   *  Carries nothing PRISM-derived (no fit score, no gap names). */
  goalTargets?: GoalTargetSummary[] | null
  /** 3.4 5b-strip — the member's finished practice per goal. Present only when
   *  the member shares BOTH goals and interviews with this viewer and the
   *  tier's switch is on; null otherwise. A count and the latest session's
   *  date, role, score and alignment band — no answers or questions. */
  goalPractice?: GoalPracticeSummary[] | null
}

export type GoalPracticeSummary = {
  goalId: string
  sessions: number
  latest?: {
    finishedAt?: string | null
    roleTitle?: string | null
    overallScore?: number | null
    band?: string | null
  } | null
}

export type GoalTargetSummary = {
  goalId: string
  roleTitle?: string | null
  jobId?: string | null
  setAt?: string | null
  roadmap?: {
    steps: number
    firstStep?: string | null
    successMetric?: string | null
    gapsPending: boolean
    builtAt?: string | null
  } | null
}

/** GET /members/{id}/goals → { goals, coverage, goalsPending?, prismNeeded? } */
export function getDevelopmentGoals(memberId: string) {
  return getApi().get<BaseApiResponse<DevelopmentGoalsResponse>>(
    `${BASE}/members/${memberId}/goals`,
  )
}

export type GoalSessionAction = "invite" | "resume"

/**
 * Where a goal-session request came from. `prism_setup` is the PRISM-needed
 * gate's "Set up with Aura": it posts `invite` but is not a Goals invite, so
 * the server records it and notifies nobody (TDS-GI-1).
 */
export type GoalSessionChannel = "prism_setup"

/**
 * What the server says a goal-session request did (growth `GoalSessionResult`).
 * `notified` is a boolean only when the call was a Goals invite, and is
 * absent on a server that predates TDS-GI-1; `alreadySent` means this caller
 * already notified the member in the last 24h; `noAccount` means the member
 * has no account to notify.
 */
export type GoalSessionResult = {
  sessionId?: string
  status?: string
  notified?: boolean | null
  alreadySent?: boolean
  noAccount?: boolean
}

/**
 * POST /members/{id}/goal-session — record a Summit discovery-session invite.
 *
 * The body field is `mode` (`GoalSessionBody` in growth-service). This sent
 * `{ action }` until 2026-10-29; Pydantic dropped the unknown key, so every
 * call was recorded as "invite" whatever was asked.
 */
export function postGoalSession(
  memberId: string,
  action: GoalSessionAction,
  channel?: GoalSessionChannel,
) {
  return getApi().post<BaseApiResponse<GoalSessionResult>>(
    `${BASE}/members/${memberId}/goal-session`,
    channel ? { mode: action, channel } : { mode: action },
  )
}

/** What POST /goals/{goalId}/ratify returns: the review row it wrote. */
export type RatifyResult = {
  goalId: string
  managerId?: string | null
  ratified: boolean
  comment: string
  reviewId?: string | null
  createdAt?: string | null
}

/**
 * POST /goals/{goalId}/ratify — a coach's review: ratified or not, with a
 * comment. Never overwrites the member's own ratification; writes a
 * goal_reviews row the member reads back (Goals offering, Phase 4, D7).
 */
export function ratifyGoal(goalId: string, comment?: string, ratified = true) {
  return getApi().post<BaseApiResponse<RatifyResult>>(`${BASE}/goals/${goalId}/ratify`, {
    ratified,
    comment: comment ?? "",
  })
}

/** GET /members/{id}/goal-reviews — every coach review of the member's shared
 *  goals; behind the goals grant like every other coach-side reader. */
export function getGoalReviews(memberId: string) {
  return getApi().get<BaseApiResponse<GoalReviewList>>(`${BASE}/members/${memberId}/goal-reviews`)
}

/** GET /me/goal-reviews — the member reads the reviews on their own goals. */
export function getMyGoalReviews() {
  return getApi().get<BaseApiResponse<GoalReviewList>>(`${BASE}/me/goal-reviews`)
}

// ── Team Studio saved analyses (per manager + member) ───────────────────────

/**
 * Which Studio output a row holds. Mirrors growth-service `schemas.AnalysisKind`
 * exactly — `Literal["analyse", "compare", "scenario", "questions"]`. The
 * server does not validate beyond that literal, so a value invented here would
 * be a 422 rather than a silent miss.
 *
 * `questions` is unused by this client today; it is in the union because the
 * server accepts it, and leaving it out would make a legitimate row read as an
 * unknown kind rather than as a kind nothing renders yet.
 */
export type AnalysisKind = "analyse" | "compare" | "scenario" | "questions"

/**
 * One saved Studio output. Mirrors growth-service `schemas.AnalysisOut`.
 *
 * `inputs` is opaque JSONB server-side — it is whatever the client that wrote
 * the row put there, so every reader must treat it as untyped and degrade
 * rather than assume its shape. See `@/lib/savedAnalysis`.
 */
export type SavedAnalysis = {
  id: string
  memberId: string
  kind: string
  title?: string | null
  content: string
  inputs?: Record<string, unknown> | null
  createdAt?: string | null
  updatedAt?: string | null
}

/** What GET /members/{id}/analyses returns (`schemas.AnalysisList`). */
export type SavedAnalysisList = { analyses: SavedAnalysis[] }

/** `schemas.AnalysisCreate`. `content` and `kind` are required server-side. */
export type CreateAnalysisInput = {
  kind: AnalysisKind
  content: string
  title?: string
  inputs?: Record<string, unknown>
}

/**
 * `schemas.AnalysisUpdate`. Every field optional, and the server uses
 * `exclude_unset`, so an omitted key is left alone while an explicit `null`
 * clears one — `undefined` and `null` are different requests.
 */
export type UpdateAnalysisInput = {
  title?: string | null
  content?: string
  inputs?: Record<string, unknown> | null
}

/**
 * GET /members/{id}/analyses — THIS manager's saved analyses for this member,
 * newest first (the server's order; nothing re-sorts it here).
 *
 * Scoped `(manager_sub, member_id)` server-side, from the caller's own signed
 * sub. **No manager identifier is sent**, deliberately: there is nothing in the
 * request a client could set, mistype or tamper with that would widen it, so
 * two managers coaching the same person issue byte-identical requests and get
 * disjoint answers.
 */
export function listMemberAnalyses(memberId: string) {
  return getApi().get<BaseApiResponse<SavedAnalysisList>>(
    `${BASE}/members/${memberId}/analyses`,
  )
}

/**
 * POST /members/{id}/analyses → 201 with the stored row.
 *
 * Stored rather than regenerated because model output is not reproducible:
 * re-running would hand the manager a different document under the same title.
 *
 * D-TDS3 — **analyses follow the member.** The row is keyed on the member whose
 * workspace it was saved in, which matters for a comparison or a scenario that
 * names several colleagues: it belongs to the workspace it was taken in, and
 * does not appear in the other subjects' workspaces. That is enforced by the
 * URL, so it is already true while the table is empty (0 rows on dev and 0 on
 * staging-b, 2026-09-30) and needs no migration later.
 */
export function createMemberAnalysis(memberId: string, input: CreateAnalysisInput) {
  return getApi().post<BaseApiResponse<SavedAnalysis>>(
    `${BASE}/members/${memberId}/analyses`,
    input,
  )
}

/**
 * PATCH /members/{id}/analyses/{analysisId} — only the fields sent are written.
 *
 * 404 covers both "no such analysis" and "not yours"; the lookup is scoped by
 * manager AND member rather than fetched-then-checked, so the two are
 * indistinguishable by design. Never render it as a permission message — that
 * would tell a caller somebody else's analysis exists.
 */
export function updateMemberAnalysis(
  memberId: string,
  analysisId: string,
  input: UpdateAnalysisInput,
) {
  return getApi().patch<BaseApiResponse<SavedAnalysis>>(
    `${BASE}/members/${memberId}/analyses/${analysisId}`,
    input,
  )
}

/** DELETE /members/{id}/analyses/{analysisId}. 404 if it is not this manager's. */
export function deleteMemberAnalysis(memberId: string, analysisId: string) {
  return getApi().delete<BaseApiResponse<{ deleted: boolean }>>(
    `${BASE}/members/${memberId}/analyses/${analysisId}`,
  )
}

export type CoachingNoteKind = "observation" | "plan" | "outcome"

export type CoachingNoteSource = "analysis" | "compare" | "scenario" | "ask" | "manual"

export type CreateCoachingNoteInput = {
  kind: CoachingNoteKind
  body: string
  /** A shared goal of this member. A note is about a goal OR a milestone OR
   *  neither — never both (the server rejects both with 400). */
  goalId?: string
  milestoneId?: string
  source?: CoachingNoteSource
  /** The analysis / scenario it was taken against. Not an FK server-side: the
   *  analysis may be deleted while the note outlives it. */
  sourceRef?: string
}

export type CoachingNote = {
  id: string
  memberId: string
  kind: CoachingNoteKind
  body: string
  source?: string | null
  sourceRef?: string | null
  goalId?: string | null
  milestoneId?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

/** GET /members/{id}/notes → { notes } (NoteList). */
export type CoachingNoteList = { notes: CoachingNote[] }

/**
 * Every field optional — the server writes ONLY what is sent, and an explicit
 * `null` clears one. So `undefined` and `null` are different requests here, and
 * a caller that wants to leave `goalId` alone must omit the key rather than
 * sending `null` for it.
 */
export type UpdateCoachingNoteInput = {
  kind?: CoachingNoteKind
  body?: string
  source?: CoachingNoteSource
  sourceRef?: string | null
  goalId?: string | null
  milestoneId?: string | null
}

/**
 * POST /members/{id}/notes — one coaching note (this manager's, this member).
 *
 * The notes are **per-manager**: one coach's candid read of a person, not a
 * shared record. Nothing on this surface may imply the member or another
 * manager can read them.
 */
export function createCoachingNote(memberId: string, input: CreateCoachingNoteInput) {
  return getApi().post<BaseApiResponse<CoachingNote>>(`${BASE}/members/${memberId}/notes`, input)
}

/** GET /members/{id}/notes — this manager's notes for this member, newest first.
 *  The order is the server's; nothing re-sorts it here. */
export function listCoachingNotes(memberId: string) {
  return getApi().get<BaseApiResponse<CoachingNoteList>>(`${BASE}/members/${memberId}/notes`)
}

/** PATCH /members/{id}/notes/{noteId} — only the fields sent are written. */
export function updateCoachingNote(
  memberId: string,
  noteId: string,
  input: UpdateCoachingNoteInput,
) {
  return getApi().patch<BaseApiResponse<CoachingNote>>(
    `${BASE}/members/${memberId}/notes/${noteId}`,
    input,
  )
}

/**
 * DELETE /members/{id}/notes/{noteId}.
 *
 * 404 covers both "no such note" and "not this manager's" — indistinguishable
 * by design. Never render it as a permission message: that would tell a caller
 * that somebody else's note exists.
 */
export function deleteCoachingNote(memberId: string, noteId: string) {
  return getApi().delete<BaseApiResponse<{ deleted: boolean }>>(
    `${BASE}/members/${memberId}/notes/${noteId}`,
  )
}

/** GET /members/{id}/gaps?target_blueprint_id= → DevelopmentGap[] */
export function getGapAnalysis(memberId: string, targetBlueprintId?: string) {
  return getApi().get<BaseApiResponse<DevelopmentGap[]>>(
    `${BASE}/members/${memberId}/gaps`,
    { params: targetBlueprintId ? { target_blueprint_id: targetBlueprintId } : undefined },
  )
}

/**
 * POST /members/{id}/gaps/{gapId}/close → the CLOSED gap.
 *
 * 404 when there is no such gap for this member — the lookup is scoped to the
 * member, so a gap id guessed from someone else's plan cannot be closed.
 *
 * `GET /members/{id}/gaps` does **not** filter closed rows out (`list_gaps`
 * selects on member + target only), so a closed gap keeps coming back in the
 * list and the surface has to render its status. Don't assume it disappears.
 */
export function closeGap(memberId: string, gapId: string) {
  return getApi().post<BaseApiResponse<DevelopmentGap>>(
    `${BASE}/members/${memberId}/gaps/${gapId}/close`,
  )
}

export type CreateLearningItemInput = {
  gapId?: string
  goalId?: string
  title: string
  provider?: string
  estHours?: number
  format?: LearningItem["format"]
}

/** POST /members/{id}/learning-items → LearningItem */
export function createLearningItem(memberId: string, input: CreateLearningItemInput) {
  return getApi().post<BaseApiResponse<LearningItem>>(
    `${BASE}/members/${memberId}/learning-items`,
    input,
  )
}

/**
 * Progress on a learning item. Every field optional — the server writes ONLY
 * what is sent, so omitting a key leaves it alone.
 *
 * `progress` and `quizScore` are percentages, 0..100.
 */
export type UpdateLearningItemInput = {
  status?: LearningItem["status"]
  progress?: number
  quizScore?: number
  lmsRef?: string
  estHours?: number
  format?: LearningItem["format"]
}

/** PATCH /members/{id}/learning-items/{itemId} → LearningItem (coach-side). */
export function updateLearningItem(
  memberId: string,
  itemId: string,
  input: UpdateLearningItemInput,
) {
  return getApi().patch<BaseApiResponse<LearningItem>>(
    `${BASE}/members/${memberId}/learning-items/${itemId}`,
    input,
  )
}

/** PATCH /me/learning-items/{itemId} → LearningItem (the learner's own row). */
export function updateMyLearningItem(itemId: string, input: UpdateLearningItemInput) {
  return getApi().patch<BaseApiResponse<LearningItem>>(
    `${BASE}/me/learning-items/${itemId}`,
    input,
  )
}

/** GET /members/{id}/milestones → Milestone[] */
export function getMilestones(memberId: string) {
  return getApi().get<BaseApiResponse<Milestone[]>>(
    `${BASE}/members/${memberId}/milestones`,
  )
}

export type CreateMilestoneInput = {
  /** Optional since G-1: a between-session task need not hang off a goal. */
  goalId?: string
  title: string
  horizon: Milestone["horizon"]
  dueDate?: string
  sequence?: number
  gapIds?: string[]
  learningItemIds?: string[]
}

/** POST /members/{id}/milestones → Milestone */
export function createMilestone(memberId: string, input: CreateMilestoneInput) {
  return getApi().post<BaseApiResponse<Milestone>>(
    `${BASE}/members/${memberId}/milestones`,
    input,
  )
}

export type UpdateMilestoneInput = {
  milestoneId: string
  status?: Milestone["status"]
  blockedReason?: string
  title?: string
  horizon?: Milestone["horizon"]
  dueDate?: string
}

/** PATCH /members/{id}/milestones/{milestoneId} → Milestone
 *
 *  TDS-P1 (a): this PATCHed `/members/{id}/milestones` with the id in the body.
 *  growth-service has no route there — only `/milestones/{milestone_id}` — so
 *  every status change from the roadmap was a 405. The id goes in the path and
 *  stays out of the body. */
export function updateMilestone(memberId: string, input: UpdateMilestoneInput) {
  const { milestoneId, ...fields } = input
  return getApi().patch<BaseApiResponse<Milestone>>(
    `${BASE}/members/${memberId}/milestones/${encodeURIComponent(milestoneId)}`,
    fields,
  )
}

/** GET /members/{id}/matches?kind=internal|external → CareerMatch[] */
export function getCareerMatches(memberId: string, kind: "internal" | "external") {
  return getApi().get<BaseApiResponse<CareerMatch[]>>(
    `${BASE}/members/${memberId}/matches`,
    { params: { kind } },
  )
}

/**
 * 3.3a: GET /members/{id}/fit-matches → MemberFitMatches. The fit engine's
 * measured matches from the member's own My fit, under their `prism` grant.
 * Always a `state`; only called when FIT_ENGINE_MATCHES_ENABLED.
 */
export function getMemberFitMatches(memberId: string) {
  return getApi().get<BaseApiResponse<MemberFitMatches>>(
    `${BASE}/members/${memberId}/fit-matches`,
  )
}

/**
 * TS-4b: GET /members/{id}/fit-on-demand/roles → the roles the caller may score
 * this member against. Always a `state`; `off` unless the server switch is on
 * for the member's organisation.
 */
export function getMemberFitOnDemandRoles(memberId: string) {
  return getApi().get<BaseApiResponse<MemberFitOnDemandRoles>>(
    `${BASE}/members/${memberId}/fit-on-demand/roles`,
  )
}

/**
 * TS-4b: POST /members/{id}/fit-on-demand → score the member against one role,
 * now. The body is the role only: the server takes the viewer from the token.
 */
export function scoreMemberFitOnDemand(memberId: string, jobId: string) {
  return getApi().post<BaseApiResponse<MemberFitOnDemand>>(
    `${BASE}/members/${memberId}/fit-on-demand`,
    { jobId },
  )
}

export type SharePlanInput = {
  message?: string
}

/** What the server says a share did (growth `ShareResult`). `notified` and
 *  `alreadySent` are absent on a server that predates OM-F3. */
export type SharePlanResult = {
  memberId?: string
  notified?: boolean
  alreadySent?: boolean
}

/** POST /members/{id}/share — notify the member that their plan was shared (in-app). */
export function sharePlan(memberId: string, input: SharePlanInput = {}) {
  return getApi().post<BaseApiResponse<SharePlanResult>>(
    `${BASE}/members/${memberId}/share`,
    input,
  )
}

// ── Meridian chat persistence (per manager + member) ─────────────────────────

export type DossierChatMessage = {
  role: "user" | "assistant"
  content: string
  createdAt?: string
}

/** GET /members/{id}/chat — persisted Meridian chat so the manager can resume.
 *  `hiddenTurns`: stored turns not returned because the member withdrew sharing
 *  after they were written. Absent when none were hidden (and on an older
 *  backend). */
export type DossierChatHistory = {
  messages: DossierChatMessage[]
  hiddenTurns?: number
}

export function getMemberChat(memberId: string) {
  return getApi().get<BaseApiResponse<DossierChatHistory>>(
    `${BASE}/members/${memberId}/chat`,
  )
}

/** POST /members/{id}/chat — persist one chat turn (question or reply). */
export function postMemberChat(memberId: string, message: DossierChatMessage) {
  return getApi().post<BaseApiResponse<DossierChatMessage>>(
    `${BASE}/members/${memberId}/chat`,
    { role: message.role, content: message.content },
  )
}

// ── Add team members (single + bulk) ─────────────────────────────────────────

/** POST /members — add a single member under the calling manager. */
export function addTeamMember(input: MemberCreateInput) {
  return getApi().post<BaseApiResponse<MemberCreateResult>>(`${BASE}/members`, input)
}

/** POST /members/bulk — bulk-add members (CSV upload) under the manager. */
export function bulkAddTeamMembers(members: MemberCreateInput[]) {
  return getApi().post<BaseApiResponse<BulkMembersResult>>(`${BASE}/members/bulk`, {
    members,
  })
}

/** DELETE /members/{id} — remove a manager-added member. */
export function deleteTeamMember(memberId: string) {
  return getApi().delete<BaseApiResponse<{ deleted: boolean }>>(`${BASE}/members/${memberId}`)
}

/** GET /me/prism — the caller's own 8 PRISM behaviours for the map popup. */
export function getMyPrism() {
  return getApi().get<BaseApiResponse<SelfPrismResponse>>(`${BASE}/me/prism`)
}

// ── Self-scoped reads and writes (/v1/growth/me/*) — TDS-4c ─────────────────
//
// The member id is never passed: growth-service resolves it from the verified
// JWT `sub` (`require_caller_sub`), so there is no id a client could change to
// read somebody else's plan. These are the SAME service functions the
// `/members/{id}/*` routes above call — only the resolution differs — which is
// why there is one data layer here rather than a parallel "my" service module.
//
// They are collected in this file deliberately: `getMyGoalReviews`,
// `updateMyLearningItem` and `getMyPrism` already lived here, and a second
// module would give growth-service two front doors in the frontend.

/**
 * Body for POST /me/gaps — a gap the person declares about themselves.
 *
 * `source` is NOT accepted by the server on this path: it always persists
 * `source='skill'`. That is what makes a self-declared gap survive a dossier
 * recompute, which deletes and rebuilds only the `behavioral` rows.
 */
export type CreateGapInput = {
  competency: string
  currentLevel?: number
  targetLevel?: number
  severity?: GapSeverity
  goalId?: string
  targetBlueprintId?: string
}

/** GET /me/gaps?target_blueprint_id= → the caller's own gaps.
 *
 *  Closed gaps are NOT filtered out server-side (`list_gaps` selects on member
 *  + target only), so the caller has to render a gap's status rather than
 *  assume a closed one disappears. */
export function getMyGaps(targetBlueprintId?: string) {
  return getApi().get<BaseApiResponse<DevelopmentGap[]>>(`${BASE}/me/gaps`, {
    params: targetBlueprintId ? { target_blueprint_id: targetBlueprintId } : undefined,
  })
}

/** POST /me/gaps → 201 with the created gap. */
export function createMyGap(input: CreateGapInput) {
  return getApi().post<BaseApiResponse<DevelopmentGap>>(`${BASE}/me/gaps`, input)
}

/** POST /me/gaps/{gapId}/close → the CLOSED gap. 404 when it is not the
 *  caller's own gap — the lookup is scoped to the resolved member. */
export function closeMyGap(gapId: string) {
  return getApi().post<BaseApiResponse<DevelopmentGap>>(`${BASE}/me/gaps/${gapId}/close`)
}

/** GET /me/learning-items → the caller's own learning plan. */
export function getMyLearningItems() {
  return getApi().get<BaseApiResponse<LearningItem[]>>(`${BASE}/me/learning-items`)
}

/** POST /me/learning-items → 201 with the created item. */
export function createMyLearningItem(input: CreateLearningItemInput) {
  return getApi().post<BaseApiResponse<LearningItem>>(`${BASE}/me/learning-items`, input)
}

/** GET /me/milestones → the caller's own roadmap milestones. */
export function getMyMilestones() {
  return getApi().get<BaseApiResponse<Milestone[]>>(`${BASE}/me/milestones`)
}

/** What a member may change on a milestone since G-1: its status, to one of these two. */
export type MyMilestoneStatus = "in_progress" | "done"

/** PATCH /me/milestones/{id} → the updated Milestone. Status only; the server
 *  answers 404 while `between_session_tasks` is off, and 422 for any other field. */
export function updateMyMilestoneStatus(milestoneId: string, status: MyMilestoneStatus) {
  return getApi().patch<BaseApiResponse<Milestone>>(
    `${BASE}/me/milestones/${encodeURIComponent(milestoneId)}`,
    { status },
  )
}

/**
 * GET /me/profile — every PRISM scale on file for the CALLER, up to 88.
 *
 * The self counterpart of {@link getMemberFullPrism}, with an identical
 * response shape. Callers MUST honour `isConflicted`: it is a refusal, not a
 * warning — two assessments under one account disagree, which on dev was two
 * different people's reports filed under one account. Show `conflictMessage`
 * and nothing else. `coverage < 88` is the ordinary case (75–87 measured, plus
 * a 26-scale legacy outlier) and `missing` names the gaps.
 */
export function getMyFullPrism() {
  return getApi().get<BaseApiResponse<FullPrismProfileResponse>>(`${BASE}/me/profile`)
}

// ── Member → manager link requests (MMLR-5) ──────────────────────────────────

/**
 * One of the caller's own requests to join a manager's team, as the member
 * sees it. A declined, cancelled or expired request reads `closed` with no
 * decision date, so the list never says whether an address belongs to a
 * manager. `grantOutcome` is null until approval tries to share, `failed` when
 * that share did not land.
 */
export type MemberLinkRequest = {
  id: string
  requestedEmail: string
  status: string
  categories: string[]
  createdAt: string | null
  expiresAt: string | null
  decidedAt: string | null
  grantOutcome: string | null
}

export type LinkRequestCreateInput = { managerEmail: string; categories: string[] }

/**
 * GET /link-requests/mine. **404 means the feature is not on for this
 * member** (switch off, or a grant gate does not apply) — not an error.
 */
export function getMyLinkRequests() {
  return getApi().get<BaseApiResponse<MemberLinkRequest[]>>(`${BASE}/link-requests/mine`)
}

/**
 * POST /link-requests → 202 with the same neutral message for every target,
 * whether or not the address belongs to someone who can accept. Refusals are
 * about the caller only: 409 `already_on_a_team`, 403 `members_only`, 422
 * `unknown_category`, 404 when the feature is off.
 */
export function createLinkRequest(input: LinkRequestCreateInput) {
  return getApi().post<BaseApiResponse<{ status: string; message: string }>>(
    `${BASE}/link-requests`,
    input,
  )
}

/** POST /link-requests/{id}/{withdraw|share} — the member's own actions on their request. */
export function actOnMyLinkRequest(requestId: string, action: "withdraw" | "share") {
  return getApi().post<BaseApiResponse<MemberLinkRequest>>(
    `${BASE}/link-requests/${requestId}/${action}`,
  )
}

/**
 * POST /team/leave — removes a team link the member's own request made.
 * 409 `ask_your_manager` when the manager added them.
 */
export function leaveTeam() {
  return getApi().post<BaseApiResponse<{ left: boolean; requestId: string }>>(`${BASE}/team/leave`)
}

// ── The manager's and company-admin's side of link requests (MMLR-6) ─────────

/**
 * A pending request as the manager or company-admin sees it. `managerName` is
 * sent to a company-admin only (whose team the member asked to join); it is
 * absent for a manager, and absent everywhere until growth sends it.
 */
export type IncomingLinkRequest = {
  id: string
  memberId: string
  memberName: string | null
  status: string
  categories: string[]
  createdAt: string | null
  expiresAt: string | null
  grantOutcome: string | null
  managerName?: string | null
}

/**
 * GET /link-requests/incoming. A manager's own pending requests, or a
 * company-admin's org's. **200 `[]` both when there are none and when the
 * feature is off** — the two cannot be told apart. 403 `managers_only` for any
 * other role.
 */
export function getIncomingLinkRequests() {
  return getApi().get<BaseApiResponse<IncomingLinkRequest[]>>(`${BASE}/link-requests/incoming`)
}

/**
 * POST /link-requests/{id}/{approve|decline} (the manager) or `cancel` (a
 * company-admin of the request's org). Refusals: 404 `not_found` /
 * `not_available`, 409 `not_pending`, and on approve 409 `cross_org` /
 * `already_on_a_team`; on cancel 403 `company_admin_only`.
 */
export function decideLinkRequest(requestId: string, action: "approve" | "decline" | "cancel") {
  return getApi().post<BaseApiResponse<IncomingLinkRequest>>(
    `${BASE}/link-requests/${requestId}/${action}`,
  )
}

// ── Documents a member has shared with the viewer ────────────────────────────

/** One document's METADATA. Never content, never a link to the file. */
export type MemberDocument = {
  id: string
  filename: string
  kind: string
  contentType: string
  size: number
  uploadedAt: string | null
}

/**
 * `shared: false` = the member has not shared documents with this viewer; the
 * list is then always empty. Kept apart from "shared, but none on file" — the
 * two must never both render as an empty list.
 */
export type MemberDocuments = { shared: boolean; documents: MemberDocument[] }

/** GET /members/{id}/documents. A failed read rejects; it is never an empty list. */
export function getMemberDocuments(memberId: string) {
  return getApi().get<BaseApiResponse<MemberDocuments>>(`${BASE}/members/${memberId}/documents`)
}
