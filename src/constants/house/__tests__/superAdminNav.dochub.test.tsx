/**
 * @jest-environment jsdom
 *
 * Document Search in the super-admin menu people actually see (house menu, RM-9b), on a tier
 * WITH DocHub. The unset case (every other tier) is pinned by the existing goldens —
 * rm9a-tier-menus, jf8-menu-wiring, jf8-nav-golden, jf13 and superAdminNav.test.ts — which
 * run with VITE_DOCHUB_SEARCH_URL unset and must not change.
 */
import { renderHook } from "@testing-library/react"
import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"
import { HOUSE_SUPER_ADMIN_SECTIONS } from "@/constants/house/superAdminNav"
import { SUPER_ADMIN_NAV_ITEMS } from "@/constants/navigation"
import { ROUTES } from "@/constants/routes"
import { useSuperAdminSections } from "@/hooks/nav/useSuperAdminSections"

// A tier where DocHub is deployed. A literal in the factory: the menus read it at module load.
jest.mock("@/constants/dochub", () => ({
  DOCHUB_SEARCH_URL: "https://search.example.test/app",
  dochubApiBase: (u: string) => u.replace(/\/app$/, ""),
}))
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { email: "not-the-owner@example.test", role: "super-admin" } }),
}))
jest.mock("@/lib/agentApi", () => ({ ...jest.requireActual("@/lib/agentApi"), useAgentEngine: () => true }))
jest.mock("@/components/layout/useVerticalLauncher", () => ({
  ...jest.requireActual("@/components/layout/useVerticalLauncher"),
  useWorkspaceNavItems: (items: unknown) => items,
}))
jest.mock("@/hooks/nav/useToolsSection", () => ({ useToolsSection: () => null }))

function allRoutes(items: NavItemDef[]): string[] {
  return items.flatMap((i) => [i.to, ...allRoutes(i.children ?? [])])
}

describe("house super-admin menu with VITE_DOCHUB_SEARCH_URL set", () => {
  it("lists Document Search once, in Advanced, right after Asset library", () => {
    const advanced = HOUSE_SUPER_ADMIN_SECTIONS.find((s) => s.label === "Advanced")!
    const labels = advanced.items.map((i) => i.label)
    const at = labels.indexOf("Document Search")
    expect(at).toBe(labels.indexOf("Asset library") + 1)
    expect(advanced.items[at].to).toBe(ROUTES.SUPER_ADMIN.DOCUMENT_SEARCH)
    const everywhere = HOUSE_SUPER_ADMIN_SECTIONS.flatMap((s) => s.items).filter(
      (i) => i.to === ROUTES.SUPER_ADMIN.DOCUMENT_SEARCH,
    )
    expect(everywhere).toHaveLength(1)
  })

  it("keeps the house menu and the classic list in step (same rule as superAdminNav.test.ts)", () => {
    const house = new Set(allRoutes(HOUSE_SUPER_ADMIN_SECTIONS.flatMap((s) => s.items)))
    const classic = new Set(allRoutes(SUPER_ADMIN_NAV_ITEMS))
    expect(classic.has(ROUTES.SUPER_ADMIN.DOCUMENT_SEARCH)).toBe(true)
    expect(house.has(ROUTES.SUPER_ADMIN.DOCUMENT_SEARCH)).toBe(true)
    expect([...house].filter((r) => !classic.has(r))).toEqual([])
  })

  it("reaches the rendered super-admin sidebar for a non-owner super-admin", () => {
    const { result } = renderHook(() => useSuperAdminSections())
    const advanced = result.current.find((s) => s.label === "Advanced")!
    expect(advanced.items.map((i) => `${i.label} -> ${i.to}`)).toContain(
      "Document Search -> /super-admin/document-search",
    )
  })
})
