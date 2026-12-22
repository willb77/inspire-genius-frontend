/**
 * @jest-environment jsdom
 */
import { renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useManagerTeamPrismSummary } from "../useManagerTeam"
import { getManagerTeamPrismAssessments } from "@/services/manager/manager.service"

jest.mock("@/services/manager/manager.service", () => ({
  getManagerTeamPrismAssessments: jest.fn(),
}))

const mockGet = getManagerTeamPrismAssessments as jest.Mock

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe("useManagerTeamPrismSummary", () => {
  it("unwraps the envelope", async () => {
    mockGet.mockResolvedValue({ data: { data: { total: 1 } } })
    const { result } = renderHook(() => useManagerTeamPrismSummary(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ total: 1 })
  })

  it("surfaces a failed call as an error, not as data", async () => {
    mockGet.mockRejectedValue(new Error("nope"))
    const { result } = renderHook(() => useManagerTeamPrismSummary(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toBeUndefined()
  })

  it("a missing body resolves to null so the panel can say it is unreadable", async () => {
    mockGet.mockResolvedValue({ data: {} })
    const { result } = renderHook(() => useManagerTeamPrismSummary(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })
})
