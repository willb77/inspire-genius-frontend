/**
 * @jest-environment jsdom
 *
 * HOME-6 (Dec 2026 Home Workspace) — the `user` role's menu cut over to three
 * rows (My Profile, My Goals, My Roadmap) with Settings / Help & Support pinned
 * in the footer, ONLY while the `home_workspace_layout` server switch is on.
 *
 * Rendered through the REAL layouts (UserLayout, UnifiedLayout, SuperAdminLayout,
 * LumenLayout) and the REAL useVerticalPageSections, with the real navigation
 * constants, workspace splice and vertical manifests. Only the server reads and
 * the chrome are stubbed. Guards, each mutation-tested:
 *   1. user + switch on: exactly the three rows plus the pinned footer, and no
 *      workspace-vertical splice even for an account entitled to both.
 *   2. user + switch off (or an error): today's menu, exactly.
 *   3. manager, company admin, practitioner, distributor and super-admin: the
 *      same sidebar with the switch on as off (populated control).
 *   4. loading: neither menu.
 *   5. no switch request for any role but `user`.
 */
import { render, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import type { NavItemDef, NavSectionDef } from "@/components/shared/layout/SidebarScaffold"
import type { UserRole } from "@/types/roles"
import "@/verticals"

const mockSidebarScaffold = jest.fn()
// GS-1: the menu hooks now read the `goals_compact_layout` switch; these suites test the
// classic menu, so the switch reads off (no QueryClient needed).
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled", () => ({
  useGoalsCompactLayoutStatus: () => "off",
  useGoalsCompactLayoutEnabled: () => false,
}))
jest.mock("@/components/shared/layout/SidebarScaffold", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockSidebarScaffold(props)
    return null
  },
}))
jest.mock("@/hooks/job-fit/useSavedJobs", () => ({
  ...jest.requireActual("@/hooks/job-fit/useSavedJobs"),
  useSavedJobsEnabled: () => false,
}))
jest.mock("@/hooks/super-admin/usePrismExam", () => ({ useExamAccess: () => ({ data: undefined }) }))
jest.mock("@/hooks/company-admin/useCohortReadout", () => ({ useCohortReadoutEnabled: () => ({ data: undefined }) }))
jest.mock("@/hooks/switches/usePractitionerClientRosterEnabled", () => ({
  usePractitionerClientRosterEnabled: () => false,
  usePractitionerClientRosterStatus: () => ({ data: false, isLoading: false }),
}))
let mockEntitled: string[] = []
jest.mock("@/verticals/core/useEnabledVerticals", () => ({
  useEnabledVerticals: () => ({ data: mockEntitled, isLoading: false }),
}))
jest.mock("@/hooks/switches/useWorkspaceDirectionSettingEnabled", () => ({
  useWorkspaceDirectionSettingEnabled: () => false,
}))
const mockUseAuth = jest.fn()
jest.mock("@/context/useAuth", () => ({ useAuth: () => mockUseAuth() }))
jest.mock("@/lib/agentApi", () => ({ useAgentEngine: () => true, agentApi: { get: jest.fn() } }))
jest.mock("@/hooks/super-admin/useBroadcast", () => ({ useBroadcastAccess: () => ({ data: { authorized: false } }) }))
jest.mock("@/hooks/audit/usePageViewAudit", () => ({ usePageViewAudit: jest.fn() }))
jest.mock("@/components/grant/GrantPreviewToggle", () => ({ __esModule: true, default: () => null }))
jest.mock("@/hooks/career-discovery/useProfileMerged", () => ({ useProfileMerged: () => false }))
jest.mock("@/components/LoadingSpinner", () => ({ __esModule: true, default: () => null }))
jest.mock("@/pages/lumen/LumenRequestAccess", () => ({ __esModule: true, default: () => null }))
jest.mock("@/verticals/core/useVerticalAccess", () => ({
  ...jest.requireActual("@/verticals/core/useVerticalAccess"),
  useVerticalAccess: () => ({ hasAccess: false, isLoading: false }),
}))

// The switch: status per test, and every `enabled` the nav passes, recorded.
type Status = "loading" | "on" | "off"
let mockStatus: Status = "off"
const mockStatusCalls: boolean[] = []
jest.mock("@/hooks/switches/useHomeWorkspaceLayoutEnabled", () => ({
  ...jest.requireActual("@/hooks/switches/useHomeWorkspaceLayoutEnabled"),
  useHomeWorkspaceLayoutStatus: (enabled = true) => {
    mockStatusCalls.push(enabled)
    return enabled ? mockStatus : "off"
  },
}))

import UserLayout from "../UserLayout"
import SuperAdminLayout from "../SuperAdminLayout"
import UnifiedLayout from "../UnifiedLayout"
import LumenLayout from "@/pages/lumen/LumenLayout"
import { useVerticalPageSections } from "@/hooks/nav/useVerticalPageSections"
import { useUserMenuMode } from "@/hooks/nav/useUserMenu"
import {
  getUserNavItems,
  getUserWorkspaceNavItems,
  MY_PROFILE_SUB_LINKS,
  NAV_ITEMS_BY_ROLE,
  USER_WORKSPACE_DESCRIPTIONS,
  USER_WORKSPACE_FOOTER_ITEMS,
  USER_WORKSPACE_GOALS_LINKS,
  USER_WORKSPACE_JOURNEY_LINKS,
} from "@/constants/navigation"
import { ROUTES } from "@/constants/routes"
import { CAREERS_AND_JOBS_PATH, DIRECTION_SETTING_TOOLS, verticalSubNavItems } from "@/constants/vertical-subnav"
import { GOALS_STUDIO_HOUSE_PILLS } from "@/constants/goals-studio-nav"
import { isItemActive } from "@/components/shared/layout/navActive"
import fs from "node:fs"
import path from "node:path"

type Props = { navItems: NavItemDef[]; navSections?: NavSectionDef[] }

const BOTH_CAREER = ["career-discovery", "job-fit"]
const OTHER_ROLES: UserRole[] = ["manager", "company-admin", "practitioner", "distributor", "super-admin"]
const CAREER_ROUTES = /^\/vertical\/(career-discovery|job-fit)/

function renderAs(role: UserRole, status: Status, how: "layout" | "unified" | "lumen" = "layout"): Props {
  mockStatus = status
  mockUseAuth.mockReturnValue({ user: { role, email: "someone@example.com" } })
  mockSidebarScaffold.mockClear()
  if (how === "lumen") render(<LumenLayout />)
  else if (how === "unified") render(<UnifiedLayout role={role}><div /></UnifiedLayout>)
  else if (role === "super-admin") render(<SuperAdminLayout><div /></SuperAdminLayout>)
  else if (role === "user") render(<UserLayout><div /></UserLayout>)
  else render(<UnifiedLayout role={role}><div /></UnifiedLayout>)
  return mockSidebarScaffold.mock.calls.at(-1)![0] as Props
}

/** A sidebar as plain data: every section's label, pin and rows (label → to). */
function shape(p: Props): unknown {
  const rows = (items: NavItemDef[]): unknown[] =>
    items.map((i) => ({ label: i.label, to: i.to, children: rows(i.children ?? []) }))
  return {
    navItems: rows(p.navItems),
    navSections: p.navSections?.map((s) => ({ label: s.label, pinned: !!s.pinned, items: rows(s.items) })) ?? null,
  }
}

const labels = (items: NavItemDef[]) => items.map((i) => i.label)
const WORKSPACE_ROWS = ["My Profile/Home", "My Goals", "My Journey"]
const allRows = (p: Props) => [...p.navItems, ...(p.navSections ?? []).flatMap((s) => s.items)]

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("house_style_company-admin", "true")
  mockEntitled = BOTH_CAREER
  mockStatusCalls.length = 0
})

describe("HOME-6 definitions", () => {
  it("is exactly My Profile/Home, My Goals, My Journey (owner, 2026-12-06), at the merged routes", () => {
    expect(getUserWorkspaceNavItems().map((i) => [i.label, i.to])).toEqual([
      ["My Profile/Home", ROUTES.HOME],
      ["My Goals", ROUTES.MY_GOALS.BASE],
      ["My Journey", ROUTES.DIRECTION_SETTING.JOURNEY],
    ])
    expect(ROUTES.MY_PROFILE).toBe("/my/profile")
    expect(ROUTES.DIRECTION_SETTING.JOURNEY).toBe("/vertical/direction-setting/journey")
    // My Roadmap left the menu only: its route constant is still there.
    expect(ROUTES.MY_ROADMAP).toBe("/my/roadmap")
    expect(USER_WORKSPACE_FOOTER_ITEMS.map((i) => [i.label, i.to])).toEqual([
      ["Settings", ROUTES.SETTINGS],
      ["Help & Support", ROUTES.HELP],
    ])
  })

  it("leaves the classic user menu (and so every role's My Workspace) untouched", () => {
    expect(labels(getUserNavItems(true))).toEqual([
      "Home", "Chat with Meridian", "Goals Studio", "Role Play", "My development",
      "Résumé Writer", "Document Library", "Settings", "Help & Support",
    ])
  })
})

describe("user, switch ON — three rows plus the pinned footer, no splice", () => {
  const expectWorkspace = (p: Props) => {
    const own = p.navSections!.filter((s) => !s.pinned)
    const pinned = p.navSections!.filter((s) => s.pinned)
    expect(own.flatMap((s) => labels(s.items))).toEqual(WORKSPACE_ROWS)
    expect(pinned.flatMap((s) => labels(s.items))).toEqual(["Settings", "Help & Support"])
    expect(allRows(p).filter((i) => CAREER_ROUTES.test(i.to))).toEqual([])
  }

  it("UserLayout (Home, /my/*, Documents, Help …)", () => {
    const p = renderAs("user", "on")
    expectWorkspace(p)
    expect(labels(p.navItems)).toEqual(WORKSPACE_ROWS)
  })

  it("UnifiedLayout role=user (Surveys, PRISM Exam)", () => {
    expectWorkspace(renderAs("user", "on", "unified"))
  })

  it("Lumen request-access page", () => {
    expectWorkspace(renderAs("user", "on", "lumen"))
  })

  it("a vertical page: the three rows, the vertical's own section, then the footer", () => {
    mockStatus = "on"
    const { result } = renderHook(() => useVerticalPageSections("career-discovery", "user"))
    const sections = result.current
    expect(labels(sections[0].items)).toEqual(WORKSPACE_ROWS)
    expect(sections.at(-1)!.pinned).toBe(true)
    expect(labels(sections.at(-1)!.items)).toEqual(["Settings", "Help & Support"])
    expect(sections.some((s) => s.label === "My Workspace")).toBe(false)
  })
})

describe("user, switch OFF — today's menu exactly", () => {
  it("UserLayout: the classic list with both career verticals spliced in front of Role Play, no sections", () => {
    const p = renderAs("user", "off")
    expect(p.navSections).toBeUndefined()
    expect(labels(p.navItems)).toEqual([
      "Home", "Chat with Meridian", "Goals Studio", "Career & Education Discovery", "Career Fit",
      "Role Play", "My development", "Résumé Writer", "Document Library", "Settings", "Help & Support",
    ])
  })

  it("UnifiedLayout and Lumen render the same classic list, unpinned", () => {
    const layout = renderAs("user", "off")
    for (const how of ["unified", "lumen"] as const) {
      const p = renderAs("user", "off", how)
      expect(p.navSections).toBeUndefined()
      expect(shape({ navItems: p.navItems })).toEqual(shape({ navItems: layout.navItems }))
    }
  })

  it("a vertical page keeps the My Workspace section with the classic list", () => {
    mockStatus = "off"
    const { result } = renderHook(() => useVerticalPageSections("career-discovery", "user"))
    expect(result.current[0].label).toBe("My Workspace")
    expect(labels(result.current[0].items)).toContain("Chat with Meridian")
    expect(result.current.some((s) => s.pinned)).toBe(false)
  })
})

describe("user, switch LOADING — neither menu", () => {
  const noMenuRows = (p: Props) =>
    allRows(p).filter((i) => ["Home", "My Profile/Home", "Chat with Meridian", "My Profile", "My Goals", "Settings"].includes(i.label))

  it.each(["layout", "unified", "lumen"] as const)("%s renders an empty rail", (how) => {
    const p = renderAs("user", "loading", how)
    expect(noMenuRows(p)).toEqual([])
    expect(p.navItems).toEqual([])
  })

  it("a vertical page shows only the vertical's own section", () => {
    mockStatus = "loading"
    const { result } = renderHook(() => useVerticalPageSections("career-discovery", "user"))
    expect(result.current.some((s) => s.label === "My Workspace")).toBe(false)
    expect(result.current.flatMap((s) => labels(s.items))).not.toContain("My Profile/Home")
    expect(result.current.length).toBeGreaterThan(0)
  })
})

describe.each(OTHER_ROLES)("%s — unchanged with the switch ON (populated control)", (role) => {
  it("renders the same sidebar on as off, and asks for no switch read", () => {
    const off = shape(renderAs(role, "off"))
    mockStatusCalls.length = 0
    const on = renderAs(role, "on")
    expect(shape(on)).toEqual(off)
    // Populated: the role really has a menu here (a vacuous compare proves nothing).
    expect(allRows(on).length).toBeGreaterThan(3)
    expect(allRows(on).map((i) => i.label)).not.toContain("My Journey")
    expect(allRows(on).some((i) => i.description || i.expandWhenActive)).toBe(false)
    // The framed roles go through the gate (which must pass enabled=false); the
    // super-admin's SuperAdminLayout never reaches it at all.
    if (role !== "super-admin") expect(mockStatusCalls.length).toBeGreaterThan(0)
    expect(mockStatusCalls.every((enabled) => enabled === false)).toBe(true)
  })
})

describe("the switch request", () => {
  it("is sent for role user and never for any other role", async () => {
    const actual = jest.requireActual("@/hooks/switches/useHomeWorkspaceLayoutEnabled") as {
      useHomeWorkspaceLayoutStatus: (enabled?: boolean) => Status
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- the mocked agentApi from above, to count calls
    const { agentApi } = require("@/lib/agentApi") as { agentApi: { get: jest.Mock } }
    agentApi.get.mockResolvedValue({ data: { status: true, data: { enabled: true } } })
    const mode = (role: string) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      )
      return renderHook(
        () => {
          // The real hook, through the real role gate.
          const status = actual.useHomeWorkspaceLayoutStatus(role === "user")
          return { status, viaGate: useUserMenuMode(role) }
        },
        { wrapper },
      )
    }
    for (const role of OTHER_ROLES) {
      agentApi.get.mockClear()
      const { result } = mode(role)
      expect(result.current.status).toBe("off")
      expect(result.current.viaGate).toBe("classic")
      expect(agentApi.get).not.toHaveBeenCalled()
    }
    agentApi.get.mockClear()
    const { result } = mode("user")
    await waitFor(() => expect(result.current.status).toBe("on"))
    expect(agentApi.get).toHaveBeenCalledWith("/v1/agents/switches/home-workspace-layout")
  })
})

describe("HOME-9 — My Journey, sub-links from each page's pills, hover text", () => {
  const row = (label: string) => getUserWorkspaceNavItems().find((i) => i.label === label)!
  const pairs = (items: NavItemDef[] = []) => items.map((i) => [i.label, i.to])

  it("My Journey's sub-links are the sidebar-only pair (HS-3), NOT the Direction Setting pill bar", () => {
    const journey = row("My Journey")
    expect(journey.children).toBe(USER_WORKSPACE_JOURNEY_LINKS)
    expect(journey.children).not.toBe(DIRECTION_SETTING_TOOLS)
    expect(pairs(journey.children)).toEqual([
      ["My journey", ROUTES.DIRECTION_SETTING.JOURNEY],
      ["Careers, Jobs & Salary", CAREERS_AND_JOBS_PATH],
    ])
    // Lit on every Direction Setting page except Goals vs wiring (a My Goals link), and opens there.
    expect(journey.activePrefix).toBe(ROUTES.DIRECTION_SETTING.BASE)
    expect(journey.activeExcept).toEqual([ROUTES.DIRECTION_SETTING.ALIGNMENT])
    expect(journey.expandWhenActive).toBe(true)
  })

  it("My Goals' sub-links are the sidebar-only four (HS-3), NOT Goals Studio's pills", () => {
    const goals = row("My Goals")
    expect(goals.children).toBe(USER_WORKSPACE_GOALS_LINKS)
    expect(pairs(goals.children)).toEqual([
      ["My goals", ROUTES.MY_GOALS.BASE],
      ["Talk it through", ROUTES.MY_GOALS.INTERVIEW],
      ["Goals vs wiring", ROUTES.DIRECTION_SETTING.ALIGNMENT],
      ["Who sees my goals", ROUTES.MY_GOALS.SHARING],
    ])
    // The page's own pills are untouched.
    expect(GOALS_STUDIO_HOUSE_PILLS.map((p) => p.label)).toEqual(["My goals", "Talk it through", "Overview", "Discovery", "Who can see them"])
    expect(goals.activePrefix).toBe(ROUTES.MY_GOALS.BASE)
    expect(goals.expandWhenActive).toBe(true)
  })

  it("on Goals vs wiring exactly one row is lit: the My Goals child, not My Journey", () => {
    const path = ROUTES.DIRECTION_SETTING.ALIGNMENT
    const journey = row("My Journey")
    const goals = row("My Goals")
    expect(isItemActive(path, journey)).toBe(false)
    expect(journey.children!.some((c) => isItemActive(path, c))).toBe(false)
    expect(goals.children!.filter((c) => isItemActive(path, c)).map((c) => c.label)).toEqual(["Goals vs wiring"])
    // My Journey still lights on its other pages.
    expect(isItemActive(ROUTES.DIRECTION_SETTING.JOURNEY, journey)).toBe(true)
    expect(isItemActive(ROUTES.DIRECTION_SETTING.PLAN, journey)).toBe(true)
  })

  it("a manager's menu is unchanged by HS-3: Direction Setting is still the full pill list, and the sidebar-only lists are not in it", () => {
    expect(verticalSubNavItems("direction-setting", "manager")!.items).toBe(DIRECTION_SETTING_TOOLS)
    expect(DIRECTION_SETTING_TOOLS).toHaveLength(12)
    const all = JSON.stringify(NAV_ITEMS_BY_ROLE.manager.map((i) => [i.label, i.to, (i.children ?? []).map((c) => c.to)]))
    expect(all).not.toContain("Who sees my goals")
    expect(all).not.toContain("Careers, Jobs & Salary")
  })

  it("the merged row goes to /home, keeps the profile's one navigating sub-link, and is active on the profile page too", () => {
    const profile = row("My Profile/Home")
    expect(profile.to).toBe(ROUTES.HOME)
    expect(profile.activePaths).toEqual([ROUTES.MY_PROFILE])
    expect(isItemActive("/my/profile", profile)).toBe(true)
    expect(isItemActive(ROUTES.HOME, profile)).toBe(true)
    expect(isItemActive(ROUTES.MY_GOALS.BASE, profile)).toBe(false)
    // Neither old row survives as its own row.
    expect(getUserWorkspaceNavItems().some((i) => i.label === "Home" || i.label === "My Profile")).toBe(false)
    expect(profile.children).toBe(MY_PROFILE_SUB_LINKS)
    expect(pairs(profile.children)).toEqual([["Request PRISM Survey", ROUTES.PRISM_ASSESSMENT]])
    expect(profile.expandWhenActive).toBe(true)
  })

  it("My Goals and My Journey carry their hover text; My Journey's is the owner's wording, verbatim", () => {
    expect(row("My Journey").description).toBe(
      "A guided path from “I don't know what I should be doing” to a named role, an honest read of the gap, and a plan to close it.",
    )
    expect(row("My Goals").description).toBe(USER_WORKSPACE_DESCRIPTIONS.goals)
    // The merged row stands for Home first, which never carried hover text.
    expect(row("My Profile/Home").description).toBeUndefined()
  })

  it("every shellUi locale carries the hover text and the new sub-link labels", () => {
    const root = path.resolve(__dirname, "../../..")
    for (const lang of ["en", "es", "fr", "pt", "it", "pl", "cs"]) {
      const file = JSON.parse(fs.readFileSync(path.join(root, "public/locales", lang, "shellUi.json"), "utf8"))
      for (const k of ["My_Profile", "My_Goals", "My_Journey"]) expect([lang, typeof file.nav.descriptions[k]]).toEqual([lang, "string"])
      for (const k of ["My_Profile_Home", "My_Journey", "Request_PRISM_Survey", "Talk_it_through", "Discovery", "Who_can_see_them"]) {
        expect([lang, k, typeof file.nav.items[k]]).toEqual([lang, k, "string"])
      }
    }
    const en = JSON.parse(fs.readFileSync(path.join(root, "public/locales/en/shellUi.json"), "utf8"))
    expect(en.nav.descriptions).toEqual({
      My_Profile: USER_WORKSPACE_DESCRIPTIONS.profile,
      My_Goals: USER_WORKSPACE_DESCRIPTIONS.goals,
      My_Journey: USER_WORKSPACE_DESCRIPTIONS.journey,
    })
  })

  it("workspace mode on a Direction Setting page: no separate DS section; My journey appears once (under My Journey), Who I am not at all (HS-3)", () => {
    mockStatus = "on"
    const { result } = renderHook(() => useVerticalPageSections("direction-setting", "user"))
    const sections = result.current
    expect(labels(sections[0].items)).toEqual(WORKSPACE_ROWS)
    expect(sections.some((s) => s.label === "Direction Setting")).toBe(false)
    const dsRoutes = sections
      .flatMap((s) => s.items.flatMap((i) => [i, ...(i.children ?? [])]))
      .filter((i) => i.to === ROUTES.DIRECTION_SETTING.JOURNEY)
    // The row and its sub-link share the path, so "once" is the row plus its one sub-link.
    expect(dsRoutes.map((i) => i.label)).toEqual(["My Journey", "My journey"])
    // HS-3: the Direction Setting pages left the sidebar subset; they live on the page pills.
    const portrait = sections.flatMap((s) => s.items.flatMap((i) => [i, ...(i.children ?? [])])).filter((i) => i.to === ROUTES.DIRECTION_SETTING.PORTRAIT)
    expect(portrait).toHaveLength(0)
  })

  it("workspace mode on another vertical keeps that vertical's own section (control)", () => {
    mockStatus = "on"
    const { result } = renderHook(() => useVerticalPageSections("career-discovery", "user"))
    const rows = result.current.flatMap((s) => s.items)
    expect(rows.some((i) => i.to === ROUTES.CAREER_DISCOVERY.WHO)).toBe(true)
  })

  it("classic mode on a Direction Setting page keeps the vertical's own section", () => {
    mockStatus = "off"
    const { result } = renderHook(() => useVerticalPageSections("direction-setting", "user"))
    const ds = result.current.find((s) => s.label === "Direction Setting")
    expect(ds).toBeDefined()
    expect(ds!.items).toBe(DIRECTION_SETTING_TOOLS)
  })

  it.each(OTHER_ROLES.filter((r) => r !== "super-admin"))(
    "%s on a Direction Setting page keeps the vertical's own section with the switch on",
    (role) => {
      mockStatus = "on"
      const { result } = renderHook(() => useVerticalPageSections("direction-setting", role))
      expect(result.current.some((s) => s.label === "Direction Setting")).toBe(true)
    },
  )
})
