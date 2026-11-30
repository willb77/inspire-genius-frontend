import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  acceptInviteForMe,
  claimClientInvite,
  listInviteEmails,
  listInvitesForMe,
  sendInviteEmail,
  createClientInvite,
  listClientInvites,
  revokeClientInvite,
  rotateClientInvite,
} from "@/services/practitioner-invites/clientInvites.service"
import { clearStoredInvite } from "@/lib/practitionerInvite"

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
export function useClaimClientInvite() {
  return useMutation({
    mutationFn: async (token: string) => {
      try {
        return await claimClientInvite(token)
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

export function useAcceptInviteForMe() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => acceptInviteForMe(id),
    onSettled: () => qc.invalidateQueries({ queryKey: invitesForMeKey }),
  })
}
