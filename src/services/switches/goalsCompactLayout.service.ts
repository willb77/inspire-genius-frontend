import { agentApi } from "@/lib/agentApi"

/**
 * GS-SW (Dec 2026 Goals consolidation): whether Goals Studio and Direction
 * Setting show the compact layout on this tier (agent-engine `goals_compact_layout`, default off, no
 * row on any tier until one is written). Same shape as the
 * `home_about_you_panel` route. Not a security check: everything the layout
 * offers is already reachable today.
 */
export async function getGoalsCompactLayoutEnabled(): Promise<boolean> {
  const { data } = await agentApi.get<{ status: boolean; data: { enabled?: unknown } }>(
    "/v1/agents/switches/goals-compact-layout",
  )
  return data?.data?.enabled === true
}
