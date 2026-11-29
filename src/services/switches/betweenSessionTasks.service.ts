import axios from "axios"

import { getApi } from "@/lib/agentApi"

/**
 * G-1: whether between-session tasks are on for this tier: the server's own
 * decision (`between_session_tasks`, read by growth-service).
 *
 * A 404 is OFF: the frontend reaches staging-b on merge, before growth-service
 * carries this route (it arrives at the next promote). Not a security check;
 * every write is refused by the server while the switch is off. It only decides
 * whether the "Add task" form and the "Mark done" control are drawn.
 */
export async function getBetweenSessionTasksEnabled(): Promise<boolean> {
  try {
    const { data } = await getApi().get<{ status: boolean; data: { enabled?: unknown } }>(
      "/v1/growth/switches/between-session-tasks",
    )
    return data?.data?.enabled === true
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return false
    throw err
  }
}
