import { getApi } from "@/lib/agentApi"
import type { VerticalApiResponse } from "@/verticals/core"
import type { PortraitAnswer, SelfPortrait } from "@/types/lumen"

/**
 * Stage 2 — the journey's own door onto the Self-Portrait.
 *
 * The SAME composer and narrator Lumen uses, mounted on the `direction-setting`
 * router (monolith PR #2327), so the page is gated on the entitlement every
 * account has by default instead of on `lumen`. `PortraitPage` used to call the
 * Lumen routes, which 403 an account without `lumen`: the page errored and
 * stage 2 never completed (GS-0, 2026-12-05).
 *
 * Agent Engine, so `getApi()` — never the monolith `api`. Self-only: there is no
 * subject in the path; the server reads the caller from the token.
 */
const PREFIX = "/v1/agents/direction-setting"

/** GET /v1/agents/direction-setting/portrait — the composed behavioral portrait. */
export async function getDirectionPortrait() {
  const { data } = await getApi().get<VerticalApiResponse<SelfPortrait>>(`${PREFIX}/portrait`)
  return data
}

/**
 * POST /v1/agents/direction-setting/portrait/ask — narrate the portrait, or
 * answer a question about it. Omit `question` for the description.
 */
export async function askDirectionPortrait(question?: string) {
  const { data } = await getApi().post<VerticalApiResponse<PortraitAnswer>>(
    `${PREFIX}/portrait/ask`,
    { question: question?.trim() || null }
  )
  return data
}
