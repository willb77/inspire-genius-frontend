import { useQuery } from "@tanstack/react-query"

import { getBetweenSessionTasksEnabled } from "@/services/switches/betweenSessionTasks.service"

export const betweenSessionTasksSwitchKey = ["switches", "between-session-tasks"] as const

/**
 * G-1: `true` only when the server says between-session tasks are on. Off, a
 * 404 (route not deployed on this tier), loading and an error all read `false`,
 * so nothing new is drawn. Pass `enabled = false` to make no request at all.
 */
export function useBetweenSessionTasksEnabled(enabled = true): boolean {
  const q = useQuery({
    queryKey: betweenSessionTasksSwitchKey,
    queryFn: getBetweenSessionTasksEnabled,
    staleTime: 5 * 60_000,
    retry: false,
    enabled,
  })
  return enabled && q.data === true
}
