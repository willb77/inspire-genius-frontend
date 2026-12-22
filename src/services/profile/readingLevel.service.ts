import { agentApi } from "@/lib/agentApi"
import type { ReadingLevel, SaveReadingLevelIn } from "@/types/profile/readingLevel"

/**
 * Reading level — the signed-in person's own preference. The server takes the
 * owner from the token ("me" is a fixed path segment, never an id).
 */
const PATH = "/v1/agents/me/reading-level"
type Envelope<T> = { status: boolean; data: T }

export async function getReadingLevel(): Promise<ReadingLevel> {
  const { data } = await agentApi.get<Envelope<ReadingLevel>>(PATH)
  return data.data
}

/** `level: null` resets to the default. */
export async function saveReadingLevel(body: SaveReadingLevelIn): Promise<ReadingLevel> {
  const { data } = await agentApi.put<Envelope<ReadingLevel>>(PATH, body)
  return data.data
}
