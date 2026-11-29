// Practitioner Outcomes report (G-2): raw calls to growth-service.
//
// Both routes are behind a server-side switch. While it is off (or does not
// apply to this practitioner's organisation) the server answers 404, and that
// is read here as "feature off": the functions resolve to `null` and the pages
// render nothing new. Any other failure throws, so the UI can say it failed
// instead of showing an empty card.

import axios from "axios"
import { getApi } from "@/lib/agentApi"
import type { BaseApiResponse } from "@/types/api"
import type { ClientOutcomes, PracticeOutcomes } from "@/types/practitioner/outcomes"

const BASE = "/v1/growth/practitioner"

function offOn404<T>(err: unknown): T | null {
  if (axios.isAxiosError(err) && err.response?.status === 404) return null
  throw err
}

export async function getClientOutcomes(clientId: string): Promise<ClientOutcomes | null> {
  try {
    const res = await getApi().get<BaseApiResponse<ClientOutcomes>>(
      `${BASE}/clients/${encodeURIComponent(clientId)}/outcomes`,
    )
    const data = res.data?.data
    if (!data) throw new Error("The Outcomes response had no data")
    return data
  } catch (err) {
    return offOn404<ClientOutcomes>(err)
  }
}

export async function getPracticeOutcomes(): Promise<PracticeOutcomes | null> {
  try {
    const res = await getApi().get<BaseApiResponse<PracticeOutcomes>>(`${BASE}/outcomes`)
    const data = res.data?.data
    if (!data) throw new Error("The Outcomes response had no data")
    return data
  } catch (err) {
    return offOn404<PracticeOutcomes>(err)
  }
}
