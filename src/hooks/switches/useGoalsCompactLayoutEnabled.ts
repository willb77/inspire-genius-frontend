import { useQuery } from "@tanstack/react-query"
import { getGoalsCompactLayoutEnabled } from "@/services/switches/goalsCompactLayout.service"

export type GoalsCompactLayoutStatus = "loading" | "on" | "off"

/**
 * GS-SW (Dec 2026 Goals consolidation): the `goals_compact_layout` switch with
 * its settled/unsettled state kept apart, as `useHomeWorkspaceLayoutStatus` does.
 */
export function useGoalsCompactLayoutStatus(enabled = true): GoalsCompactLayoutStatus {
  // `enabled: false` sends no request; a disabled query is not loading in TanStack v5, so it reads "off".
  const q = useQuery({
    queryKey: ["switches", "goals-compact-layout"],
    queryFn: getGoalsCompactLayoutEnabled,
    staleTime: 5 * 60_000,
    retry: false,
    enabled,
  })
  if (!enabled) return "off"
  if (q.isLoading) return "loading"
  return q.data === true ? "on" : "off"
}

/**
 * `true` only when the server says `goals_compact_layout` is on. Fails
 * closed: loading, an error (a 404 from an engine without the route) and
 * "off" all read as `false`, so every page renders exactly as before.
 */
export function useGoalsCompactLayoutEnabled(): boolean {
  return useGoalsCompactLayoutStatus() === "on"
}
