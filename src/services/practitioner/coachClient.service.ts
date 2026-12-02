// Practitioner client-management service.
//
// Flag-gated: when `VITE_COACH_BACKEND === "true"` (set for the dev build only)
// the exports call the real coach API at `/v1/agents/coach/*` via `agentApi`
// (direct-to-ECS). Otherwise they return the typed fixtures below — the
// wireframe stubs — so environments without the backend (e.g. staging-b, until
// the coach service is promoted there) keep a fully clickable surface. The
// pages and hooks consume the same typed Promises either way.

import { agentApi } from "@/lib/agentApi"
import {
  initiateUpload,
  uploadToS3,
  triggerProcessing,
} from "@/services/documents/documentService"
import { toUtcInstant } from "@/services/manager/teamSchedule.service"
import type { ClientPrismImported } from "@/types/practitioner/coachClient"
import {
  CLIENT_RESOURCES,
  type ClientSummary,
  type ClientDetail,
  type PrismStatus,
  type ResourceKey,
  type MeetingRoom,
  type ScheduleEntry,
  type BulkScheduleInput,
  type BulkScheduleResult,
  type ClientsUnderManagementSummary,
  type ClientUsageRow,
  type ClientPrism,
  type ClientImportFramework,
  type ClientImportPreview,
  type ClientImportScore,
  type ClientImportSent,
} from "@/types/practitioner/coachClient"

/** True only where the real coach backend is deployed (dev build). */
const USE_COACH_BACKEND = import.meta.env.VITE_COACH_BACKEND === "true"

// ── backend response shapes + mappers ────────────────────────────────
type Envelope<T> = { status?: boolean; data?: T }

type BeClient = {
  client_id: string
  first_name?: string | null
  last_name?: string | null
  email?: string | null
  org?: string | null
  assessment_status?: string | null
  background?: string | null
  target?: string | null
  cohort?: string | null
  linked_user_sub?: string | null
  /**
   * Walk F2: the client's PRISM as THIS practitioner may see it. Absent from a
   * backend that predates it, so it is optional and the old reading applies.
   * `assessment_status` is an intake field, not PRISM.
   */
  prism_state?: BePrismState | null
  /** ISO timestamp of the shared PRISM assessment, or null. */
  prism_assessed_at?: string | null
}
type BePrismState = "not_linked" | "not_shared" | "no_prism" | "unavailable" | "shared"
type BeArtifacts = {
  clientId: string
  /** Resources the backend actually looked for: key -> present. */
  checked: Record<string, boolean>
  /** Resources it could not answer under this scope — render as NOT CHECKED. */
  unchecked: string[]
  items: { resource: string; documentId: string; filename?: string | null }[]
}
type BeSession = {
  session_id: string
  client_id: string
  starts_at: string
  duration_min: number
  topic?: string | null
  location?: string | null
}
type BeUsage = { clientId: string; name?: string; sessions?: number; creditsUsed?: number }
type BeCredits = { clients_under_management?: number }

function fullName(first?: string | null, last?: string | null, email?: string | null): string {
  const n = [first, last].filter(Boolean).join(" ").trim()
  return n || email || "Client"
}

function prismStatusFrom(status?: string | null): PrismStatus {
  if (status === "ready") return "ready"
  if (status === "in_progress" || status === "processing") return "in_progress"
  return "none"
}

/**
 * Walk F2: PRISM from `prism_state` when the backend sends it. Without it
 * (a backend before the field) the old `assessment_status` reading stands, so
 * nothing regresses until that backend is promoted.
 */
function prismFrom(c: BeClient): { prismStatus: PrismStatus; prismAssessedAt: string | null } {
  switch (c.prism_state) {
    case "shared":
      return { prismStatus: "ready", prismAssessedAt: c.prism_assessed_at ?? null }
    case "not_shared":
      return { prismStatus: "not_shared", prismAssessedAt: null }
    case "unavailable":
      return { prismStatus: "unavailable", prismAssessedAt: null }
    case "not_linked":
    case "no_prism":
      return { prismStatus: "none", prismAssessedAt: null }
    default:
      return { prismStatus: prismStatusFrom(c.assessment_status), prismAssessedAt: null }
  }
}

function toSummary(c: BeClient): ClientSummary {
  return {
    id: c.client_id,
    name: fullName(c.first_name, c.last_name, c.email),
    email: c.email ?? "",
    org: c.org ?? "",
    sessions: 0,
    prismScore: null,
    ...prismFrom(c),
    topGoals: [],
    resourcesPresent: 0,
    status: "new",
  }
}

function emptyResources(): Record<ResourceKey, boolean> {
  const out = {} as Record<ResourceKey, boolean>
  CLIENT_RESOURCES.forEach((r) => {
    out[r.key] = false
  })
  return out
}

function toDetail(c: BeClient): ClientDetail {
  return {
    ...toSummary(c),
    sessionsList: [],
    goals: [],
    prismScores: [],
    conversations: [],
    resources: emptyResources(),
    // Until the artefact fetch resolves, NOTHING has been checked. Defaulting
    // this to [] would mean "we looked and found nothing", which is the lie.
    resourcesUnchecked: CLIENT_RESOURCES.map((r) => r.key),
    followUps: [],
    topics: [],
  }
}

function toScheduleEntry(s: BeSession): ScheduleEntry {
  return {
    id: s.session_id,
    clientId: s.client_id,
    clientName: s.client_id,
    startsAt: s.starts_at,
    durationMin: s.duration_min,
    topic: s.topic ?? "",
    location: s.location ?? null,
  }
}

// ── fixtures (flag-off fallback — keep in sync with the real shapes) ──
const ROSTER: ClientSummary[] = [
  { id: "cl-1", name: "Marcus Chen", email: "marcus@techcorp.com", org: "TechCorp Inc", sessions: 12, prismScore: 82, prismStatus: "ready", topGoals: ["Delegation", "Executive presence"], resourcesPresent: 7, status: "active" },
  { id: "cl-2", name: "Aisha Patel", email: "aisha@globalhealth.com", org: "GlobalHealth", sessions: 8, prismScore: 78, prismStatus: "ready", topGoals: ["Career transition"], resourcesPresent: 5, status: "active" },
  { id: "cl-3", name: "James Morrison", email: "james@finova.com", org: "Finova Group", sessions: 15, prismScore: 85, prismStatus: "ready", topGoals: ["Leadership", "Team building"], resourcesPresent: 9, status: "active" },
  { id: "cl-4", name: "Sophie Laurent", email: "sophie@creativeedge.com", org: "CreativeEdge", sessions: 20, prismScore: 91, prismStatus: "ready", topGoals: ["Executive coaching"], resourcesPresent: 10, status: "active" },
  { id: "cl-5", name: "David Kimura", email: "david@dataprime.com", org: "DataPrime", sessions: 6, prismScore: null, prismStatus: "in_progress", topGoals: ["Onboarding"], resourcesPresent: 3, status: "new" },
  { id: "cl-6", name: "Emma Watson", email: "emma@mediaflow.com", org: "MediaFlow", sessions: 18, prismScore: 88, prismStatus: "ready", topGoals: ["Team dynamics"], resourcesPresent: 8, status: "active" },
  { id: "cl-7", name: "Ryan Park", email: "ryan@buildright.com", org: "BuildRight", sessions: 4, prismScore: null, prismStatus: "none", topGoals: ["Initial assessment"], resourcesPresent: 1, status: "new" },
  { id: "cl-8", name: "Lisa Fernandez", email: "lisa@edunext.com", org: "EduNext", sessions: 14, prismScore: 87, prismStatus: "ready", topGoals: ["Goal-setting"], resourcesPresent: 6, status: "active" },
]

function resourcesFor(present: number): Record<ResourceKey, boolean> {
  const out = {} as Record<ResourceKey, boolean>
  CLIENT_RESOURCES.forEach((r, i) => {
    out[r.key] = i < present
  })
  return out
}

const SCHEDULE: ScheduleEntry[] = [
  { id: "sch-1", clientName: "Marcus Chen", startsAt: "2026-07-23T15:00:00", durationMin: 60, topic: "Delegation deep-dive" },
  { id: "sch-2", clientName: "Sophie Laurent", startsAt: "2026-07-24T17:00:00", durationMin: 45, topic: "Executive presence" },
]

// ── public API (branches on the flag) ────────────────────────────────
export function listClients(): Promise<ClientSummary[]> {
  if (USE_COACH_BACKEND) {
    return agentApi
      .get<Envelope<BeClient[]>>("/v1/agents/coach/clients")
      .then((r) => (r.data?.data ?? []).map(toSummary))
  }
  return Promise.resolve(ROSTER)
}

export function getClient(id: string): Promise<ClientDetail | null> {
  if (USE_COACH_BACKEND) {
    return agentApi
      .get<Envelope<BeClient>>(`/v1/agents/coach/clients/${id}`)
      .then(async (r) => {
        if (!r.data?.data) return null
        const detail = toDetail(r.data.data)
        // Artefacts are fetched separately and folded in. Before this, `resources`
        // came from `emptyResources()` — every box `false` — so every client
        // rendered as "nothing on file" whether or not anything had been uploaded.
        const art = await getClientArtifacts(id)
        if (!art) return detail
        const resources = { ...detail.resources }
        Object.entries(art.checked).forEach(([k, v]) => {
          if (k in resources) resources[k as ResourceKey] = v
        })
        return {
          ...detail,
          resources,
          resourcesUnchecked: (art.unchecked ?? []) as ResourceKey[],
          resourcesPresent: Object.values(art.checked).filter(Boolean).length,
        }
      })
      .catch(() => null) // 403/404 → null, matching the stub contract
  }
  const base = ROSTER.find((c) => c.id === id)
  if (!base) return Promise.resolve(null)
  const detail: ClientDetail = {
    ...base,
    sessionsList: [
      { id: "s1", date: "2026-07-15", topic: "Quarterly review", durationMin: 60 },
      { id: "s2", date: "2026-07-01", topic: "Goal alignment", durationMin: 45 },
      { id: "s3", date: "2026-06-17", topic: "PRISM debrief", durationMin: 60 },
    ].slice(0, Math.max(1, base.sessions % 4 || 3)),
    goals: base.topGoals.map((g, i) => ({ id: `g${i}`, title: g, objective: `Make measurable progress on ${g.toLowerCase()} this quarter.` })),
    prismScores:
      base.prismStatus === "ready"
        ? [
            { dimension: "Gold", score: 34 },
            { dimension: "Green", score: 22 },
            { dimension: "Blue", score: 26 },
            { dimension: "Orange", score: 18 },
          ]
        : [],
    conversations: [
      { id: "cv1", date: "2026-07-14", preview: "Discussed delegation approach and next steps…" },
      { id: "cv2", date: "2026-06-30", preview: "Reviewed PRISM profile strengths…" },
    ],
    resources: resourcesFor(base.resourcesPresent),
    // Fixtures fabricate presence for every resource, so nothing is unknown here.
    resourcesUnchecked: [],
    followUps: [
      { id: "f1", date: "2026-07-22", note: "Send leadership reading list" },
      { id: "f2", date: "2026-07-29", note: "Check progress on delegation goal" },
    ],
    topics: ["Delegation", "Executive presence", "Difficult conversations"],
  }
  return Promise.resolve(detail)
}

export function addClient(input: { name: string; email: string; org?: string }): Promise<ClientSummary> {
  if (USE_COACH_BACKEND) {
    return agentApi
      .post<Envelope<BeClient>>("/v1/agents/coach/clients", {
        name: input.name,
        email: input.email,
        org: input.org,
      })
      .then((r) => toSummary(r.data?.data ?? { client_id: `pending-${input.email}` }))
  }
  const client: ClientSummary = {
    id: `cl-new-${input.email}`,
    name: input.name,
    email: input.email,
    org: input.org ?? "",
    sessions: 0,
    prismScore: null,
    prismStatus: "none",
    topGoals: [],
    resourcesPresent: 0,
    status: "new",
  }
  return Promise.resolve(client)
}

export function bulkImportClients(rows: Array<{ name: string; email: string; org?: string }>): Promise<{ imported: number }> {
  if (USE_COACH_BACKEND) {
    return agentApi
      .post<Envelope<{ imported?: number }>>("/v1/agents/coach/clients/import", { rows })
      .then((r) => ({ imported: Number(r.data?.data?.imported ?? 0) }))
  }
  return Promise.resolve({ imported: rows.length })
}

/**
 * Resource upload. The real per-resource ingest (assessment import + presigned
 * document upload) is a follow-on; kept as an accepted no-op in both modes so
 * the ArtifactStatusMatrix upload affordance stays functional without fabricating
 * a persisted result.
 */
/**
 * doc_kind for the three resources that ARE documents. The other seven are not
 * document uploads at all: the six assessments go through assessment import and
 * goals through the goal store, so there is nothing here that could store them.
 */
const RESOURCE_DOC_KIND: Partial<Record<ResourceKey, "resume" | "bio" | "personal">> = {
  resume: "resume",
  bio: "bio",
  additional_info: "personal",
}

/**
 * Attach a document ABOUT a client.
 *
 * This used to be `Promise.resolve({ ok: true })` — it discarded the file and
 * reported success, so a coach uploaded a résumé, saw a success toast, and the
 * file was gone. Anything this function cannot actually store now REJECTS.
 *
 * Reuses the same presigned three-step as Honor's `uploadFellowDocument`; the
 * `subject_user_id` override is what attributes the row to the client while the
 * uploading coach stays `user_id`, which is exactly the scope the read endpoint
 * enforces. document-service already allows this for `practitioner`.
 */
export async function uploadClientResource(
  clientId: string,
  resource: ResourceKey,
  file?: File,
): Promise<{ ok: true }> {
  const docKind = RESOURCE_DOC_KIND[resource]
  if (!docKind) {
    throw new Error(
      `${resource} is not a document upload — assessments are added through import, goals through the goal store.`,
    )
  }
  if (!file) throw new Error("Choose a file to upload.")
  if (!USE_COACH_BACKEND) {
    throw new Error("Client uploads are not available in this environment.")
  }

  // The key the coach's uploads about this client are stored under: their linked
  // IG sub once invited, else the client_id they were imported under. Same
  // fallback the backend uses, so read and write agree.
  const subjectUserId = await resolveSubjectKey(clientId)

  const presigned = await initiateUpload({
    filename: file.name,
    content_type: file.type || "application/octet-stream",
    file_size: file.size,
    doc_kind: docKind,
    subject_user_id: subjectUserId,
  })
  await uploadToS3(presigned.upload_url, presigned.upload_fields, file)
  await triggerProcessing(presigned.document_id)
  return { ok: true }
}

async function resolveSubjectKey(clientId: string): Promise<string> {
  const r = await agentApi.get<Envelope<BeClient>>(
    `/v1/agents/coach/clients/${encodeURIComponent(clientId)}`,
  )
  return r.data?.data?.linked_user_sub || clientId
}

/** Artefacts THIS coach uploaded about the client. */
export async function getClientArtifacts(clientId: string): Promise<BeArtifacts | null> {
  if (!USE_COACH_BACKEND) return null
  try {
    const r = await agentApi.get<Envelope<BeArtifacts>>(
      `/v1/agents/coach/clients/${encodeURIComponent(clientId)}/artifacts`,
    )
    return r.data?.data ?? null
  } catch {
    // Null means "not known", which the caller renders as not-checked. It must
    // never collapse into `false` — that would assert absence off a failed call.
    return null
  }
}

type BeClientPrism = {
  state?: ClientPrism["state"]
  prism?: { colours?: Record<string, number | null>; assessedAt?: string | null } | null
}

/**
 * The client's PRISM, gated server-side on the practitioner's ownership link
 * AND a live prism share from the client. `null` where the coach backend is
 * not deployed — the page then keeps its fixture scores. A failed call throws,
 * so the hook's error is what the page renders, never an empty state.
 */
export async function getClientPrism(clientId: string): Promise<ClientPrism | null> {
  if (!USE_COACH_BACKEND) return null
  const r = await agentApi.get<Envelope<BeClientPrism>>(
    `/v1/agents/coach/clients/${encodeURIComponent(clientId)}/prism`,
  )
  const d = r.data?.data
  const state = d?.state ?? "unavailable"
  return {
    state,
    colours: state === "shared" ? (d?.prism?.colours ?? null) : null,
    assessedAt: state === "shared" ? (d?.prism?.assessedAt ?? null) : null,
  }
}

/**
 * PRACT-PRISM-PDF: whether this client's PRISM report PDF can be opened by the
 * caller. The server resolves the client's own account from the link, so the
 * page names the client only by its coach-record id. `null` where the coach
 * backend is not deployed — the page then shows no link. 403/404 throw: the
 * caller is not allowed, and the page shows no link either.
 */
export async function getClientPrismReport(
  clientId: string,
): Promise<{ pdfAvailable: boolean } | null> {
  if (!USE_COACH_BACKEND) return null
  const r = await agentApi.get<Envelope<{ available: boolean; pdf_available: boolean }>>(
    `/v1/agents/coach/clients/${encodeURIComponent(clientId)}/prism/report`,
  )
  return { pdfAvailable: r.data?.data?.pdf_available === true }
}

/** A 5-minute presigned URL for this client's PRISM PDF, minted at click time. */
export async function getClientPrismReportDownloadUrl(clientId: string): Promise<{ url: string }> {
  if (!USE_COACH_BACKEND) throw new Error("PRISM report is not available here")
  const r = await agentApi.get<Envelope<{ url: string }>>(
    `/v1/agents/coach/clients/${encodeURIComponent(clientId)}/prism/report/download`,
  )
  const url = r.data?.data?.url
  if (!url) throw new Error("No report URL returned")
  return { url }
}

/**
 * TDS U12 (CSA #2210, "link only"): import a linked client's PRISM report CSV.
 * The page names the client only by its coach-record id; the server resolves
 * the client's own account from the link, so nothing sent here can choose whose
 * profile is written. 409 when the client has not linked an account (or the file
 * is already on file), 403 without access to this client, 422 when the file does
 * not parse. Failures throw, so the dialog renders the server's own reason.
 */
export async function importClientPrismCsv(clientId: string, file: File): Promise<ClientPrismImported> {
  if (!USE_COACH_BACKEND) throw new Error("PRISM import for a client is not available here")
  const form = new FormData()
  form.append("file", file)
  const r = await agentApi.post<Envelope<Partial<ClientPrismImported>>>(
    `/v1/agents/coach/clients/${encodeURIComponent(clientId)}/prism/import`,
    form,
    { headers: { "Content-Type": "multipart/form-data" } },
  )
  const d = r.data?.data
  if (!d?.assessmentId) throw new Error("The server did not confirm the import")
  return { assessmentId: d.assessmentId, scoreCount: d.scoreCount ?? 0, typingCount: d.typingCount ?? 0 }
}

export function listSchedule(): Promise<ScheduleEntry[]> {
  if (USE_COACH_BACKEND) {
    return agentApi
      .get<Envelope<BeSession[]>>("/v1/agents/coach/schedule")
      .then((r) => (r.data?.data ?? []).map(toScheduleEntry))
  }
  return Promise.resolve(SCHEDULE)
}

let fixtureMeetingLink: string | null = null

/** PW-MEET-2: the practitioner's saved Zoom room link (null when none). */
export function getMeetingRoom(): Promise<MeetingRoom> {
  if (USE_COACH_BACKEND) {
    return agentApi
      .get<Envelope<{ defaultLocation?: string | null }>>("/v1/agents/coach/schedule/preferences")
      .then((r) => ({ link: r.data?.data?.defaultLocation ?? null }))
  }
  return Promise.resolve({ link: fixtureMeetingLink })
}

/** Save (or, with a blank link, clear) the Zoom room link. 422 carries the server's reason. */
export function saveMeetingRoom(link: string): Promise<MeetingRoom> {
  const value = link.trim()
  if (USE_COACH_BACKEND) {
    return agentApi
      .put<Envelope<{ defaultLocation?: string | null }>>("/v1/agents/coach/schedule/preferences", {
        defaultLocation: value,
      })
      .then((r) => ({ link: r.data?.data?.defaultLocation ?? null }))
  }
  fixtureMeetingLink = value || null
  return Promise.resolve({ link: fixtureMeetingLink })
}

export function createSessionsBulk(input: BulkScheduleInput): Promise<BulkScheduleResult> {
  if (USE_COACH_BACKEND) {
    // MSCH-F1: the page's `datetime-local` value has no offset, and the server
    // refuses a time without one rather than guess the zone. Convert here, in
    // the browser that knows the practitioner's timezone — the same rule as
    // the manager's team scheduler. Inside the chain so a bad date rejects the
    // promise (the page's onError) instead of throwing synchronously.
    return Promise.resolve()
      .then(() => toUtcInstant(input.startsAt))
      .then((startsAt) =>
        agentApi.post<
          Envelope<{ created?: number; sessions?: BeSession[]; emailed?: number; notEmailed?: unknown[] }>
        >("/v1/agents/coach/schedule/sessions", {
          clientIds: input.clientIds,
          startsAt,
          durationMin: input.durationMin,
          spacingMin: input.spacingMin,
          topic: input.topic,
          message: input.message,
          sendInvites: input.sendInvites,
          // Omitted (not "") when untouched, so the server stamps the saved link.
          ...(input.location !== undefined ? { location: input.location } : {}),
        }),
      )
      .then((r) => {
        const data = r.data?.data
        const entries = (data?.sessions ?? []).map(toScheduleEntry)
        // PW-MEET-3: only the server's own count, never the number asked for.
        // Absent (invites off, or an older deploy) reads as 0.
        const emailed = Number(data?.emailed ?? 0)
        return {
          created: Number(data?.created ?? entries.length),
          emailed: Number.isFinite(emailed) ? emailed : 0,
          notEmailed: Array.isArray(data?.notEmailed) ? data.notEmailed.length : 0,
          entries,
        }
      })
  }
  const start = new Date(input.startsAt).getTime()
  const step = (input.durationMin + input.spacingMin) * 60_000
  const byId = new Map(ROSTER.map((c) => [c.id, c.name]))
  const entries: ScheduleEntry[] = input.clientIds.map((id, i) => ({
    id: `sch-new-${id}-${i}`,
    clientId: id,
    clientName: byId.get(id) ?? id,
    startsAt: new Date(start + i * step).toISOString(),
    durationMin: input.durationMin,
    topic: input.topic,
  }))
  return Promise.resolve({
    created: entries.length,
    emailed: input.sendInvites ? entries.length : 0,
    notEmailed: 0,
    entries,
  })
}

/**
 * Clients under management — the practitioner's activated, live-linked clients.
 * The path keeps its historical `/credits` name; the legacy balance keys it
 * still returns are always zero and are deliberately not read.
 */
export function getCreditsSummary(): Promise<ClientsUnderManagementSummary> {
  if (USE_COACH_BACKEND) {
    return agentApi.get<Envelope<BeCredits>>("/v1/agents/coach/credits").then((r) => {
      const raw = r.data?.data?.clients_under_management
      return { clientsUnderManagement: typeof raw === "number" ? raw : null }
    })
  }
  return Promise.resolve({ clientsUnderManagement: ROSTER.length })
}

export function getClientUsage(): Promise<ClientUsageRow[]> {
  if (USE_COACH_BACKEND) {
    return agentApi
      .get<Envelope<BeUsage[]>>("/v1/agents/coach/clients/usage")
      .then((r) =>
        (r.data?.data ?? []).map((u) => ({
          clientName: u.name ?? u.clientId,
          sessions: Number(u.sessions ?? 0),
          creditsUsed: Number(u.creditsUsed ?? 0),
          lastActive: "",
        })),
      )
  }
  return Promise.resolve(
    ROSTER.map((c) => ({
      clientName: c.name,
      sessions: c.sessions,
      creditsUsed: c.sessions * 2,
      lastActive: "2026-07-15",
    })),
  )
}

// ── TDS A4: a practitioner sends a linked client's DISC or CliftonStrengths ──
//
// Two steps, both behind the server's client-access check: preview parses the
// file and saves nothing; confirm sends the reviewed rows to the client's
// account, HELD — they count for nothing until the client accepts them in
// Settings. 409 when the client has not linked an account, 403 without access
// to this client. Failures throw, so the dialog renders the server's reason.

/** True only where the coach backend is deployed; the import is offered only there. */
export const clientImportAvailable = USE_COACH_BACKEND

export async function previewClientAssessmentImport(
  clientId: string,
  framework: ClientImportFramework,
  file: File,
): Promise<ClientImportPreview> {
  const form = new FormData()
  form.append("framework", framework)
  form.append("file", file)
  const r = await agentApi.post<Envelope<ClientImportPreview>>(
    `/v1/agents/coach/clients/${encodeURIComponent(clientId)}/assessments/import/preview`,
    form,
    { headers: { "Content-Type": "multipart/form-data" } },
  )
  const d = r.data?.data
  return { framework: d?.framework ?? framework, filename: d?.filename ?? null, scores: d?.scores ?? [] }
}

export async function sendClientAssessmentImport(
  clientId: string,
  body: { framework: ClientImportFramework; scores: ClientImportScore[] },
): Promise<ClientImportSent> {
  const r = await agentApi.post<Envelope<ClientImportSent>>(
    `/v1/agents/coach/clients/${encodeURIComponent(clientId)}/assessments/import/confirm`,
    body,
  )
  const d = r.data?.data
  if (!d) throw new Error("The server did not confirm the send")
  return d
}

/**
 * PW-MEET-3: may the Schedule form offer to email calendar invites? True only
 * when the server says both of its gates are on for this practitioner. A 404
 * (an older deploy), any error, or fixture mode is "off", so the checkbox stays
 * disabled exactly as before. The create route re-checks before it sends.
 */
export function getSessionInvitesStatus(): Promise<{ enabled: boolean }> {
  if (!USE_COACH_BACKEND) return Promise.resolve({ enabled: false })
  return agentApi
    .get<Envelope<{ enabled?: boolean }>>("/v1/agents/coach/schedule/invites-status")
    .then((r) => ({ enabled: r.data?.data?.enabled === true }))
    .catch(() => ({ enabled: false }))
}

/**
 * PW-MEET-5: is the Schedule assistant switched on for this practitioner? The
 * server never answers 403 here; any failure is "off", so the page stays as it
 * was. Off where the coach backend is not deployed.
 */
export function getScheduleAssistantStatus(): Promise<{ enabled: boolean }> {
  if (!USE_COACH_BACKEND) return Promise.resolve({ enabled: false })
  return agentApi
    .get<Envelope<{ enabled?: boolean }>>("/v1/agents/coach/schedule-assistant/status")
    .then((r) => ({ enabled: r.data?.data?.enabled === true }))
    .catch(() => ({ enabled: false }))
}
