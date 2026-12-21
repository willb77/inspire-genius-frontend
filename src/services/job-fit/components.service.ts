import { agentApi } from "@/lib/agentApi"
import type {
  ComponentsJobIn,
  FitComponentsResponse,
  GoalsWiring,
} from "@/types/job-fit/components"

/**
 * Feeds Phase 2 — agent engine, enveloped (`{status, data}`). The fit score sent
 * here is the one blueprint-service already showed the person; the engine only
 * reads it to compose the composite and never changes it.
 */
/** The server rejects a request carrying more than this many roles (`max_length=50`). */
export const COMPONENTS_BATCH_SIZE = 50

/** Split `items` into consecutive chunks of at most `size`. */
export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/**
 * CF-5: ask in batches of at most 50 roles and merge the answers, so a 51st
 * role no longer fails the whole request (and drops the Overall column). One
 * batch is exactly the request it always was. If any batch fails, the call
 * fails: a half-merged answer would look like roles the server chose to skip.
 */
export async function getFitComponents(jobs: ComponentsJobIn[]): Promise<FitComponentsResponse> {
  const batches = chunk(jobs, COMPONENTS_BATCH_SIZE)
  const results = await Promise.all(
    batches.map(async (batch) => {
      const { data } = await agentApi.post<{ status: boolean; data: FitComponentsResponse }>(
        "/v1/agents/job-fit/components",
        { jobs: batch },
      )
      return data.data
    }),
  )
  const [first, ...rest] = results
  if (!first) {
    // Nothing to ask about: keep the old shape of "one request" for an empty list.
    const { data } = await agentApi.post<{ status: boolean; data: FitComponentsResponse }>(
      "/v1/agents/job-fit/components",
      { jobs: [] },
    )
    return data.data
  }
  return rest.reduce<FitComponentsResponse>(
    (acc, r) => ({ ...acc, jobs: { ...acc.jobs, ...r.jobs } }),
    first,
  )
}

/** Goals Studio Overview — "Your goals and your wiring". */
export async function getGoalsWiring(): Promise<GoalsWiring> {
  const { data } = await agentApi.get<{ status: boolean; data: GoalsWiring }>(
    "/v1/agents/goals/wiring",
  )
  return data.data
}
