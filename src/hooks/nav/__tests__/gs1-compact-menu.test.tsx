/**
 * GS-1 — the user workspace menu's My Goals sub-links follow the page's pills,
 * and follow them only while the `goals_compact_layout` switch is ON.
 */
import { renderHook } from "@testing-library/react"
import { getUserWorkspaceNavItems } from "@/constants/navigation"
import { GOALS_STUDIO_COMPACT_PILLS, GOALS_STUDIO_HOUSE_PILLS } from "@/constants/goals-studio-nav"
import { compactGoalsRedirectFor, houseGoalsRedirectFor } from "@/pages/summit/house/goalsHouseRoutes"
import { ROUTES } from "@/constants/routes"

let mockStatus: "on" | "off" | "loading" = "off"
const mockSeen: boolean[] = []
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled", () => ({
  useGoalsCompactLayoutStatus: (enabled: boolean) => {
    mockSeen.push(enabled)
    return mockStatus
  },
}))
jest.mock("@/hooks/switches/useHomeWorkspaceLayoutEnabled", () => ({
  useHomeWorkspaceLayoutStatus: () => "off",
}))

import { EMPTY_MENU, useUserWorkspaceMenu } from "@/hooks/nav/useUserMenu"

const goalsChildren = (items: ReturnType<typeof getUserWorkspaceNavItems>) =>
  items.find((i) => i.label === "My Goals")!.children!.map((c) => [c.label, c.to])

beforeEach(() => {
  mockStatus = "off"
  mockSeen.length = 0
})

describe("getUserWorkspaceNavItems — My Goals sub-links", () => {
  it("default (switch off): today's five house pills", () => {
    expect(goalsChildren(getUserWorkspaceNavItems())).toEqual(GOALS_STUDIO_HOUSE_PILLS.map((p) => [p.label, p.to]))
    expect(goalsChildren(getUserWorkspaceNavItems(false))).toHaveLength(5)
  })

  it("compact: the three compact pills, the same list the page paints", () => {
    expect(goalsChildren(getUserWorkspaceNavItems(true))).toEqual([
      ["My goals", ROUTES.MY_GOALS.BASE],
      ["Talk it through", ROUTES.MY_GOALS.INTERVIEW],
      ["Who can see them", ROUTES.MY_GOALS.SHARING],
    ])
    expect(goalsChildren(getUserWorkspaceNavItems(true))).toEqual(GOALS_STUDIO_COMPACT_PILLS.map((p) => [p.label, p.to]))
  })
})

describe("useUserWorkspaceMenu", () => {
  it("switch on + workspace mode: the compact menu", () => {
    mockStatus = "on"
    const { result } = renderHook(() => useUserWorkspaceMenu(true))
    expect(goalsChildren(result.current)).toHaveLength(3)
  })

  it.each(["off", "loading"] as const)("control — switch %s: today's five-pill menu", (s) => {
    mockStatus = s
    const { result } = renderHook(() => useUserWorkspaceMenu(true))
    expect(goalsChildren(result.current)).toHaveLength(5)
  })

  it("outside workspace mode it builds nothing and asks the switch for nothing", () => {
    mockStatus = "on"
    const { result } = renderHook(() => useUserWorkspaceMenu(false))
    expect(result.current).toBe(EMPTY_MENU)
    expect(mockSeen).toEqual([false])
  })

  it("keeps stable identities per variant", () => {
    mockStatus = "on"
    const a = renderHook(() => useUserWorkspaceMenu(true)).result.current
    const b = renderHook(() => useUserWorkspaceMenu(true)).result.current
    expect(a).toBe(b)
  })
})

describe("redirects", () => {
  it("compact folds Overview and Discovery; the house list does not", () => {
    expect(compactGoalsRedirectFor(ROUTES.MY_GOALS.OVERVIEW)).toBe(ROUTES.MY_GOALS.BASE)
    expect(compactGoalsRedirectFor(ROUTES.MY_GOALS.DISCOVERY + "/")).toBe(ROUTES.MY_GOALS.INTERVIEW)
    expect(compactGoalsRedirectFor(ROUTES.MY_GOALS.COACHES)).toBe(ROUTES.MY_GOALS.BASE)
    expect(houseGoalsRedirectFor(ROUTES.MY_GOALS.OVERVIEW)).toBeNull()
    expect(houseGoalsRedirectFor(ROUTES.MY_GOALS.DISCOVERY)).toBeNull()
    expect(compactGoalsRedirectFor(ROUTES.MY_GOALS.SHARING)).toBeNull()
  })
})
