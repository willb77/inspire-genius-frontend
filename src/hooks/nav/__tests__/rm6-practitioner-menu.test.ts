/**
 * @jest-environment jsdom
 */
/**
 * RM-6 B (CSA #2236; Bill's "RM-6 B go", 2026-11-26): the practitioner's menu
 * follows the `practitioner-client-roster` status.
 *
 *  - ON: My Clients leaves the menu (it opens from the Studio header); every
 *    other row stays, in order. PW-NAV (2026-11-30): the former "Practitioner
 *    Home" row is now "Practice overview" (/practitioner/home?view=overview, the
 *    Workbench) and is NOT folded: its route is no longer the bare HOME route.
 *  - OFF: the menu is exactly PRACTITIONER_NAV_ITEMS, today's.
 *  - Other roles never ask, and never change.
 *
 * Against the REAL navigation module, so the guard is about the real list.
 */
import { renderHook } from "@testing-library/react"

import { useGatedNavItems } from "../useGatedNavItems"
import { PRACTITIONER_NAV_ITEMS, practitionerFrontPageMenu, roleNavItems } from "@/constants/navigation"
import { ROUTES } from "@/constants/routes"
import { PRACTICE_OVERVIEW_PATH } from "@/lib/practitionerFrontPage"

jest.mock("@/components/layout/useVerticalLauncher", () => ({
  useWorkspaceNavItems: (items: unknown) => items,
  withWorkspaceVerticals: (items: unknown[], extra: unknown[]) => [...items, ...extra],
}))
// RM-9b: the user role's list depends on the agent-engine toggle; pin it on.
jest.mock("@/lib/agentApi", () => ({ useAgentEngine: () => true }))
jest.mock("@/hooks/super-admin/usePrismExam", () => ({
  useExamAccess: () => ({ data: undefined }),
}))
jest.mock("@/hooks/company-admin/useCohortReadout", () => ({
  useCohortReadoutEnabled: () => ({ data: undefined }),
}))

let mockOn = false
const mockAsked: boolean[] = []
jest.mock("@/hooks/switches/usePractitionerClientRosterEnabled", () => ({
  usePractitionerClientRosterEnabled: (enabled = true) => {
    mockAsked.push(enabled)
    return enabled && mockOn
  },
}))

const routesOf = (items: { to: string }[]) => items.map((i) => i.to)

beforeEach(() => {
  mockOn = false
  mockAsked.length = 0
})

describe("RM-6 B: the practitioner menu follows the client-roster status", () => {
  it("OFF: exactly today's practitioner rows", () => {
    const { result } = renderHook(() => useGatedNavItems("practitioner"))
    expect(result.current).toEqual(PRACTITIONER_NAV_ITEMS)
    expect(routesOf(result.current)).toContain(PRACTICE_OVERVIEW_PATH)
    expect(routesOf(result.current)).toContain(ROUTES.PRACTITIONER.CLIENTS)
  })

  it("ON: My Clients leaves; Overview and every other row stays, in order", () => {
    mockOn = true
    const { result } = renderHook(() => useGatedNavItems("practitioner"))
    const expected = PRACTITIONER_NAV_ITEMS.filter(
      (i) => i.to !== ROUTES.PRACTITIONER.CLIENTS,
    )
    expect(result.current).toEqual(expected)
    expect(result.current).toHaveLength(PRACTITIONER_NAV_ITEMS.length - 1)
    expect(routesOf(result.current)).toContain(PRACTICE_OVERVIEW_PATH)
    expect(result.current[0].to).toBe(ROUTES.PRACTITIONER.DEVELOPMENT)
  })

  it.each(["manager", "company-admin", "distributor", "user"] as const)(
    "%s never asks for the switch and keeps its rows",
    (role) => {
      mockOn = true
      const { result } = renderHook(() => useGatedNavItems(role))
      expect(mockAsked.every((asked) => asked === false)).toBe(true)
      // The role's own list, unfolded (agent engine on, the default).
      expect(result.current).toEqual(roleNavItems(role, true))
      expect(result.current.length).toBeGreaterThan(0)
    },
  )

  it("the fold removes only the two rows, by route, from any list", () => {
    const list = [
      { to: ROUTES.PRACTITIONER.DEVELOPMENT, label: "Client Development Studio" },
      { to: ROUTES.PRACTITIONER.HOME, label: "Practitioner Home" },
      { to: ROUTES.PRACTITIONER.CLIENTS, label: "My Clients" },
      { to: ROUTES.PRACTITIONER.SCHEDULE, label: "Schedule" },
    ] as Parameters<typeof practitionerFrontPageMenu>[0]
    expect(routesOf(practitionerFrontPageMenu(list))).toEqual([
      ROUTES.PRACTITIONER.DEVELOPMENT,
      ROUTES.PRACTITIONER.SCHEDULE,
    ])
  })
})
