import { useCallback, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  acceptInviteForMe,
  claimClientInvite,
  classifyInviteSendError,
  listInviteEmails,
  listInvitesForMe,
  sendInviteEmail,
  createClientInvite,
  getShareOnConnect,
  listClientInvites,
  revokeClientInvite,
  rotateClientInvite,
} from "@/services/practitioner-invites/clientInvites.service"
import { clearStoredInvite } from "@/lib/practitionerInvite"
import type { BulkInviteOutcome } from "@/types/practitioner-invites"

export const clientInvitesKey = ["practitioner", "client-invites"] as const

/** S5 — the practitioner's own invites, or `off` when the routes do not apply. */
export function useClientInvites() {
  return useQuery({
    queryKey: clientInvitesKey,
    queryFn: listClientInvites,
    staleTime: 30_000,
    retry: false,
  })
}

/** S4 — issue a link for one client. The result carries the one-time link. */
export function useCreateClientInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (clientId: string) => createClientInvite(clientId),
    onSettled: () => qc.invalidateQueries({ queryKey: clientInvitesKey }),
  })
}

export function useRevokeClientInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (inviteId: string) => revokeClientInvite(inviteId),
    onSettled: () => qc.invalidateQueries({ queryKey: clientInvitesKey }),
  })
}

/** S5 "Copy new link" — rotates; the old link stops working. */
export function useRotateClientInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (inviteId: string) => rotateClientInvite(inviteId),
    onSettled: () => qc.invalidateQueries({ queryKey: clientInvitesKey }),
  })
}

/**
 * S7 — the signed-in claim. Resolves to an outcome; never rejects. The stored
 * token is cleared when the claim settles, whatever it came to — inside the
 * mutation itself, so it happens even if the page unmounts mid-flight.
 */
export function useClaimClientInvite(shareAcknowledged = false) {
  return useMutation({
    mutationFn: async (token: string) => {
      try {
        return await claimClientInvite(token, shareAcknowledged)
      } finally {
        clearStoredInvite()
      }
    },
  })
}

// ── STUDIO-ACT P4 (PI-5): token-free invite email ────────────────────

export const inviteEmailsKey = ["practitioner", "client-invite-emails"] as const
export const invitesForMeKey = ["user", "practitioner-invites-for-me"] as const

/** The practitioner's invite emails in the last 24 hours, or `off`. */
export function useInviteEmails() {
  return useQuery({
    queryKey: inviteEmailsKey,
    queryFn: listInviteEmails,
    staleTime: 30_000,
    retry: false,
  })
}

/** Email one client. Refreshes the 24-hour read so the row shows "Already emailed today". */
export function useSendInviteEmail() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (clientId: string) => sendInviteEmail(clientId),
    onSettled: () => qc.invalidateQueries({ queryKey: inviteEmailsKey }),
  })
}

/**
 * Email several clients, strictly one after another through the existing send
 * service. Once the server reports the practitioner's daily bound, nothing
 * further is sent and every remaining client is reported `daily_limit`. A
 * failure of any other kind is recorded and the run continues. Refreshes the
 * roster and the invite reads when the run ends.
 */
export function useBulkSendInviteEmails() {
  const qc = useQueryClient()
  const [running, setRunning] = useState(false)
  const run = useCallback(
    async (clientIds: string[], onEach: (clientId: string, outcome: BulkInviteOutcome) => void) => {
      setRunning(true)
      try {
        let limited = false
        for (const id of clientIds) {
          if (limited) {
            onEach(id, "daily_limit")
            continue
          }
          let outcome: BulkInviteOutcome
          try {
            const res = await sendInviteEmail(id)
            outcome = res.outcome === "sent" ? "sent" : res.outcome === "already_sent" ? "already_sent" : "failed"
          } catch (err) {
            outcome = classifyInviteSendError(err)
          }
          if (outcome === "daily_limit") limited = true
          onEach(id, outcome)
        }
      } finally {
        setRunning(false)
        await Promise.all([
          qc.invalidateQueries({ queryKey: inviteEmailsKey }),
          qc.invalidateQueries({ queryKey: clientInvitesKey }),
          qc.invalidateQueries({ queryKey: ["practitioner", "clients"] }),
        ])
      }
    },
    [qc],
  )
  return { run, running }
}

/** The signed-in account's emailed invites (Settings). */
export function useInvitesForMe(enabled = true) {
  return useQuery({
    queryKey: invitesForMeKey,
    queryFn: listInvitesForMe,
    enabled,
    staleTime: 60_000,
    retry: false,
  })
}

/** `shareAcknowledged`: the card showed the P-C sharing disclosure before the click. */
export function useAcceptInviteForMe(shareAcknowledged = false) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => acceptInviteForMe(id, shareAcknowledged),
    onSettled: () => qc.invalidateQueries({ queryKey: invitesForMeKey }),
  })
}

// ── P-C: sharing on connect ───────────────────────────────────────────

export const shareOnConnectKey = ["user", "practitioner-share-on-connect"] as const

/**
 * Whether connecting to a practitioner shares goals, PRISM results and
 * assessments for this account. The service never rejects (a failure reads
 * as false), so `data` is only undefined while loading.
 */
export function useShareOnConnect(enabled = true) {
  return useQuery({
    queryKey: shareOnConnectKey,
    queryFn: getShareOnConnect,
    enabled,
    staleTime: 60_000,
    retry: false,
  })
}
