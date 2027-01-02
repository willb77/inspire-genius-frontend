import { api } from "@/lib/axios"
import type {
  BulkUserRecord,
  BulkImportResponse,
  BulkImportStatusResponse,
  SendBulkInvitationsPayload,
  SendBulkResponse,
  InvitationStatusResponse,
} from "@/types/bulk-import"

export async function bulkImportUsers(records: BulkUserRecord[]) {
  // N-2: a date of birth is recorded through the agent engine's roster-ages
  // route, never sent to the import (which has no use for it).
  const users = records.map((record) => {
    const rest = { ...record }
    delete rest.date_of_birth
    return rest
  })
  const res = await api.post<BulkImportResponse>("/api/v1/users/bulk-import", {
    users,
  })
  return res.data
}

export async function getBulkImportStatus(batchId: string) {
  const res = await api.get<BulkImportStatusResponse>(
    `/api/v1/users/bulk-import/${batchId}`,
  )
  return res.data
}

export async function sendBulkInvitations(payload: SendBulkInvitationsPayload) {
  const res = await api.post<SendBulkResponse>(
    "/api/v1/invitations/send-bulk",
    payload,
  )
  return res.data
}

export async function getInvitationStatus(batchId: string) {
  const res = await api.get<InvitationStatusResponse>(
    `/api/v1/invitations/status/${batchId}`,
  )
  return res.data
}

export async function resendInvitation(inviteId: string) {
  const res = await api.post(`/api/v1/invitations/resend/${inviteId}`)
  return res.data
}

/**
 * Whether the CALLER may use bulk import (user-service
 * `GET /api/v1/users/bulk-import/access`). A presentation hint only: the import
 * route re-checks everything itself. A manager reads `enabled: true` only when
 * their organisation has been switched on for team import.
 */
export type BulkImportAccess = { enabled: boolean; scope: "platform" | "organization" | null }

export async function getBulkImportAccess() {
  const res = await api.get<BulkImportAccess>("/api/v1/users/bulk-import/access")
  return res.data
}
