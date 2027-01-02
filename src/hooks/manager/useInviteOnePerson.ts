import { useMutation } from "@tanstack/react-query"
import type { AxiosError } from "axios"
import { toast } from "sonner"
import {
  inviteUser,
  type InviteUserData,
  type InviteUserPayload,
} from "@/services/super-admin/user-management/user-management.service"

type ServerError = { detail?: string; message?: string }

/** The server's own sentence for a refusal, else the transport's. */
export function inviteErrorMessage(error: AxiosError<ServerError>): string {
  const body = error.response?.data
  return body?.detail || body?.message || error.message
}

/**
 * A manager adds ONE person. The server decides everything that matters: it
 * forces role `user` and the manager's own organisation, and refuses a demo
 * account or another organisation (auth-service `/v1/admin/invite-user`, behind
 * the per-organisation `manager_team_import` switch). The payload carries only
 * what the form collected plus the manager's own email as the reporting line.
 */
export function useInviteOnePerson() {
  return useMutation<InviteUserData | undefined, AxiosError<ServerError>, InviteUserPayload>({
    mutationFn: async (payload) => (await inviteUser(payload)).data,
    onSuccess: (_data, payload) => {
      toast.success(`Invitation sent to ${payload.email}`)
    },
  })
}
