// Job DNA — "Draft a blueprint" front-door types.
//
// The draft flow asks the Agent Engine to benchmark all 22 PRISM dimensions for
// a role from a title + free-text context, then lets the user tweak and save it
// through the same create → finalize path the manual wizard uses.

import type { DimensionCategory } from "./job-dna"

/** Role-shape hint sent to the drafter. Empty string → auto-detect server-side. */
export type DraftArchetype = "" | "operational" | "managerial" | "executive"

/**
 * The tier label the drafter assigns each dimension (display-only). Distinct
 * from the persisted {@link import("./job-dna").InterpretationBand}; shown as a
 * Badge in the review step.
 */
export type DraftInterpretation = "critical" | "counter-productive" | "unimportant"

/** POST /v1/agents/blueprint/draft-benchmark request. */
export type DraftBenchmarkRequest = {
  role_title: string
  context?: string
  archetype?: string
}

/** A single benchmarked dimension as returned by the drafter (snake_case wire shape). */
export type DraftDimension = {
  dimension_id: number
  dimension_name: string
  category: DimensionCategory
  final_benchmark_percent: number
  rank_percent: number
  rate_value: number
  /** 1-based: 1 = the dimension the model rated most important in its block. */
  rank_position: number
  interpretation: DraftInterpretation
  // ── Rank-then-Rate (drafter `method: "rank-then-rate"`, 2026-10-20). Absent on older backends. ──
  /** "ai-proposed" — the rate is the model's proposal until a reviewer saves it. */
  rate_source?: string
  /** The model's raw 0-100 importance score. */
  ai_score?: number
  /** The model's score on the 1..max_rate scale, before the §3 clamp. */
  ai_rate?: number
  /** Lowest / highest rate that keeps this rank position in its §3 tier. */
  rate_min?: number
  rate_max?: number
  max_rate?: number
}

/** POST /v1/agents/blueprint/draft-benchmark response. */
export type DraftBenchmarkResponse = {
  /** JS-6/JS-7 — whether the PRISM canon was in the drafting prompt, and which sections. Absent on older backends. */
  prism_reference?: { applied: boolean; reason?: string | null; sections?: string[]; missing?: string[]; chars?: number } | null
  role_title: string
  archetype: string
  rationale: string
  /** "rank-then-rate" when targets are calculateBenchmark(rank, rate); absent on older backends. */
  method?: string
  /** "ai-proposed" — every rate awaits the reviewer's confirmation. */
  rate_status?: string
  behaviors: DraftDimension[]
  aptitudes: DraftDimension[]
  core_traits: DraftDimension[]
  /**
   * RWJD — the role's critical activities, drawn from the description sent as
   * `context` and checked against its wording server-side. `[]` with no
   * description; absent on older backends. A proposal: saved into
   * `deliverables.criticalActivities` only when the reviewer confirms them.
   */
  critical_activities?: string[]
}

/**
 * A role surfaced in the cross-vertical "Role" dropdown. Roles authored in Job
 * DNA and roles blueprinted in the Knowledge Continuity Engine are aggregated
 * and de-duped by title so either vertical's work is reachable here.
 */
export type AggregatedRole = {
  role_title: string
  source: "job-dna" | "kce"
  /** Present for Job DNA rows — the blueprint id used to open its detail page. */
  id?: string
  /** Present for KCE rows — how many knowledge areas the saved role has. */
  node_count?: number
}
