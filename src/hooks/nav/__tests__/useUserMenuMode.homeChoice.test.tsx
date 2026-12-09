/**
 * @jest-environment jsdom
 *
 * HS-5 — a stored "today" choice (left by the removed toggle) is inert, so the
 * sidebar matches the Workspace Home the page now always shows. Guards:
 *   1. switch on + default choice: workspace menu (HOME-6, unchanged).
 *   2. switch on + stored "today": STILL the workspace menu (choice inert).
 *   3. switch off + any choice: classic — the choice cannot turn the layout on.
 *   4. loading stays loading whatever the choice (no flash of either menu).
 *   5. every role but `user`: classic, with the switch on and the choice either way.
 */
import { act, renderHook } from "@testing-library/react"

const mockStatus = jest.fn((): "loading" | "on" | "off" => "off")
jest.mock("@/hooks/switches/useHomeWorkspaceLayoutEnabled", () => ({
  useHomeWorkspaceLayoutStatus: () => mockStatus(),
}))

import { useUserMenuMode } from "@/hooks/nav/useUserMenu"
import { setHomeChoice } from "@/pages/user/home/homeChoice"

beforeEach(() => {
  localStorage.clear()
  setHomeChoice("new")
  mockStatus.mockReset()
  mockStatus.mockReturnValue("off")
})

describe("useUserMenuMode × home choice (HOME-9)", () => {
  it("on + default: the workspace menu", () => {
    mockStatus.mockReturnValue("on")
    expect(renderHook(() => useUserMenuMode("user")).result.current).toBe("workspace")
  })

  it("on + stored 'today': still the workspace menu, and a live change does not move it", () => {
    mockStatus.mockReturnValue("on")
    setHomeChoice("today")
    const { result } = renderHook(() => useUserMenuMode("user"))
    expect(result.current).toBe("workspace")
    act(() => setHomeChoice("new"))
    expect(result.current).toBe("workspace")
  })

  it("off: classic whatever the choice (the choice cannot turn the layout on)", () => {
    expect(renderHook(() => useUserMenuMode("user")).result.current).toBe("classic")
    setHomeChoice("today")
    expect(renderHook(() => useUserMenuMode("user")).result.current).toBe("classic")
    setHomeChoice("new")
    expect(renderHook(() => useUserMenuMode("user")).result.current).toBe("classic")
  })

  it("loading: loading whatever the choice", () => {
    mockStatus.mockReturnValue("loading")
    expect(renderHook(() => useUserMenuMode("user")).result.current).toBe("loading")
    setHomeChoice("today")
    expect(renderHook(() => useUserMenuMode("user")).result.current).toBe("loading")
  })

  it.each(["manager", "company-admin", "practitioner", "distributor", "super-admin", undefined])(
    "role %s: always classic",
    (role) => {
      mockStatus.mockReturnValue("on")
      expect(renderHook(() => useUserMenuMode(role)).result.current).toBe("classic")
      setHomeChoice("today")
      expect(renderHook(() => useUserMenuMode(role)).result.current).toBe("classic")
    },
  )
})
