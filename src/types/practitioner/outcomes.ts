// Practitioner Outcomes report (G-2). Shapes of GET /v1/growth/practitioner/...
//
// Every metric carries a STATE, because the server can tell "the client has not
// shared this" from "there is none yet" and a zero would hide the difference.

export type OutcomeState = "ok" | "not_shared" | "not_linked" | "none_yet" | "unavailable"

export type OutcomeMetric<V> = { state: OutcomeState; value: V | null }

export type PrismValue = { assessedAt: string }
export type GoalsValue = { set: number; confirmed: number; reviewed: number }
export type MilestonesValue = { done: number; total: number }
export type LearningValue = { complete: number; total: number }
export type SessionsValue = { bookedPast: number; upcoming: number }
export type NotesValue = { count: number }

export type ClientOutcomes = {
  clientId: string
  displayName: string
  /** False when the client has no platform account yet ("not connected"). */
  connected: boolean
  prism: OutcomeMetric<PrismValue>
  goals: OutcomeMetric<GoalsValue>
  milestones: OutcomeMetric<MilestonesValue>
  learning: OutcomeMetric<LearningValue>
  sessions: OutcomeMetric<SessionsValue>
  notes: OutcomeMetric<NotesValue>
}

export type PracticeOutcomes = {
  clients: ClientOutcomes[]
  total: number
  limit: number
  truncated: boolean
}
