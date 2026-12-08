import { agentApi } from "@/lib/agentApi"
import type { RedeemResult } from "@/types/practitioner-registry"

/**
 * A signed-in client enters their practitioner's code (Practitioner Programme PC-1c).
 *
 * Calls `agentApi` — the route lives on the agent-engine under
 * `/v1/agents/{proxy+}`. An unknown code and a deactivated practitioner's code
 * come back as the same 404; the response on success is the practitioner's
 * name and nothing else.
 */
export async function redeemPractitionerCode(code: string, shareAcknowledged = false): Promise<RedeemResult> {
  // P-C: `shareAcknowledged` only when the card showed the sharing disclosure.
  const { data } = await agentApi.post<{ status: boolean; data: RedeemResult }>(
    "/v1/agents/practitioner-registry/redeem",
    shareAcknowledged ? { code, shareAcknowledged: true } : { code },
  )
  return data.data
}
