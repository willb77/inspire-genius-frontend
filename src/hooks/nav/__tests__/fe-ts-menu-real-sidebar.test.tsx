/**
 * @jest-environment jsdom
 *
 * FE-TS-MENU — the two "Careers, Jobs & Salary" rows in the REAL sidebar renderer.
 *
 * An entitled manager/practitioner has a "Careers, Jobs & Salary" row in My Workspace
 * (the vertical's own page) and one in the Talent Studio group (the embedded
 * page). SidebarScaffold keys rows by `to || label`, and a group has no `to`, so
 * the question is whether the two collide. This renders UnifiedLayout through
 * the real SidebarScaffold and checks: both rows exist, distinct destinations,
 * no React duplicate-key warning, and exactly the right row is active.
 *
 * A1 (2026-12-03): the embedded row moved from the Talent Studio group to the
 * workspace section ("My Workspace" / "My own tools"), with Pathway, Fit a JD
 * and Coaching under it; Blueprint a role stays in Talent Studio after Overview.
 * And (Bill, 2026-12-04: "fix the duplicate") while that row is present, the
 * vertical's own row leaves the section: ONE "Careers, Jobs & Salary" in the sidebar.
 */
const mockNavigate = jest.fn()
let mockPath = "/manager/talent-studio/careers-jobs"
jest.mock("@/lib/storage", () => ({
  setUIFlag: jest.fn(),
  getUIFlag: () => true,
  getUIFlagMap: () => ({}),
  setUIFlagMapEntry: jest.fn(),
}))
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: mockPath }),
}))
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ logout: jest.fn(), user: { id: "u1", role: "manager" } }),
}))
jest.mock("@/hooks/useNotificationInbox", () => ({ useNotificationToasts: jest.fn() }))
jest.mock("@/components/shared/UserTopHeader", () => ({ __esModule: true, default: () => <div /> }))
jest.mock("@/components/shared/VoiceDeskWidget", () => ({ __esModule: true, default: () => null }))
jest.mock("@/components/shared/BroadcastAlertBanner", () => ({ BroadcastAlertBanner: () => null }))
jest.mock("@/components/shared/ConfirmDialog", () => ({
  __esModule: true,
  default: ({ trigger }: { trigger: React.ReactNode }) => <>{trigger}</>,
}))
jest.mock("@/hooks/job-fit/useSavedJobs", () => ({
  ...jest.requireActual("@/hooks/job-fit/useSavedJobs"),
  useSavedJobsEnabled: () => true,
}))
const ENTITLED = ["job-fit", "job-blueprint", "knowledge-continuity", "career-discovery"]
jest.mock("@/verticals/core/useEnabledVerticals", () => ({
  useEnabledVerticals: () => ({ data: ENTITLED, isLoading: false }),
}))
jest.mock("@/hooks/super-admin/usePrismExam", () => ({ useExamAccess: () => ({ data: undefined }) }))
jest.mock("@/hooks/company-admin/useCohortReadout", () => ({ useCohortReadoutEnabled: () => ({ data: undefined }) }))
jest.mock("@/hooks/switches/usePractitionerClientRosterEnabled", () => ({
  usePractitionerClientRosterEnabled: () => false,
  usePractitionerClientRosterStatus: () => ({ data: false, isLoading: false }),
}))
jest.mock("@/hooks/switches/useWorkspaceDirectionSettingEnabled", () => ({
  useWorkspaceDirectionSettingEnabled: () => false,
}))
jest.mock("@/hooks/super-admin/useBroadcast", () => ({ useBroadcastAccess: () => ({ data: { authorized: false } }) }))
jest.mock("@/hooks/audit/usePageViewAudit", () => ({ usePageViewAudit: jest.fn() }))

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }),
})

import { render, screen, fireEvent } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import "@/verticals"
import UnifiedLayout from "@/layouts/UnifiedLayout"
import type { UserRole } from "@/types/roles"
import { workspaceSectionLabel } from "@/constants/navigation"

const LABEL = "Careers, Jobs & Salary"
// FE-TS-CJ-SUB: the Job Fit sub-menu under Careers, Jobs & Salary, in the vertical's order.
// A1 (2026-12-03): Pathway, Fit a JD and Coaching moved with Careers, Jobs & Salary to
// the workspace section (as its sub rows); Blueprint a role stays in Talent Studio.
const MOVED = ["Pathway", "Fit a JD", "Coaching"]
const MOVED_SEG = ["pathway", "target", "coach"]

function renderSidebar(role: UserRole, path: string) {
  mockPath = path
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <UnifiedLayout role={role}>
        <div />
      </UnifiedLayout>
    </QueryClientProvider>,
  )
}

/** Open every collapsed group so every row is in the DOM. */
function expandAll() {
  for (const b of screen.queryAllByRole("button")) {
    if (b.getAttribute("aria-expanded") === "false") fireEvent.click(b)
  }
}

/** Click a row and read the destination it navigates to (rows are buttons, not anchors). */
function destinationOf(el: HTMLElement): string {
  mockNavigate.mockClear()
  fireEvent.click(el)
  return mockNavigate.mock.calls[0]?.[0]
}

let errors: jest.SpyInstance
beforeEach(() => {
  mockNavigate.mockClear()
  errors = jest.spyOn(console, "error").mockImplementation(() => undefined)
})
afterEach(() => errors.mockRestore())

const keyWarnings = () =>
  errors.mock.calls.filter((c) => /same key|unique "key"/i.test(String(c[0]) + String(c[1] ?? "")))

// A1 duplicate fix (Bill, 2026-12-04 00:52 EST): with the moved row present, the
// vertical's own "Careers, Jobs & Salary" row (/vertical/job-fit/home) leaves the
// workspace section, so the sidebar has ONE row of that name.
describe.each(["manager", "practitioner"] as UserRole[])("%s: one Careers, Jobs & Salary row in the real sidebar", (role) => {
  const embedded = `/${role}/talent-studio/careers-jobs`
  const vertical = "/vertical/job-fit/home"

  it("renders exactly one, opening the embedded page, and no duplicate-key warning", () => {
    renderSidebar(role, `/${role}/talent-studio`)
    expandAll()
    const rows = screen.getAllByRole("button", { name: LABEL })
    expect(rows).toHaveLength(1)
    expect(rows.map(destinationOf)).toEqual([embedded])
    expect(keyWarnings()).toEqual([])
  })

  it.each([embedded, `${embedded}/fit/abc`])("at %s the row is active", (path) => {
    renderSidebar(role, path)
    expandAll()
    const rows = screen.getAllByRole("button", { name: LABEL })
    expect(rows).toHaveLength(1)
    expect(rows[0].getAttribute("data-active")).toBe("true")
    expect(keyWarnings()).toEqual([])
  })

  it("at the vertical's own page the embedded row is not active", () => {
    renderSidebar(role, vertical)
    expandAll()
    const rows = screen.getAllByRole("button", { name: LABEL })
    expect(rows).toHaveLength(1)
    expect(rows[0].getAttribute("data-active")).not.toBe("true")
    expect(keyWarnings()).toEqual([])
  })

  it("the Talent Studio group's children are rendered once each, in order, without the Careers, Jobs & Salary rows (A1)", () => {
    renderSidebar(role, embedded)
    expandAll()
    const group = screen.getByRole("button", { name: "Talent Studio" }).closest("li") as HTMLElement
    const labels = Array.from(group.querySelectorAll('[data-sidebar="menu-sub-item"]')).map((li) => li.textContent)
    expect(labels.slice(0, 3)).toEqual(["Overview", "Blueprint a role", "Roles"])
    for (const moved of [LABEL, ...MOVED]) expect(labels).not.toContain(moved)
    expect(new Set(labels).size).toBe(labels.length)
    expect(keyWarnings()).toEqual([])
  })
})

/** The Talent Studio group's child rows (buttons), by label. */
function groupRows() {
  const group = screen.getByRole("button", { name: "Talent Studio" }).closest("li") as HTMLElement
  const subs = Array.from(group.querySelectorAll('[data-sidebar="menu-sub-item"] button')) as HTMLElement[]
  return subs
}

/** The workspace section's Careers, Jobs & Salary row (A1): the one of the two that has sub rows. */
function careersGroup(): HTMLElement {
  const lis = screen
    .getAllByRole("button", { name: LABEL })
    .map((b) => b.closest("li") as HTMLElement)
    .filter((li) => li.querySelector('[data-sidebar="menu-sub-item"]'))
  expect(lis).toHaveLength(1)
  return lis[0]
}
function careersSubRows(): HTMLElement[] {
  return Array.from(careersGroup().querySelectorAll('[data-sidebar="menu-sub-item"] button')) as HTMLElement[]
}

/** Every active sub row anywhere in the sidebar, by label. */
const activeSubLabels = () =>
  (Array.from(document.querySelectorAll('[data-sidebar="menu-sub-item"] button')) as HTMLElement[])
    .filter((b) => b.getAttribute("data-active") === "true")
    .map((b) => b.getAttribute("aria-label"))

/** The section heading text the careers row sits under. */
function sectionOf(el: HTMLElement): string | null {
  // SidebarScaffold draws a plain section's heading as the group's first child,
  // before its content.
  const first = el.closest('[data-sidebar="group"]')?.firstElementChild
  return first && first.getAttribute("data-sidebar") !== "group-content" ? first.textContent : null
}

describe.each(["manager", "practitioner"] as UserRole[])("%s: Careers, Jobs & Salary in the workspace section (A1)", (role) => {
  const embedded = `/${role}/talent-studio/careers-jobs`

  it("the Careers, Jobs & Salary row opens the embedded page, sits in the workspace section, and holds Pathway, Fit a JD, Coaching in order", () => {
    renderSidebar(role, `/${role}/talent-studio`)
    expandAll()
    const li = careersGroup()
    expect(sectionOf(li)).toBe(workspaceSectionLabel(role))
    const parent = li.querySelector(`button[aria-label="${LABEL}"]`) as HTMLElement
    expect(destinationOf(parent)).toBe(embedded)
    const rows = careersSubRows()
    expect(rows.map((b) => b.getAttribute("aria-label"))).toEqual(MOVED)
    expect(rows.map(destinationOf)).toEqual(MOVED_SEG.map((seg) => `${embedded}/${seg}`))
    expect(keyWarnings()).toEqual([])
  })

  it("Blueprint a role is a Talent Studio row on its existing route", () => {
    renderSidebar(role, `/${role}/talent-studio`)
    expandAll()
    const bp = groupRows().find((b) => b.getAttribute("aria-label") === "Blueprint a role") as HTMLElement
    expect(destinationOf(bp)).toBe(`${embedded}/blueprint`)
  })

  it("every row renders once with a distinct destination and no duplicate-key warning", () => {
    renderSidebar(role, `/${role}/talent-studio`)
    expandAll()
    const rows = [...groupRows(), ...careersSubRows()]
    const dests = rows.map(destinationOf)
    expect(new Set(dests).size).toBe(dests.length)
    const labels = rows.map((b) => b.getAttribute("aria-label"))
    expect(new Set(labels).size).toBe(labels.length)
    expect(keyWarnings()).toEqual([])
  })

  it.each([
    ["pathway", "Pathway"],
    ["blueprint", "Blueprint a role"],
    ["target", "Fit a JD"],
    ["coach", "Coaching"],
  ])("at <base>/careers-jobs/%s only the %s row is active", (seg, label) => {
    renderSidebar(role, `${embedded}/${seg}`)
    expandAll()
    expect(activeSubLabels()).toEqual([label])
    const careers = screen.getAllByRole("button", { name: LABEL })
    expect(careers.filter((r) => r.getAttribute("data-active") === "true")).toEqual([])
  })

  it("at Careers, Jobs & Salary itself, and on a fit under it, only the Careers, Jobs & Salary row is active (no sub row)", () => {
    for (const path of [embedded, `${embedded}/fit/abc`]) {
      const { unmount } = renderSidebar(role, path)
      expandAll()
      expect(activeSubLabels()).toEqual([])
      const active = screen.getAllByRole("button", { name: LABEL }).filter((r) => r.getAttribute("data-active") === "true")
      expect(active.map(destinationOf)).toEqual([embedded])
      unmount()
    }
  })

  it("the vertical's own Careers, Jobs & Salary row is not in the sidebar while the moved row is", () => {
    renderSidebar(role, `${embedded}/coach`)
    expandAll()
    const rows = screen.getAllByRole("button", { name: LABEL })
    expect(rows).toHaveLength(1)
    expect(rows.map(destinationOf)).toEqual([embedded])
  })
})
