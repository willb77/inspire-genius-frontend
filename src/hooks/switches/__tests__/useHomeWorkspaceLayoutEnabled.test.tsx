import { renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import {
  useHomeWorkspaceLayoutEnabled,
  useHomeWorkspaceLayoutStatus,
} from "@/hooks/switches/useHomeWorkspaceLayoutEnabled"
import { getHomeWorkspaceLayoutEnabled } from "@/services/switches/homeWorkspaceLayout.service"

jest.mock("@/services/switches/homeWorkspaceLayout.service", () => ({
  getHomeWorkspaceLayoutEnabled: jest.fn(),
}))
const fetchSwitch = getHomeWorkspaceLayoutEnabled as jest.Mock

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
)

describe("useHomeWorkspaceLayoutEnabled (HOME-1, Dec 2026)", () => {
  it("is false while loading and true once the server says on", async () => {
    fetchSwitch.mockResolvedValueOnce(true)
    const { result } = renderHook(() => useHomeWorkspaceLayoutEnabled(), { wrapper })
    expect(result.current).toBe(false)
    await waitFor(() => expect(result.current).toBe(true))
  })

  it("stays false when the server says off", async () => {
    fetchSwitch.mockResolvedValueOnce(false)
    const { result } = renderHook(() => useHomeWorkspaceLayoutEnabled(), { wrapper })
    await waitFor(() => expect(fetchSwitch).toHaveBeenCalled())
    expect(result.current).toBe(false)
  })

  it("reads an error (a 404 from an engine without the route) as off", async () => {
    fetchSwitch.mockRejectedValueOnce(new Error("404"))
    const { result } = renderHook(() => useHomeWorkspaceLayoutStatus(), { wrapper })
    expect(result.current).toBe("loading")
    await waitFor(() => expect(result.current).toBe("off"))
  })
})
