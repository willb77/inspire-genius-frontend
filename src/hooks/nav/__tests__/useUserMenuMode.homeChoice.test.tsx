/**
 * @jest-environment jsdom
 *
 * HOME-9 — the `user` menu follows the person's New Home / Today's Home choice,
 * so the page and the sidebar never disagree. Guards, each mutation-tested:
 *   1. switch on + default choice: workspace menu (HOME-6, unchanged).
 *   2. switch on + chose today's Home: today's (classic) menu.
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

  it("on + chose today's Home: today's menu, and it follows a live change", () => {
    mockStatus.mockReturnValue("on")
    const { result } = renderHook(() => useUserMenuMode("user"))
    expect(result.current).toBe("workspace")
    act(() => setHomeChoice("today"))
    expect(result.current).toBe("classic")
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
