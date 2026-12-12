// PI-4 — practitioner client invite links (S4–S7).
//
// Shapes of `/v1/agents/practitioner-registry/invites*` on the agent engine
// (PI-3a, `app/practitioner_registry/redeem.py` + `client_invites.py`). The
// server never returns a token after create/rotate, and never its hash.

export type ClientInviteStatus =
  | "pending"
  | "claimed"
  | "claimed_by_other"
  | "expired"
  | "revoked"

export type ClientInvite = {
  id: string
  clientId: string
  email: string | null
  status: ClientInviteStatus
  createdAt: string | null
  expiresAt: string | null
  claimedAt: string | null
  /** D1: the claiming account's email, only for status "claimed". */
  claimedEmail: string | null
  revokedAt: string | null
  rotatedFrom: string | null
}

/**
 * The list read. "off" means the invite routes do not apply to this
 * practitioner (the server answers its plain 404, or 403 while the programme
 * switch is off) — the page then shows nothing new.
 */
export type ClientInvitesState =
  | { state: "live"; invites: ClientInvite[] }
  | { state: "off" }

/** Create / rotate: the invite plus the ONE-TIME path `/signup#invite=<token>`. */
export type IssuedClientInvite = {
  invite: ClientInvite
  invitePath: string
}

/** What the signed-in claim came to (S7). Every token failure is "not_valid". */
export type ClaimOutcome =
  | { outcome: "claimed"; practitionerName: string }
  | { outcome: "not_valid" }
  | { outcome: "too_many" }
  | { outcome: "own_invite" }
  | { outcome: "error" }

// STUDIO-ACT P4 (PI-5) — token-free invite email (`/invites/email`, `/invites/for-me*`).
// The server never returns the client's address in any of these.

export type InviteEmailStatus = "pending" | "sent" | "failed"
export type InviteEmailInApp = "written" | "no_account" | "failed" | null

export type InviteEmailRecord = {
  id: string
  clientId: string
  status: InviteEmailStatus
  inApp: InviteEmailInApp
  createdAt: string | null
  sentAt: string | null
}

/** The last-24-hours read. "off" while the email switch does not apply. */
export type InviteEmailsState =
  | { state: "live"; emails: InviteEmailRecord[] }
  | { state: "off" }

/** One send. `already_sent` means an email went to this client in the last 24 hours. */
export type InviteEmailResult = {
  outcome: "sent" | "failed" | "already_sent"
  inApp?: InviteEmailInApp
  email: InviteEmailRecord | null
}

/** An emailed invite addressed to the signed-in account's own email. */
export type InviteForMe = {
  id: string
  practitionerName: string
  sentAt: string | null
}

export type InvitesForMeState = { enabled: boolean; invites: InviteForMe[] }

/** P-C: connecting shares goals, PRISM results and assessments (`GET /share-on-connect`). */
export type ShareOnConnectState = { shareOnConnect: boolean }

/**
 * One client's result in a bulk email send. `connected`, `no_email` and
 * `client_max` are the server's own refusals (409, 422, 429 for the per-client
 * cap); `daily_limit` is the practitioner's 24-hour bound (429), after which
 * the rest of the run is not attempted.
 */
export type BulkInviteOutcome =
  | "sent"
  | "already_sent"
  | "no_email"
  | "connected"
  | "client_max"
  | "failed"
  | "daily_limit"
