import { useQuery } from "@tanstack/react-query"
import { getSessionInvitesStatus } from "@/services/practitioner/coachClient.service"

/** PW-MEET-3: whether the Schedule form may offer "email a calendar invite". Off until the server says on. */
export function useSessionInvitesStatus() {
  return useQuery({
    queryKey: ["practitioner", "session-invites-status"] as const,
    queryFn: getSessionInvitesStatus,
    staleTime: 60_000,
    retry: false,
  })
}
