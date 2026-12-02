/**
 * @jest-environment jsdom
 *
 * FE-TS-MENU — the two "Careers and Jobs" rows in the REAL sidebar renderer.
 *
 * An entitled manager/practitioner has a "Careers and Jobs" row in My Workspace
 * (the vertical's own page) and one in the Talent Studio group (the embedded
 * page). SidebarScaffold keys rows by `to || label`, and a group has no `to`, so
 * the question is whether the two collide. This renders UnifiedLayout through
 * the real SidebarScaffold and checks: both rows exist, distinct destinations,
 * no React duplicate-key warning, and exactly the right row is active.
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

const LABEL = "Careers and Jobs"
// FE-TS-CJ-SUB: the Job Fit sub-menu under Careers and Jobs, in the vertical's order.
const SUB = ["Pathway", "Blueprint a role", "Fit a JD", "Coaching"]
const SUB_SEG = ["pathway", "blueprint", "target", "coach"]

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

describe.each(["manager", "practitioner"] as UserRole[])("%s: two Careers and Jobs rows in the real sidebar", (role) => {
  const embedded = `/${role}/talent-studio/careers-jobs`
  const vertical = "/vertical/job-fit/home"

  it("renders both, with distinct destinations, and no duplicate-key warning", () => {
    renderSidebar(role, `/${role}/talent-studio`)
    expandAll()
    const rows = screen.getAllByRole("button", { name: LABEL })
    expect(rows).toHaveLength(2)
    const dests = rows.map(destinationOf).sort()
    expect(dests).toEqual([embedded, vertical].sort())
    expect(keyWarnings()).toEqual([])
  })

  it.each([
    [embedded, embedded],
    [`${embedded}/fit/abc`, embedded],
  ])("at %s only the Talent Studio row is active", (path, expectActive) => {
    renderSidebar(role, path)
    expandAll()
    const rows = screen.getAllByRole("button", { name: LABEL })
    expect(rows).toHaveLength(2)
    const active = rows.filter((r) => r.getAttribute("data-active") === "true")
    expect(active.map(destinationOf)).toEqual([expectActive])
    expect(keyWarnings()).toEqual([])
  })

  it("at the vertical's own page only the My Workspace row is active", () => {
    renderSidebar(role, vertical)
    expandAll()
    const rows = screen.getAllByRole("button", { name: LABEL })
    expect(rows).toHaveLength(2)
    const active = rows.filter((r) => r.getAttribute("data-active") === "true")
    expect(active.map(destinationOf)).toEqual([vertical])
    expect(keyWarnings()).toEqual([])
  })

  it("the Talent Studio group's children and the sections are rendered once each, in order", () => {
    renderSidebar(role, embedded)
    expandAll()
    const group = screen.getByRole("button", { name: "Talent Studio" }).closest("li") as HTMLElement
    const labels = Array.from(group.querySelectorAll('[data-sidebar="menu-sub-item"]')).map((li) => li.textContent)
    expect(labels.slice(0, 7)).toEqual(["Overview", LABEL, ...SUB, "Roles"])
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
const activeLabels = () =>
  groupRows()
    .filter((b) => b.getAttribute("data-active") === "true")
    .map((b) => b.getAttribute("aria-label"))

describe.each(["manager", "practitioner"] as UserRole[])("%s: Careers and Jobs sub-pages in the real sidebar (FE-TS-CJ-SUB)", (role) => {
  const embedded = `/${role}/talent-studio/careers-jobs`

  it("the four rows follow Careers and Jobs, in order, each opening in place under the role's talent-studio prefix", () => {
    renderSidebar(role, `/${role}/talent-studio`)
    expandAll()
    const rows = groupRows()
    const labels = rows.map((b) => b.getAttribute("aria-label"))
    expect(labels.slice(1, 6)).toEqual([LABEL, ...SUB])
    const dests = rows.slice(1, 6).map(destinationOf)
    expect(dests).toEqual([embedded, ...SUB_SEG.map((seg) => `${embedded}/${seg}`)])
    for (const d of dests) expect(d.startsWith(`/${role}/talent-studio/`)).toBe(true)
    expect(dests.some((d) => d.startsWith("/vertical/"))).toBe(false)
  })

  it("every row renders once with a distinct destination and no duplicate-key warning", () => {
    renderSidebar(role, `/${role}/talent-studio`)
    expandAll()
    const rows = groupRows()
    const dests = rows.map(destinationOf)
    expect(new Set(dests).size).toBe(dests.length)
    const labels = rows.map((b) => b.getAttribute("aria-label"))
    expect(new Set(labels).size).toBe(labels.length)
    expect(keyWarnings()).toEqual([])
  })

  // (c) the Pathway row on its EXISTING route.
  it("at <base>/careers-jobs/pathway only the Pathway row is active, not Careers and Jobs", () => {
    renderSidebar(role, `${embedded}/pathway`)
    expandAll()
    expect(activeLabels()).toEqual(["Pathway"])
    expect(keyWarnings()).toEqual([])
  })

  it.each([
    ["blueprint", "Blueprint a role"],
    ["target", "Fit a JD"],
    ["coach", "Coaching"],
  ])("at <base>/careers-jobs/%s only the %s row is active", (seg, label) => {
    renderSidebar(role, `${embedded}/${seg}`)
    expandAll()
    expect(activeLabels()).toEqual([label])
  })

  it("at Careers and Jobs itself, and on a fit under it, only Careers and Jobs is active (no sub row, none dropped)", () => {
    for (const path of [embedded, `${embedded}/fit/abc`]) {
      const { unmount } = renderSidebar(role, path)
      expandAll()
      expect(activeLabels()).toEqual([LABEL])
      expect(groupRows().map((b) => b.getAttribute("aria-label"))).toEqual(expect.arrayContaining([LABEL, ...SUB]))
      unmount()
    }
  })

  it("the My Workspace Careers and Jobs shortcut is unchanged and still opens the vertical home; nothing else of the group is active on a sub-page", () => {
    renderSidebar(role, `${embedded}/coach`)
    expandAll()
    const rows = screen.getAllByRole("button", { name: LABEL })
    expect(rows).toHaveLength(2)
    expect(rows.map(destinationOf).sort()).toEqual([embedded, "/vertical/job-fit/home"].sort())
    expect(rows.filter((r) => r.getAttribute("data-active") === "true")).toEqual([])
  })
})
