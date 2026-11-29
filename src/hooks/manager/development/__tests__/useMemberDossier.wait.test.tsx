/**
 * WALK-4: a dossier that stays "computing" used to spin for as long as the tab
 * was open. The UI now stops waiting after DOSSIER_MAX_WAIT_MS and says so.
 */
import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"

const getMemberDossier = jest.fn()
jest.mock("@/services/manager/development/growthService", () => ({
  getMemberDossier: (...a: unknown[]) => getMemberDossier(...a),
  recomputeDossier: jest.fn(),
}))

import {
  DOSSIER_MAX_WAIT_MS,
  DossierWaitTimeoutError,
  resetDossierWait,
  useMemberDossier,
} from "../useMemberDossier"

let qc: QueryClient
function wrapper() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}
const computing = { status: 202, data: { success: true, status: "computing", jobId: "j" } }

let offset = 0
const realNow = Date.now.bind(Date)
beforeEach(() => {
  jest.clearAllMocks()
  offset = 0
  jest.spyOn(Date, "now").mockImplementation(() => realNow() + offset)
  resetDossierWait("m-wait")
})
afterEach(() => jest.restoreAllMocks())

it("keeps polling while inside the wait window", async () => {
  getMemberDossier.mockResolvedValue(computing)
  const { result } = renderHook(() => useMemberDossier("m-wait"), { wrapper: wrapper() })
  await waitFor(() => expect(result.current.data).toBeNull())
  offset += DOSSIER_MAX_WAIT_MS - 1000
  await act(async () => { await qc.invalidateQueries() })
  await waitFor(() => expect(result.current.isError).toBe(false))
  expect(result.current.data).toBeNull()
})

const queryState = () => qc.getQueryCache().getAll()[0].state

it("gives up past the wait window with a retryable error", async () => {
  getMemberDossier.mockResolvedValue(computing)
  const { result } = renderHook(() => useMemberDossier("m-wait"), { wrapper: wrapper() })
  await waitFor(() => expect(result.current.data).toBeNull())
  offset += DOSSIER_MAX_WAIT_MS + 1000
  await act(async () => { await qc.invalidateQueries() })
  expect(queryState().status).toBe("error")
  expect(queryState().error).toBeInstanceOf(DossierWaitTimeoutError)
  // a retry opens a fresh window rather than failing instantly again
  await act(async () => { await qc.invalidateQueries() })
  expect(queryState().status).toBe("success")
  expect(queryState().data).toBeNull()
})

it("a ready dossier clears the window", async () => {
  getMemberDossier.mockResolvedValueOnce(computing)
  getMemberDossier.mockResolvedValue({ status: 200, data: { data: { memberId: "m-wait" } } })
  const { result } = renderHook(() => useMemberDossier("m-wait"), { wrapper: wrapper() })
  await waitFor(() => expect(result.current.data).toBeNull())
  offset += DOSSIER_MAX_WAIT_MS + 1000
  await act(async () => { await qc.invalidateQueries() })
  await waitFor(() => expect(result.current.data).toEqual({ memberId: "m-wait" }))
})
