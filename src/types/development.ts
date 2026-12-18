/**
 * Team Development Studio — canonical dossier types.
 *
 * The Studio composes existing IG specialist agents (Aura, Summit, James, Nova,
 * Echo) into one per-member Development Dossier, synthesized by Meridian and
 * persisted by the growth-service. These types are the shared contract between
 * the frontend (Service → Hook → Component), growth-service Pydantic response
 * models, and the agent-engine dossier orchestration.
 *
 * PRISM is the behavioral source of truth; CliftonStrengths and DISC are
 * interpretive overlays. Missing frameworks degrade gracefully (lowered,
 * visible confidence), never error.
 *
 * NOTE: PRISM dimensions/quadrants are NOT redefined here — they reuse the
 * canonical config in `@/constants/prism` (BEHAVIOUR_CONFIG = 8 dimensions,
 * QUADRANT_CONFIG = 4 quadrants).
 */

/** 1..8 — keys of BEHAVIOUR_CONFIG in `@/constants/prism`. */
export type PrismDimensionId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
/** 1..4 — keys of QUADRANT_CONFIG in `@/constants/prism` (Green/Blue/Red/Gold). */
export type PrismQuadrantId = 1 | 2 | 3 | 4

export type ConfidenceLevel = "high" | "moderate" | "low"

/** One point on the 8-dimension PRISM radar (0–100). */
export type PrismDimension = {
  id: PrismDimensionId
  /** Behaviour label, e.g. "Innovating" — sourced from BEHAVIOUR_CONFIG. */
  label: string
  /** 0–100. */
  score: number
  /** Owning quadrant for coloring. */
  quadrant: PrismQuadrantId
}

/** CliftonStrengths theme (Top 5 or full 34). */
export type CliftonTheme = {
  name: string
  rank: number
  domain: "executing" | "influencing" | "relationship_building" | "strategic_thinking"
  /** The PRISM quadrant this Clifton domain maps to (for the reconciliation view). */
  prismQuadrant?: PrismQuadrantId
}

/** DISC scores with primary/adapted styles. */
export type DiscScores = {
  d: number
  i: number
  s: number
  c: number
  primaryStyle: string
  adaptedStyle?: string
}

/** Aura's cross-framework reconciliation output. */
export type Reconciliation = {
  headline: string
  throughLine: string
  discrepancies: string[]
  confidence: ConfidenceLevel
  /** One or two "how to work with this person" manager-actionable insights. */
  actionableInsights?: string[]
}

/** Which frameworks a member has completed. */
export type FrameworkCoverage = {
  prism: boolean
  clifton: boolean
  disc: boolean
  prismAssessedAt?: string
  cliftonAssessedAt?: string
  discAssessedAt?: string
}

export type BehavioralProfile = {
  prism: PrismDimension[]
  /** Adaptive / Consistent layers, when the server sends them. Absent ⇒ Underlying-only map. */
  prismAdapted?: PrismDimension[]
  prismConsistent?: PrismDimension[]
  clifton?: CliftonTheme[]
  disc?: DiscScores
  reconciliation: Reconciliation
  coverage: FrameworkCoverage
}

/**
 * One rubric scale, with every score type actually stored for it.
 *
 * `scores` is the wire shape the narrative endpoints want verbatim: a map of
 * score type to value, e.g. `{ Underlying: 62, Adapted: 55 }`. Only the types
 * on file appear — the server never substitutes one for a missing other,
 * because Adapted answers a different question than Underlying in the same
 * units, and a substituted value is indistinguishable from a measured one.
 *
 * Mirrors `growth-service` `schemas.FullPrismScale`.
 */
export type FullPrismScale = {
  /** Rubric key, e.g. `innovating`, `practical_mechanical`. */
  key: string
  label: string
  group: string
  scores: Record<string, number>
  /** What this scale measures, in a short phrase. Optional: older backends omit it. */
  measures?: string | null
  /** Meaning of the person's band on this scale. Null for non-trait scales; absent on older backends. */
  band?: { label: string; meaning: string } | null
}

/**
 * All 88 PRISM scales for one person, as far as they go.
 *
 * Two properties a consumer MUST respect, both of which read as ordinary data
 * if ignored:
 *
 *   - **`coverage < 88` is normal, not an error.** Measured 75–87 on dev plus
 *     one 26-scale legacy outlier; nobody has all 88. Treating a short profile
 *     as a failure rejects every real person. `missing` names the gaps, and a
 *     missing scale is never defaulted to zero — a profile of zeroes is not
 *     "no data", it is a specific and wrong personality.
 *   - **`isConflicted` is a refusal, not a warning.** It means two assessments
 *     under this person disagree, which on dev was two different people's PRISM
 *     reports filed under one account. Show `conflictMessage` and nothing else:
 *     `scales` already excludes the disagreeing entries, but the agreeing
 *     remainder is not trustworthy either, because the overlap that reveals a
 *     conflict is only a lower bound.
 *
 * Mirrors `growth-service` `schemas.FullPrismProfileResponse`.
 */
export type FullPrismProfileResponse = {
  hasData: boolean
  scales: FullPrismScale[]
  /** The four colour means, or null when incomplete OR conflicted. */
  colours?: Record<string, number> | null
  missing: string[]
  coverage: number
  fromLegacyRows: boolean
  isConflicted: boolean
  conflicts: string[]
  conflictMessage?: string | null
}

/**
 * One person on the organisation chart.
 *
 * Name, title, department — and nothing else, deliberately. The chart is
 * visible to every signed-in member of the org, so it carries no assessment
 * coverage, no scores and no contact details. Clicking a card routes to that
 * member's workspace, where the existing per-member gate decides what is shown.
 *
 * Mirrors growth-service `schemas.OrgChartNode`.
 */
export type OrgChartNode = {
  id: string
  name: string
  title?: string | null
  department?: string | null
  /**
   * `null` for a root — and also for anyone whose manager sits outside this
   * org or is deactivated. The server nulls those rather than leaving them
   * dangling, so a person with an unreachable manager still appears as a root
   * instead of vanishing with their whole subtree.
   */
  managerId?: string | null
}

/** One organisation's reporting tree, as flat nodes. See `buildOrgTree`. */
export type OrgChartResponse = {
  nodes: OrgChartNode[]
  /** The viewer's own node, so the chart can mark "you are here". */
  viewerId?: string | null
  /** True when the org exceeded the server's node ceiling. */
  truncated: boolean
  /**
   * False when the server could not establish which organisation the caller
   * belongs to. `nodes: []` has two causes — "nobody is on file" and "we could
   * not tell which org you are in" — and they are indistinguishable from the
   * list alone. Optional so an older payload reads as resolved rather than
   * flipping every existing empty chart to an error message.
   */
  orgResolved?: boolean
}

/** One of Summit's five discovery categories. */
export type GoalCategory =
  | "career_history"
  | "current_job"
  | "workplace_situation"
  | "career_ambitions"
  | "personal_goals"

export type GoalHorizon = "short" | "medium" | "long"

export type PrismAlignmentKind = "leverages" | "stretch" | "counterbalance"

/** How a Summit goal aligns to the member's PRISM map. */
export type PrismAlignment = {
  kind: PrismAlignmentKind
  /** The specific PRISM dimension(s) or quadrant referenced. */
  dimensions?: PrismDimensionId[]
  quadrant?: PrismQuadrantId
  note?: string
}

export type GoalStatus = "provisional" | "confirmed"

/** A Summit Goal record from the shared goal store (source of truth). */
export type SummitGoal = {
  goalId: string
  memberId: string
  title: string
  category: GoalCategory
  horizon: GoalHorizon
  /** The WHY-ladder root — why it truly matters. */
  motivation: string
  prismAlignment: PrismAlignment
  /** Quadrant-tailored framing (Green/Blue/Red/Gold). */
  executionStyle: string
  successMetric: string
  /** One non-threatening, reward-framed next action. */
  firstStep: string
  /** The owning specialist coach the goal is routed to. */
  ownerCoach: string
  status: GoalStatus
  /** Quotes from the discovery conversation that produced this goal. */
  provenanceQuotes: string[]
  createdAt?: string
  updatedAt?: string
}

/** A coach's review of one shared goal (Goals offering, Phase 4, D7). */
export type GoalReview = {
  id: string
  goalId: string
  memberId: string
  reviewerSub: string
  /** Display name when the roster knows one; else the UI says "Your coach". */
  reviewerName?: string | null
  ratified: boolean
  comment: string
  createdAt?: string | null
  updatedAt?: string | null
}

export type GoalReviewList = {
  memberId: string
  reviews: GoalReview[]
}

/** Per-category discovery coverage, for the five-category strip. */
export type GoalCategoryCoverage = {
  category: GoalCategory
  state: "not_started" | "in_progress" | "covered"
}

export type GapSeverity = "critical" | "moderate" | "minor"

export type DevelopmentGap = {
  gapId: string
  memberId: string
  /** References a Summit goal in the shared goal store, when the gap serves one. */
  goalId?: string
  targetBlueprintId?: string
  competency: string
  currentLevel: number
  targetLevel: number
  severity: GapSeverity
  /** `coaching` (TDS-8): an indicative gap from the dossier's coaching step.
   *  `source` alone never means "measured" — see `engineVersion`. */
  source: "behavioral" | "skill" | "coaching"
  status: "open" | "in_progress" | "closed"
  /** TDS-8: set ONLY on a row the fit engine measured. A backend that
   *  classifies gaps always sends the key (null when unmeasured); an older
   *  backend omits it — `classifyGap` reads that as "unclassified" and the
   *  surface renders as it did before. */
  engineVersion?: string | null
  /** TDS-8: `resolved_by_engine` when the system closed a measured row. */
  closedReason?: string | null
}

/** TDS-8: why the Gaps tab has, or has no, measured rows for this member. */
export type GapsState =
  | "ok"
  | "not_shared"
  | "no_account"
  | "no_target"
  | "no_prism"
  | "no_fit"
  | "unavailable"

export type LearningItemStatus = "not_started" | "in_progress" | "complete"

export type LearningItem = {
  itemId: string
  memberId: string
  gapId?: string
  goalId?: string
  title: string
  provider: string
  externalRef?: string
  estHours?: number
  /** Matched to learning preference. */
  format?: "visual" | "auditory" | "experiential" | "reading"
  status: LearningItemStatus
  progress?: number
  quizScore?: number
  lmsRef?: string
}

export type MilestoneHorizon = "d30" | "d60" | "d90" | "q" | "y_plus"

export type MilestoneStatus = "planned" | "in_progress" | "done" | "blocked"

export type Milestone = {
  milestoneId: string
  /** Null for a between-session task set with no goal (G-1). */
  goalId?: string | null
  title: string
  horizon: MilestoneHorizon
  dueDate?: string
  sequence: number
  status: MilestoneStatus
  blockedReason?: string
  /** Gaps this milestone closes and learning items feeding it. */
  gapIds?: string[]
  learningItemIds?: string[]
}

export type FitClassification = "strong_fit" | "potential_fit" | "misalignment"

export type CareerMatch = {
  matchId: string
  memberId: string
  kind: "internal" | "external"
  title: string
  onetCode?: string
  blueprintId?: string
  /** Behavioral-fit score 0–100. */
  fitScore: number
  classification: FitClassification
  rationale: string
  automationRiskHint?: string
  requiredEducation?: string
}

/**
 * 3.3a — one ranked role from the fit engine (growth `GET /members/{id}/fit-matches`).
 * Score and rank only: no tier, base tier, band or classification, by design
 * (4.1 option D, extended to manager surfaces).
 */
export type FitEngineMatch = {
  rank: number
  roleTitle: string
  jobId: string
  /** 1–100, higher = closer to the role's benchmark. */
  fitScore: number
  /**
   * BP-F5: how many of the role's benchmark dimensions the score rests on. A
   * dimension the member was never measured on is left out (not counted as 0).
   * Null/absent on matches recorded before BP-F5.
   */
  dimensionsEvaluated?: number | null
  dimensionsTotal?: number | null
  /**
   * Per-dimension rows for the fit thermometer. The server sends them to a
   * practitioner caller only, and only for a role the member has already opened
   * in My fit; for every other caller and card the key is absent. Never
   * populated by the client.
   */
  dimensions?: FitEngineMatchDimension[] | null
}

/** One benchmark dimension of one role, as the fit thermometer needs it. */
export type FitEngineMatchDimension = {
  dimensionId: number
  category: string
  /** Null when the member was never measured on this dimension. */
  candidateScore: number | null
  benchmarkScore: number
  measured: boolean
}

/** Why there is (or is not) a list. Never collapsed into an empty array. */
export type FitEngineMatchesState =
  | "ok"
  | "no_account"
  | "not_shared"
  | "no_prism"
  | "not_entitled"
  | "unavailable"
  | "no_snapshot"

export type MemberFitMatches = {
  state: FitEngineMatchesState
  matches: FitEngineMatch[]
  /** When the member last opened My fit (the snapshot's time), ISO 8601. */
  asOf: string | null
  ageDays: number | null
  /**
   * Item 2 / A2: on `not_shared`, which of the member's switches are off.
   * Optional because a backend that predates A2 does not send it.
   */
  missingCategories?: FitMissingCategory[]
}

/**
 * TS-4b — a manager scores a member against ONE chosen role, on demand
 * (growth `/members/{id}/fit-on-demand`). `off` is the default everywhere: the
 * server switch `manager_fit_on_demand` is per organisation and starts off, and
 * with it off the page offers no role picker. Never collapsed into an empty list.
 */
export type FitOnDemandState =
  | "ok"
  | "off"
  | "no_account"
  | "not_shared"
  | "no_prism"
  | "not_entitled"
  | "role_not_available"
  | "unavailable"

export type FitOnDemandRole = {
  jobId: string
  roleTitle: string
}

export type MemberFitOnDemandRoles = {
  state: FitOnDemandState
  roles: FitOnDemandRole[]
  missingCategories?: FitMissingCategory[]
}

/** Score only: no tier, base tier or band, by design (as `FitEngineMatch`). */
export type FitOnDemandResult = {
  jobId: string
  roleTitle: string
  /** 1–100, higher = closer to the role's benchmark. */
  fitScore: number
  dimensionsEvaluated?: number | null
  dimensionsTotal?: number | null
  computedAt?: string | null
}

export type MemberFitOnDemand = {
  state: FitOnDemandState
  result: FitOnDemandResult | null
  missingCategories?: FitMissingCategory[]
}

/** The two sharing categories career matches need (item 2 / A2). */
export type FitMissingCategory = "prism" | "development"

export type PlanStatus = "no_plan" | "draft" | "active" | "on_track" | "at_risk"

/** A member tile on the roster grid. */
export type RosterMember = {
  memberId: string
  name: string
  title?: string
  department?: string
  avatarUrl?: string
  coverage: FrameworkCoverage
  reconciledHeadline?: string | null
  headlineConfidence?: ConfidenceLevel | null
  /**
   * `null` when the server withheld it (U6d: `development` is in `withheld`).
   * Never read it as "no plan": that would be a claim the server did not make.
   */
  planStatus: PlanStatus | null
  milestoneProgress?: number | null
  topMatch?: Pick<CareerMatch, "title" | "fitScore"> | null
  /**
   * U6d: the categories the server withheld from THIS caller on this card
   * (`prism` → headline, its confidence and top match are null; `development`
   * → plan status, milestone progress and top match are null). `null` or
   * absent when the gate did not apply (older backend, or the per-org switch
   * `tds_roster_consent_gate` off): every field was then sent as before. The
   * PRISM tick (`coverage`) is never withheld (D12a).
   */
  withheld?: string[] | null
  /**
   * TDS-11: true when the id names an account in the caller's organisation,
   * false for a minted roster-local id, null when the server could not tell.
   * Mirrors growth-service `schemas.RosterMember.identity_resolved`.
   */
  identityResolved?: boolean | null
  /**
   * TDS-U6b: what this member shares with the CALLER right now. `null` (or
   * absent, on an older backend) means NOT KNOWN — never "nothing shared";
   * that answer is `state: "none"`. Mirrors growth-service `RosterSharing`.
   */
  sharing?: RosterSharing | null
}

/** growth-service `SharingState`. The server derives it; the browser never does. */
export type RosterSharingState = "none" | "pending" | "granted" | "declined" | "revoked" | "expired"

/** growth-service `schemas.RosterSharing` (TDS-U6b). */
export type RosterSharing = {
  state: RosterSharingState
  /** Only categories live at read time (granted, not revoked, not expired). */
  grantedCategories: string[]
  expiresAt?: string | null
  requestedAt?: string | null
  canRequest: boolean
}

/** Provenance record for the "who produced what" audit affordance. */
export type DossierEvent = {
  agent: string
  eventType: string
  confidence?: ConfidenceLevel
  discrepancies?: string[]
  createdAt?: string
}

/** The synthesized, per-member development snapshot. */
/** S-3: one development interview, as a summary — never the answers. */
export type DossierInterview = {
  sessionId: string
  finalizedAt?: string | null
  title?: string | null
  overallScore?: number | null
  recommendation?: string | null
  summary?: string | null
}

/** S-3: three states a viewer must be able to tell apart. `shared` with no
 *  items means "shared, none yet"; an empty list alone would say all three. */
export type DossierInterviews = {
  state: "shared" | "not_shared" | "unavailable"
  items: DossierInterview[]
}

export type MemberDossier = {
  memberId: string
  managerId?: string
  orgId?: string
  member: Pick<RosterMember, "name" | "title" | "department" | "avatarUrl">
  reconciledHeadline: string
  overallConfidence: ConfidenceLevel
  profile: BehavioralProfile
  /** Summit's formalized goals (read-only here — the live session runs over WS). */
  goals: SummitGoal[]
  goalCoverage: GoalCategoryCoverage[]
  /** True when the member has PRISM but no goals yet → invite-to-Summit. */
  goalsPending?: boolean
  /** True when the member has no PRISM → route-to-Aura gate. */
  prismNeeded?: boolean
  /** Goals offering, Phase 2: the member has not shared goals with this caller.
   *  Then goals/goalCoverage are empty and goalsPending is null — an explicit
   *  state, never the "no goals yet" empty list. */
  goalsNotShared?: boolean
  /** TDS-1b: the member has a PRISM on file but has NOT shared it with this
   *  caller. Distinct from `profile.coverage.prism === false`, which means no
   *  PRISM exists. Render them differently — "not shared" is a decision the
   *  member made and can revisit; "no PRISM" is an invitation to sit it. */
  prismNotShared?: boolean
  /** TDS-1b: the member has no IG account — a Studio-added roster row. They
   *  cannot sign in, so they cannot grant, so there is nobody to ask. */
  prismNoAccount?: boolean
  /** S-3: development interviews, consent-gated on the member's `interviews`
   *  grant and read live. Absent on an older backend. */
  interviews?: DossierInterviews
  /** S-7: the member has not shared their `development` category with this
   *  caller, so gaps/learning are withheld — an explicit state, never the
   *  "none yet" empty list. Absent until development is enforced. */
  developmentNotShared?: boolean
  /** D-15: the member has not shared their goals with this caller, and at
   *  least one gap / learning item / milestone linked to a goal was withheld
   *  for that reason. The lists hold only the rows with no goal — partial, not
   *  whole. Absent when nothing was withheld (and on an older backend). */
  goalLinkedWithheld?: boolean
  gaps: DevelopmentGap[]
  /** TDS-8: the measured-gap state, read live. Absent on an older backend —
   *  the Gaps tab then renders exactly as it did before TDS-8. */
  gapsState?: GapsState
  /** TDS-8: the role measured against; set only when `gapsState === "ok"`. */
  gapsTargetJobId?: string | null
  gapsTargetRole?: string | null
  learning: LearningItem[]
  milestones: Milestone[]
  matches: CareerMatch[]
  trajectory?: "on_track" | "at_risk"
  events?: DossierEvent[]
  computedAt?: string
}

// ── Add team members (single + bulk) ─────────────────────────────────────────

/** Payload to add a team member under the calling manager. `prism` optionally
 *  carries the 8 behaviours (id 1..8, score 0..100) to populate the map on add. */
export type MemberCreateInput = {
  name: string
  email?: string
  title?: string
  department?: string
  prism?: { id: number; score: number }[]
  /**
   * The person's account id, set when they were picked from "Find a person".
   * growth-service resolves on it when the email matches nothing (TDS-11).
   */
  memberSub?: string
}

/** What the server did about WHO the row is (growth `MemberIdentityOutcome`). */
export type MemberIdentityOutcome = {
  decision: string
  reason: string
  resolvedAccount?: boolean
  needsReview?: boolean
}

export type MemberCreateResult = {
  memberId: string
  name: string
  title?: string
  department?: string
  prismWritten: boolean
  created?: boolean
  identity?: MemberIdentityOutcome | null
}

export type BulkMemberRow = {
  ok: boolean
  memberId?: string
  name?: string
  error?: string
  /**
   * T1: the row names a platform account the caller may not add (only their
   * manager, a company admin of their org or a super admin may). `error` says so.
   */
  refused?: boolean
}

export type BulkMembersResult = {
  created: number
  /** Rows not created — includes `refused`. */
  failed: number
  existing?: number
  /** T1: rows refused by the who-may-add guard. A subset of `failed`. */
  refused?: number
  rows: BulkMemberRow[]
}

/** The caller's own 8 PRISM behaviours, for the HomeV2 behavioral-map popup. */
export type SelfPrismResponse = {
  dimensions: PrismDimension[]
  /** Optional Adaptive / Consistent layers (absent on older backends). */
  adapted?: PrismDimension[]
  consistent?: PrismDimension[]
  hasData: boolean
  assessedAt?: string | null
}
