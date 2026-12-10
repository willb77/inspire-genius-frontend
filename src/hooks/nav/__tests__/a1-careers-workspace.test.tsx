/**
 * @jest-environment jsdom
 *
 * A1 (2026-12-03) — for manager and practitioner, the Careers, Jobs & Salary rows
 * (Careers, Jobs & Salary, Pathway, Fit a JD, Coaching) leave the Talent Studio group
 * for the role's workspace section ("My Workspace"; "My own tools" for a
 * practitioner), as ONE row with the three pages under it. "Blueprint a role"
 * stays in Talent Studio as its own row, straight after Overview. Routes do not
 * change; only where the rows sit.
 *
 * Pinned, each mutation-tested:
 *   1. Gate: none of the moved rows (nor Blueprint a role) appears anywhere in
 *      the menu unless `job_fit_v2` is on AND the person has job-fit — the gate
 *      the rows had in Talent Studio.
 *   2. Order: Talent Studio reads Overview, Blueprint a role, Roles, …, Team
 *      fit, and holds none of the moved rows.
 *   3. The `user` menu does not change (switch on or off; literal list).
 *   4. Super-admin's Talent Studio keeps Careers, Jobs & Salary and its four rows
 *      (it is never lifted to a main menu, so it is never split).
 *   5. One "Careers, Jobs & Salary" in the workspace section (Bill, 2026-12-04 00:52
 *      EST: "A1: keep the extra rows; fix the duplicate"): while the moved row
 *      is there, the job-fit vertical's own row (/vertical/job-fit/home) is not;
 *      without it, the vertical row is exactly as before.
 *
 * Real navigation constants, Tools assembly, workspace splice and vertical
 * manifests; only the server reads are stubbed.
 */
import { renderHook } from "@testing-library/react"
import "@/verticals"
import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"
import type { UserRole } from "@/types/roles"

let mockV2 = false
// GS-1: the menu hooks now read the `goals_compact_layout` switch; these suites test the
// classic menu, so the switch reads off (no QueryClient needed).
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled", () => ({
  useGoalsCompactLayoutStatus: () => "off",
  useGoalsCompactLayoutEnabled: () => false,
}))
jest.mock("@/hooks/job-fit/useSavedJobs", () => ({
  ...jest.requireActual("@/hooks/job-fit/useSavedJobs"),
  useSavedJobsEnabled: () => mockV2,
}))
let mockEntitled: string[] = []
jest.mock("@/verticals/core/useEnabledVerticals", () => ({
  useEnabledVerticals: () => ({ data: mockEntitled, isLoading: false }),
}))
jest.mock("@/constants/teamFit", () => ({
  TEAM_FIT_BUILD_ENABLED: true,
  TEAM_FIT_PAGE_SIZE: 25,
}))
jest.mock("@/hooks/super-admin/usePrismExam", () => ({ useExamAccess: () => ({ data: undefined }) }))
jest.mock("@/hooks/company-admin/useCohortReadout", () => ({
  useCohortReadoutEnabled: () => ({ data: undefined }),
}))
jest.mock("@/hooks/switches/usePractitionerClientRosterEnabled", () => ({
  usePractitionerClientRosterEnabled: () => false,
  usePractitionerClientRosterStatus: () => ({ data: false, isLoading: false }),
}))
jest.mock("@/hooks/switches/useWorkspaceDirectionSettingEnabled", () => ({
  useWorkspaceDirectionSettingEnabled: () => false,
}))
jest.mock("@/hooks/super-admin/useBroadcast", () => ({
  useBroadcastAccess: () => ({ data: { authorized: false } }),
}))

import { useGatedNavItems, useRoleMenuFrame, withCareersWorkspaceRow } from "../useGatedNavItems"
import { TALENT_STUDIO_LABEL, useToolsParts, useToolsSection, isTalentStudioBlueprintARoleRow } from "../useToolsSection"
import { workspaceSectionLabel, ROLE_PLAY_ITEM } from "@/constants/navigation"
import { CAREERS_AND_JOBS_LABEL, CAREERS_AND_JOBS_PATH } from "@/constants/vertical-subnav"
jest.mock("@/hooks/switches/useHomeWorkspaceLayoutEnabled", () => ({ useHomeWorkspaceLayoutStatus: () => "off", useHomeWorkspaceLayoutEnabled: () => false })) // HOME-6: switch off = today's menu

const LIFTED: UserRole[] = ["manager", "practitioner"]
const ALL_ROLES: UserRole[] = ["user", "manager", "company-admin", "practitioner", "distributor", "super-admin"]
const FULL = ["job-fit", "job-blueprint", "knowledge-continuity", "career-discovery"]
const MOVED_SEGS = ["pathway", "target", "coach"]

const flat = (items: NavItemDef[]): NavItemDef[] => items.flatMap((i) => [i, ...flat(i.children ?? [])])
const careersBase = (role: UserRole) => `/${role}/talent-studio/careers-jobs`
/** Every Careers, Jobs & Salary destination A1 touches, for any role. */
const isCareersEmbedded = (to: string) => /\/talent-studio\/careers-jobs(?:\/(?:pathway|blueprint|target|coach))?$/.test(to)

function frameRows(role: UserRole): NavItemDef[] {
  const f = renderHook(() => useRoleMenuFrame(role)).result.current
  return flat([...f.own, ...(f.workspace ?? []), ...(f.tools?.items ?? []), ...(f.footer ?? [])])
}

function talentStudioChildren(role: UserRole): NavItemDef[] {
  const own = renderHook(() => useRoleMenuFrame(role)).result.current.own
  const group = own.find((i) => i.label === TALENT_STUDIO_LABEL)
  expect(group).toBeDefined()
  return group!.children ?? []
}

beforeEach(() => {
  localStorage.clear()
  mockV2 = false
  mockEntitled = FULL
})

describe("1 — the moved rows keep their gate (job_fit_v2 AND job-fit)", () => {
  it.each(LIFTED)("%s, job_fit_v2 off: no Careers, Jobs & Salary embedded row anywhere, workspace included", (role) => {
    mockV2 = false
    const rows = frameRows(role)
    expect(rows.length).toBeGreaterThan(5)
    expect(rows.filter((r) => isCareersEmbedded(r.to)).map((r) => r.to)).toEqual([])
    expect(renderHook(() => useToolsParts(role)).result.current.careersWorkspace).toBeNull()
  })

  it.each(LIFTED)("%s, job_fit_v2 on but no job-fit entitlement: none either", (role) => {
    mockV2 = true
    mockEntitled = ["job-blueprint", "knowledge-continuity"]
    const rows = frameRows(role)
    // The group itself is still built (Role Blueprints is entitled) — a populated control.
    expect(rows.some((r) => r.label === TALENT_STUDIO_LABEL)).toBe(true)
    expect(rows.filter((r) => isCareersEmbedded(r.to)).map((r) => r.to)).toEqual([])
  })

  it.each(LIFTED)("%s, job_fit_v2 on and entitled: the row is in the workspace section, once, with its three pages", (role) => {
    mockV2 = true
    const f = renderHook(() => useRoleMenuFrame(role)).result.current
    expect(f.workspaceLabel).toBe(workspaceSectionLabel(role))
    const careers = f.workspace!.filter((i) => i.to === careersBase(role))
    expect(careers).toHaveLength(1)
    expect(careers[0].label).toBe(CAREERS_AND_JOBS_LABEL)
    expect(careers[0].children!.map((c) => c.label)).toEqual(["Pathway", "Fit a JD", "Coaching"])
    expect(careers[0].children!.map((c) => c.to)).toEqual(MOVED_SEGS.map((s) => `${careersBase(role)}/${s}`))
    // In front of Role Play, i.e. after the spliced workspace verticals.
    const at = f.workspace!.indexOf(careers[0])
    expect(f.workspace![at + 1].to).toBe(ROLE_PLAY_ITEM.to)
    // Each destination once in the whole sidebar.
    const tos = frameRows(role).map((r) => r.to).filter(isCareersEmbedded)
    expect(new Set(tos).size).toBe(tos.length)
    expect(tos).toHaveLength(5)
  })

  it.each(["company-admin", "distributor"] as UserRole[])("%s, job_fit_v2 on: no embedded row anywhere", (role) => {
    mockV2 = true
    expect(frameRows(role).filter((r) => isCareersEmbedded(r.to))).toEqual([])
  })
})

describe("2 — Talent Studio order for manager and practitioner", () => {
  it.each(LIFTED)("%s: Overview, Blueprint a role, Roles, …, Team fit; no moved row", (role) => {
    mockV2 = true
    const labels = talentStudioChildren(role).map((c) => c.label)
    expect(labels.slice(0, 3)).toEqual(["Overview", "Blueprint a role", "Roles"])
    const idx = ["Overview", "Blueprint a role", "Roles", "Team fit"].map((l) => labels.indexOf(l))
    expect(idx.every((i) => i >= 0)).toBe(true)
    expect([...idx].sort((a, b) => a - b)).toEqual(idx)
    for (const moved of [CAREERS_AND_JOBS_LABEL, "Pathway", "Fit a JD", "Coaching"]) expect(labels).not.toContain(moved)
    const bp = talentStudioChildren(role).find((c) => c.label === "Blueprint a role")!
    expect(bp.to).toBe(`${careersBase(role)}/blueprint`)
    expect(isTalentStudioBlueprintARoleRow(bp)).toBe(true)
  })

  it.each(LIFTED)("%s: Talent Studio is not in Tools", (role) => {
    mockV2 = true
    const tools = renderHook(() => useRoleMenuFrame(role)).result.current.tools
    expect(flat(tools?.items ?? []).filter((r) => isCareersEmbedded(r.to) || r.label === TALENT_STUDIO_LABEL)).toEqual([])
  })
})

describe("3 — the user menu does not change", () => {
  const USER_MENU = [
    "Home -> /home",
    "Chat with Coaches -> /dashboard",
    "Goals Studio -> /my/goals",
    "Career & Education Discovery -> /vertical/career-discovery/journey",
    "Career Fit -> /vertical/job-fit/matches",
    "Role Play -> /interview-practice",
    "My development -> /my/development",
    "Résumé Writer -> /my/resume",
    "Document Library -> /documents",
    "Settings -> /settings",
    "Help & Support -> /help",
  ]
  const show = (items: NavItemDef[]) => flat(items).map((i) => `${i.label} -> ${i.to}`)
  // The user list is toggle-aware (RM-9b). jest.setup.ts mocks `useAgentEngine`
  // to false globally, so the list below is the toggle-off one ("Chat with
  // Coaches"); the assertion is that A1 changes nothing in it either way.

  it("switch off: the literal list, and no Tools section", () => {
    mockV2 = false
    expect(show(renderHook(() => useGatedNavItems("user")).result.current)).toEqual(USER_MENU)
    expect(renderHook(() => useToolsSection("user")).result.current).toBeNull()
  })

  it("switch on: only the vertical entry's rename, nothing else; no embedded row, no Tools", () => {
    mockV2 = true
    const on = show(renderHook(() => useGatedNavItems("user")).result.current)
    expect(on).toEqual(
      USER_MENU.map((l) => (l.startsWith("Career Fit ->") ? `${CAREERS_AND_JOBS_LABEL} -> /vertical/job-fit/home` : l)),
    )
    expect(renderHook(() => useToolsSection("user")).result.current).toBeNull()
    const parts = renderHook(() => useToolsParts("user")).result.current
    expect(parts).toEqual({ section: null, talentStudio: null, careersWorkspace: null })
    const f = renderHook(() => useRoleMenuFrame("user")).result.current
    expect(f.workspace).toBeNull()
  })
})

describe("4 — super-admin's Talent Studio is unchanged", () => {
  it("keeps Careers, Jobs & Salary and its four rows, in Tools, in today's order", () => {
    mockV2 = true
    const tools = renderHook(() => useToolsSection("super-admin")).result.current!
    const group = tools.items.find((i) => i.label === TALENT_STUDIO_LABEL)!
    const labels = group.children!.map((c) => c.label)
    expect(labels.slice(0, 6)).toEqual([
      "Overview",
      CAREERS_AND_JOBS_LABEL,
      "Pathway",
      "Blueprint a role",
      "Fit a JD",
      "Coaching",
    ])
    expect(renderHook(() => useToolsParts("super-admin")).result.current.careersWorkspace).toBeNull()
  })
})

describe("5 — one Careers, Jobs & Salary in the workspace section (Bill, 2026-12-04: fix the duplicate)", () => {
  const verticalRow = (items: NavItemDef[]) => items.filter((i) => i.to === CAREERS_AND_JOBS_PATH)

  it.each(LIFTED)("%s, job_fit_v2 on and entitled: exactly one, the moved row; the vertical's own row is gone", (role) => {
    mockV2 = true
    const ws = renderHook(() => useRoleMenuFrame(role)).result.current.workspace!
    const named = ws.filter((i) => i.label === CAREERS_AND_JOBS_LABEL)
    expect(named.map((i) => i.to)).toEqual([careersBase(role)])
    expect(verticalRow(ws)).toEqual([])
  })

  it.each(LIFTED)("%s, job_fit_v2 off: the vertical row is there exactly as before (Career Fit), no moved row", (role) => {
    mockV2 = false
    const ws = renderHook(() => useRoleMenuFrame(role)).result.current.workspace!
    expect(ws.filter((i) => i.label === "Career Fit").map((i) => i.to)).toEqual(["/vertical/job-fit/matches"])
    expect(ws.filter((i) => i.to === careersBase(role))).toEqual([])
  })

  it("company-admin, job_fit_v2 on and entitled: no moved row, so the vertical row stays", () => {
    mockV2 = true
    const ws = renderHook(() => useRoleMenuFrame("company-admin")).result.current.workspace!
    expect(ws.filter((i) => i.label === CAREERS_AND_JOBS_LABEL).map((i) => i.to)).toEqual([CAREERS_AND_JOBS_PATH])
  })

  it("user and super-admin, job_fit_v2 on: the vertical row stays in their own menu", () => {
    mockV2 = true
    for (const role of ["user", "super-admin"] as UserRole[]) {
      const own = renderHook(() => useGatedNavItems(role)).result.current
      expect({ role, rows: verticalRow(own).map((i) => i.label) }).toEqual({ role, rows: [CAREERS_AND_JOBS_LABEL] })
    }
  })
})

describe("withCareersWorkspaceRow", () => {
  const a: NavItemDef = { to: "/a", icon: ROLE_PLAY_ITEM.icon, label: "A" }
  const c: NavItemDef = { to: "/c", icon: ROLE_PLAY_ITEM.icon, label: "C" }
  const v: NavItemDef = { to: CAREERS_AND_JOBS_PATH, icon: ROLE_PLAY_ITEM.icon, label: CAREERS_AND_JOBS_LABEL }
  it("null returns the same array", () => {
    const items = [a, ROLE_PLAY_ITEM]
    expect(withCareersWorkspaceRow(items, null)).toBe(items)
  })
  it("null keeps the vertical row", () => {
    const items = [a, v, ROLE_PLAY_ITEM]
    expect(withCareersWorkspaceRow(items, null)).toEqual([a, v, ROLE_PLAY_ITEM])
  })
  it("a moved row replaces the vertical row, in front of Role Play", () => {
    expect(withCareersWorkspaceRow([a, v, ROLE_PLAY_ITEM], c)).toEqual([a, c, ROLE_PLAY_ITEM])
  })
  it("inserts in front of Role Play, or at the end without it", () => {
    expect(withCareersWorkspaceRow([a, ROLE_PLAY_ITEM], c)).toEqual([a, c, ROLE_PLAY_ITEM])
    expect(withCareersWorkspaceRow([a], c)).toEqual([a, c])
  })
})

it("covers every role at least once (sanity)", () => {
  mockV2 = true
  for (const role of ALL_ROLES) expect(Array.isArray(frameRows(role))).toBe(true)
})
