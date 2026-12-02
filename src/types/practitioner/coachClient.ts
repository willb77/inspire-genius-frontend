// Practitioner "coach client" domain types.
//
// This is the typed seam for the practitioner client-management surfaces
// (My Clients, Schedule, Analytics). The data currently comes from a stub
// service (src/services/practitioner/coachClient.service.ts); the seam lets the
// backend be swapped in later (generalize the Honor coach routes to
// /v1/agents/coach/* — see the build plan) without touching the pages.

export type ResourceKey =
  | "prism_csv"
  | "disc"
  | "clifton"
  | "mbti"
  | "big_five"
  | "hogan"
  | "resume"
  | "bio"
  | "additional_info"
  | "goals"

export type ResourceDef = {
  key: ResourceKey
  label: string
  /** assessment = score file, document = uploaded doc, text = free text */
  kind: "assessment" | "document" | "text"
}

/** The 10 canonical client resources shown in the resource-presence matrix. */
export const CLIENT_RESOURCES: ResourceDef[] = [
  { key: "prism_csv", label: "PRISM CSV", kind: "assessment" },
  { key: "disc", label: "DISC", kind: "assessment" },
  { key: "clifton", label: "CliftonStrengths", kind: "assessment" },
  { key: "mbti", label: "Myers-Briggs", kind: "assessment" },
  { key: "big_five", label: "Big 5", kind: "assessment" },
  { key: "hogan", label: "Hogan", kind: "assessment" },
  { key: "resume", label: "Résumé", kind: "document" },
  { key: "bio", label: "Bio", kind: "document" },
  { key: "additional_info", label: "Additional info", kind: "document" },
  { key: "goals", label: "Goals", kind: "text" },
]

/**
 * `not_shared`: the client has PRISM but has not shared it with this
 * practitioner. `unavailable`: the server could not read it (a failure, not
 * "none"). Both come only from a backend that sends `prism_state`.
 */
export type PrismStatus = "ready" | "in_progress" | "none" | "not_shared" | "unavailable"

export type ClientSummary = {
  id: string
  name: string
  email: string
  org: string
  sessions: number
  prismScore: number | null
  prismStatus: PrismStatus
  /** When the shared PRISM was assessed (ISO), if the server said. Absent on fixtures. */
  prismAssessedAt?: string | null
  topGoals: string[]
  /** number of CLIENT_RESOURCES present on file */
  resourcesPresent: number
  status: "active" | "new"
}

export type SessionEntry = { id: string; date: string; topic: string; durationMin: number }
export type GoalEntry = { id: string; title: string; objective: string }
export type PrismScore = { dimension: string; score: number }

/**
 * What the client-PRISM reader says, one state per way of seeing nothing.
 * `not_shared` and `not_linked` are answers, not failures: owning the client
 * relationship is not permission to read the person — they share it or not.
 */
export type ClientPrismState = "shared" | "not_shared" | "not_linked" | "no_prism" | "unavailable"
export type ClientPrism = {
  state: ClientPrismState
  /** Canon colour name → score, present only when `state === "shared"`. */
  colours: Record<string, number | null> | null
  assessedAt: string | null
}
/**
 * TDS U12: what the coach PRISM import reports back. The server writes the
 * report onto the client's OWN linked account and never echoes that account id.
 */
export type ClientPrismImported = { assessmentId: string; scoreCount: number; typingCount: number }
export type ConversationRef = { id: string; date: string; preview: string }
export type FollowUp = { id: string; date: string; note: string }

export type ClientDetail = ClientSummary & {
  sessionsList: SessionEntry[]
  goals: GoalEntry[]
  prismScores: PrismScore[]
  conversations: ConversationRef[]
  /** presence of each of the 10 resources */
  resources: Record<ResourceKey, boolean>
  /**
   * Resources whose presence was NOT determined — render as "not checked",
   * never as "not on file". The coach-scoped artefact query can only answer for
   * documents the coach uploaded; assessments carry no uploader column and
   * goals live in the goal store, so asserting those are absent would be a
   * claim nobody verified.
   */
  resourcesUnchecked: ResourceKey[]
  followUps: FollowUp[]
  topics: string[]
}

export type ScheduleEntry = {
  id: string
  /** The client's id, when the entry knows it. Filter on this, never on the name. */
  clientId?: string
  clientName: string
  startsAt: string
  durationMin: number
  topic: string
  /** The session's meeting link (a Zoom link for a practitioner booking). Render only via safeZoomHref. */
  location?: string | null
}

export type BulkScheduleInput = {
  clientIds: string[]
  startsAt: string
  durationMin: number
  spacingMin: number
  topic: string
  message: string
  sendInvites: boolean
  /** Omit to let the server stamp the saved Zoom link; "" means no link on these sessions. */
  location?: string
}

/** GET/PUT /v1/agents/coach/schedule/preferences — the practitioner's own Zoom room link. */
export type MeetingRoom = { link: string | null }

/**
 * `emailed` is the server's own count of invites sent (PW-MEET-3); 0 whenever
 * the server did not send any. `notEmailed` counts booked sessions whose invite
 * was asked for but not sent (no email on file, a send failure, the cap).
 */
export type BulkScheduleResult = { created: number; emailed: number; notEmailed: number; entries: ScheduleEntry[] }

/**
 * GET /v1/agents/coach/credits — clients under management (Practitioner Programme X-2).
 * There is no practitioner credit balance: a PRISM survey is billed to the
 * practitioner's own PRISM site. `null` means the backend did not report the
 * count (an older deploy) — render it as unavailable, never as zero.
 */
export type ClientsUnderManagementSummary = { clientsUnderManagement: number | null }
export type ClientUsageRow = { clientName: string; sessions: number; creditsUsed: number; lastActive: string }

// ── TDS A4: a practitioner sends a linked client's DISC or CliftonStrengths ──

/** The two frameworks the coach import accepts (the server refuses others). */
export type ClientImportFramework = "DISC" | "CLIFTON"

/** One parsed row from the coach preview (the server's `ScoreIn` fields). */
export type ClientImportScore = {
  category: string
  dimension: string
  sub_dimension?: string | null
  score_type?: string | null
  score_numeric?: number | null
  score_text?: string | null
  rank?: number | null
}

/** `POST /v1/agents/coach/clients/{id}/assessments/import/preview` → data. */
export type ClientImportPreview = {
  framework: ClientImportFramework
  filename?: string | null
  scores: ClientImportScore[]
}

/** `POST …/import/confirm` → data. `state` is "sent": held until the client accepts. */
export type ClientImportSent = {
  assessmentId: string
  framework: ClientImportFramework
  state: string
  scoreCount: number
}
