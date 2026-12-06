import { isAxiosError } from "axios"
import { getApi } from "@/lib/agentApi"
import { askSelfPortrait, getSelfPortrait } from "@/services/lumen/selfPortrait.service"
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
 *
 * ## The fallback, and why it is only a 404
 *
 * The frontend deploys to dev AND stable on every merge, but the engine routes
 * reach a tier only on that tier's own promote. Where the new route is absent
 * (stable, until #2327 is promoted) the engine answers 404, and this page would
 * break for everyone — including accounts with `lumen`, for whom the Lumen route
 * it used to call works. So on a 404, and only a 404, we call today's Lumen
 * route. A 401 or 403 is an answer from a route that EXISTS (not signed in; no
 * entitlement) and must stay an error: falling back there would hide a real
 * refusal behind a second request. Network errors and 5xx stay errors too.
 * Once #2327 is on every tier the fallback is dead code and can be deleted.
 */
function routeAbsent(err: unknown): boolean {
  return isAxiosError(err) && err.response?.status === 404
}
const PREFIX = "/v1/agents/direction-setting"

/** GET /v1/agents/direction-setting/portrait — the composed behavioral portrait. */
export async function getDirectionPortrait() {
  try {
    const { data } = await getApi().get<VerticalApiResponse<SelfPortrait>>(`${PREFIX}/portrait`)
    return data
  } catch (err) {
    if (!routeAbsent(err)) throw err
    return getSelfPortrait("me")
  }
}

/**
 * POST /v1/agents/direction-setting/portrait/ask — narrate the portrait, or
 * answer a question about it. Omit `question` for the description.
 */
export async function askDirectionPortrait(question?: string) {
  try {
    const { data } = await getApi().post<VerticalApiResponse<PortraitAnswer>>(
      `${PREFIX}/portrait/ask`,
      { question: question?.trim() || null }
    )
    return data
  } catch (err) {
    if (!routeAbsent(err)) throw err
    return askSelfPortrait(question)
  }
}
