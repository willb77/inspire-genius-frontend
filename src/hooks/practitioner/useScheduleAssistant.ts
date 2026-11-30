import { useQuery } from "@tanstack/react-query"
import { getScheduleAssistantStatus } from "@/services/practitioner/coachClient.service"

/** PW-MEET-5: whether the Schedule assistant panel may render. Server state, never cached long. */
export function useScheduleAssistantStatus() {
  return useQuery({
    queryKey: ["practitioner", "schedule-assistant-status"] as const,
    queryFn: getScheduleAssistantStatus,
    staleTime: 60_000,
    retry: false,
  })
}
