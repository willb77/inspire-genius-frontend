import { useQuery } from "@tanstack/react-query"
import * as outcomes from "@/services/practitioner/outcomes.service"

/**
 * React Query hooks over the Outcomes report. `data === null` means the server
 * said 404, i.e. the feature is off for this practitioner: render nothing.
 * `error` is a real failure and must be shown.
 */
const KEYS = {
  client: (id: string) => ["practitioner", "outcomes", "client", id] as const,
  practice: ["practitioner", "outcomes", "practice"] as const,
}

export function useClientOutcomes(clientId: string | undefined) {
  return useQuery({
    queryKey: KEYS.client(clientId ?? ""),
    queryFn: () => outcomes.getClientOutcomes(clientId ?? ""),
    enabled: !!clientId,
    retry: false,
  })
}

export function usePracticeOutcomes() {
  return useQuery({ queryKey: KEYS.practice, queryFn: outcomes.getPracticeOutcomes, retry: false })
}
