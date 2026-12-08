import axios from "axios"
import { agentApi } from "@/lib/agentApi"
import type {
  ClaimOutcome,
  ClientInvite,
  ClientInvitesState,
  BulkInviteOutcome,
  InviteEmailResult,
  InviteEmailRecord,
  InviteEmailsState,
  InvitesForMeState,
  IssuedClientInvite,
  ShareOnConnectState,
} from "@/types/practitioner-invites"

/**
 * PI-4 — client invite links (PI-3a routes on the agent engine).
 *
 * `agentApi`, because the routes live under `/v1/agents/{proxy+}`. The server
 * keys every practitioner read and write on the verified token; nothing
 * identifying the practitioner is sent.
 */
export const INVITES_PATH = "/v1/agents/practitioner-registry/invites"
export const CLAIM_PATH = `${INVITES_PATH}/claim`
export const INVITE_EMAIL_PATH = `${INVITES_PATH}/email`
export const FOR_ME_PATH = `${INVITES_PATH}/for-me`

type Envelope<T> = { status?: boolean; data: T }

function statusOf(err: unknown): number | undefined {
  return axios.isAxiosError(err) ? err.response?.status : undefined
}

/**
 * The caller's own invites. 404 (the invite switch does not apply to this
 * practitioner — FastAPI's own "Not Found") and 403 (programme off) are
 * expected answers and come back as `off`; anything else throws so the page
 * can say "could not load" rather than pretend there are none.
 */
export async function listClientInvites(): Promise<ClientInvitesState> {
  try {
    const { data } = await agentApi.get<Envelope<{ invites: ClientInvite[] }>>(INVITES_PATH)
    return { state: "live", invites: data.data?.invites ?? [] }
  } catch (err) {
    const status = statusOf(err)
    if (status === 404 || status === 403) return { state: "off" }
    throw err
  }
}

/** Issue a link for one of the caller's own clients. The token is in `invitePath`, once. */
export async function createClientInvite(clientId: string): Promise<IssuedClientInvite> {
  const { data } = await agentApi.post<Envelope<IssuedClientInvite>>(INVITES_PATH, { clientId })
  return data.data
}

export async function revokeClientInvite(inviteId: string): Promise<ClientInvite> {
  const { data } = await agentApi.post<Envelope<{ invite: ClientInvite }>>(
    `${INVITES_PATH}/${encodeURIComponent(inviteId)}/revoke`,
  )
  return data.data.invite
}

/** A new link for the same client; the old one stops working. Token in `invitePath`, once. */
export async function rotateClientInvite(inviteId: string): Promise<IssuedClientInvite> {
  const { data } = await agentApi.post<Envelope<IssuedClientInvite>>(
    `${INVITES_PATH}/${encodeURIComponent(inviteId)}/rotate`,
  )
  return data.data
}

/**
 * S7 — present the stored token, signed in. The token travels in the BODY
 * (never a query string: the engine's access log records query strings).
 *
 * Never throws: every answer is an outcome, so the page can always say what
 * happened and the caller can always clear the token. Every token failure is
 * the server's one neutral 404 → `not_valid`.
 */
export async function claimClientInvite(token: string, shareAcknowledged = false): Promise<ClaimOutcome> {
  try {
    const { data } = await agentApi.post<Envelope<{ practitionerName?: string }>>(
      CLAIM_PATH,
      shareAcknowledged ? { token, shareAcknowledged: true } : { token },
    )
    return {
      outcome: "claimed",
      practitionerName: data.data?.practitionerName || "your practitioner",
    }
  } catch (err) {
    const status = statusOf(err)
    if (status === 404) return { outcome: "not_valid" }
    if (status === 429) return { outcome: "too_many" }
    if (status === 422) return { outcome: "own_invite" }
    return { outcome: "error" }
  }
}

/** A server `detail` string for a toast, never "[object Object]". */
export function inviteErrorMessage(err: unknown): string | undefined {
  if (!axios.isAxiosError(err)) return undefined
  const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail
  return typeof detail === "string" ? detail : undefined
}

// ── STUDIO-ACT P4 (PI-5): token-free invite email ────────────────────

/**
 * The caller's own invite emails in the last 24 hours. 404 (the email switch
 * does not apply) and 403 (programme off) come back as `off`, so the Email
 * invite action is simply not offered.
 */
export async function listInviteEmails(): Promise<InviteEmailsState> {
  try {
    const { data } = await agentApi.get<Envelope<{ emails: InviteEmailRecord[] }>>(INVITE_EMAIL_PATH)
    return { state: "live", emails: data.data?.emails ?? [] }
  } catch (err) {
    const status = statusOf(err)
    if (status === 404 || status === 403) return { state: "off" }
    throw err
  }
}

/** Email ONE of the caller's own unlinked clients. The email carries no link secret. */
export async function sendInviteEmail(clientId: string): Promise<InviteEmailResult> {
  const { data } = await agentApi.post<Envelope<InviteEmailResult>>(INVITE_EMAIL_PATH, { clientId })
  return data.data
}

/** Emailed invites addressed to the signed-in account's own (verified) email. */
export async function listInvitesForMe(): Promise<InvitesForMeState> {
  const { data } = await agentApi.get<Envelope<InvitesForMeState>>(FOR_ME_PATH)
  return { enabled: Boolean(data.data?.enabled), invites: data.data?.invites ?? [] }
}

export async function acceptInviteForMe(
  id: string,
  shareAcknowledged = false,
): Promise<{ practitionerName: string }> {
  const path = `${FOR_ME_PATH}/${encodeURIComponent(id)}/accept`
  // Without the acknowledgement the call is exactly today's (no body).
  const { data } = shareAcknowledged
    ? await agentApi.post<Envelope<{ practitionerName?: string }>>(path, { shareAcknowledged: true })
    : await agentApi.post<Envelope<{ practitionerName?: string }>>(path)
  return { practitionerName: data.data?.practitionerName || "your practitioner" }
}

// ── P-C: sharing on connect ───────────────────────────────────────────

export const SHARE_ON_CONNECT_PATH = "/v1/agents/practitioner-registry/share-on-connect"

/**
 * Whether connecting to a practitioner now shares goals, PRISM results and
 * assessments with them, for the signed-in account. The cards show the
 * disclosure BEFORE the click only when this is true, and only then send
 * `shareAcknowledged` — without it the server shares nothing. Any failure
 * reads as false: today's copy, and nothing shared.
 */
export async function getShareOnConnect(): Promise<ShareOnConnectState> {
  try {
    const { data } = await agentApi.get<Envelope<Partial<ShareOnConnectState>>>(SHARE_ON_CONNECT_PATH)
    return { shareOnConnect: data.data?.shareOnConnect === true }
  } catch {
    return { shareOnConnect: false }
  }
}

/**
 * Read a failed send as a bulk outcome. The engine answers 409 for an
 * already-connected client, 422 for no address, and 429 for BOTH the
 * per-client cap and the practitioner's daily bound, told apart only by the
 * `detail` text. An unrecognised 429 is treated as the daily bound: stopping
 * the run is the conservative reading.
 */
export function classifyInviteSendError(err: unknown): BulkInviteOutcome {
  const status = statusOf(err)
  if (status === 409) return "connected"
  if (status === 422) return "no_email"
  if (status === 429) {
    const detail = inviteErrorMessage(err) ?? ""
    return /already been emailed/i.test(detail) ? "client_max" : "daily_limit"
  }
  return "failed"
}
