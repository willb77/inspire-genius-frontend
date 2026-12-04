import { agentApi } from "@/lib/agentApi"

/**
 * HOME-1 (Dec 2026 Home Workspace): whether Home shows the Home Workspace
 * layout on this tier (agent-engine `home_workspace_layout`, default off, no
 * row on any tier until one is written). Same shape as the
 * `home_about_you_panel` route. Not a security check: everything the layout
 * offers is already reachable from Home today.
 */
export async function getHomeWorkspaceLayoutEnabled(): Promise<boolean> {
  const { data } = await agentApi.get<{ status: boolean; data: { enabled?: unknown } }>(
    "/v1/agents/switches/home-workspace-layout",
  )
  return data?.data?.enabled === true
}
