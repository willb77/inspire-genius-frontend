import { useQuery } from "@tanstack/react-query"
import { getHomeWorkspaceLayoutEnabled } from "@/services/switches/homeWorkspaceLayout.service"

export type HomeWorkspaceLayoutStatus = "loading" | "on" | "off"

/**
 * HOME-1 (Dec 2026 Home Workspace): the `home_workspace_layout` switch with
 * its settled/unsettled state kept apart, as `useHomeAboutYouPanelStatus` does.
 */
export function useHomeWorkspaceLayoutStatus(): HomeWorkspaceLayoutStatus {
  const q = useQuery({
    queryKey: ["switches", "home-workspace-layout"],
    queryFn: getHomeWorkspaceLayoutEnabled,
    staleTime: 5 * 60_000,
    retry: false,
  })
  if (q.isLoading) return "loading"
  return q.data === true ? "on" : "off"
}

/**
 * `true` only when the server says `home_workspace_layout` is on. Fails
 * closed: loading, an error (a 404 from an engine without the route) and
 * "off" all read as `false`, so Home renders exactly as before.
 */
export function useHomeWorkspaceLayoutEnabled(): boolean {
  return useHomeWorkspaceLayoutStatus() === "on"
}
