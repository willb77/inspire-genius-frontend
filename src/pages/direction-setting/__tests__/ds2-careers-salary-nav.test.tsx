/**
 * DS-2.careers-salary — the pill row and the menu sub-links under the compact layout.
 *
 * With `goals_compact_layout` ON the "Career areas" pill reads "Career Areas and
 * Salary" and "What it pays" is not listed (each area's pay is on its own row).
 * With it OFF — and while it loads, errors or 404s — the lists are today's, the very
 * same array. Pinned over the REAL switch hook with a mocked service.
 */
import { render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { DIRECTION_SETTING_COMPACT_TOOLS, DIRECTION_SETTING_TOOLS } from "@/constants/vertical-subnav"
import { getUserWorkspaceNavItems } from "@/constants/navigation"
import { ROUTES } from "@/constants/routes"

const mockSwitch = jest.fn()
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}))

import { DirectionSettingNav } from "../DirectionSettingNav"

function renderNav() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[ROUTES.DIRECTION_SETTING.CAREERS]}>
        <DirectionSettingNav />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const pills = () => screen.getAllByRole("link").map((a) => a.textContent)

beforeEach(() => {
  jest.clearAllMocks()
  mockSwitch.mockResolvedValue(false)
})

describe("the lists", () => {
  it("the compact list is today's list with Career areas renamed and What it pays removed, in the same order", () => {
    const expected = DIRECTION_SETTING_TOOLS.filter((t) => t.to !== ROUTES.DIRECTION_SETTING.SALARY).map((t) => [
      t.to === ROUTES.DIRECTION_SETTING.CAREERS ? "Career Areas and Salary" : t.label,
      t.to,
    ])
    expect(DIRECTION_SETTING_COMPACT_TOOLS.map((t) => [t.label, t.to])).toEqual(expected)
    expect(DIRECTION_SETTING_COMPACT_TOOLS.map((t) => t.label)).not.toContain("What it pays")
    expect(DIRECTION_SETTING_COMPACT_TOOLS.map((t) => t.to)).not.toContain(ROUTES.DIRECTION_SETTING.SALARY)
    expect(DIRECTION_SETTING_COMPACT_TOOLS.length).toBe(DIRECTION_SETTING_TOOLS.length - 1)
  })

  it("today's list is untouched: Career areas and What it pays are both still there", () => {
    const labels = DIRECTION_SETTING_TOOLS.map((t) => t.label)
    expect(labels).toContain("Career areas")
    expect(labels).toContain("What it pays")
    expect(labels).not.toContain("Career Areas and Salary")
  })

  it("the user workspace menu (HS-3): My Journey's sub-links are the sidebar-only pair in both variants, not either pill list", () => {
    const journey = (items: ReturnType<typeof getUserWorkspaceNavItems>) => items.find((i) => i.label === "My Journey")!
    for (const compact of [undefined, false, true]) {
      const kids = journey(getUserWorkspaceNavItems(compact)).children!
      expect(kids).not.toBe(DIRECTION_SETTING_TOOLS)
      expect(kids).not.toBe(DIRECTION_SETTING_COMPACT_TOOLS)
      expect(kids.map((c) => c.label)).toEqual(["My journey", "Careers, Jobs & Salary"])
    }
  })
})

describe("the in-page pill row", () => {
  it("OFF: today's pills, including Career areas and What it pays", async () => {
    renderNav()
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(pills()).toEqual(DIRECTION_SETTING_TOOLS.map((t) => t.label))
    expect(pills()).toContain("What it pays")
  })

  it("loading and a 404 read as OFF", async () => {
    mockSwitch.mockReturnValue(new Promise(() => undefined))
    const view = renderNav()
    expect(pills()).toEqual(DIRECTION_SETTING_TOOLS.map((t) => t.label))
    view.unmount()
    mockSwitch.mockRejectedValue({ isAxiosError: true, response: { status: 404 } })
    renderNav()
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(pills()).toEqual(DIRECTION_SETTING_TOOLS.map((t) => t.label))
  })

  it("ON: Career Areas and Salary replaces Career areas, and What it pays is gone", async () => {
    mockSwitch.mockResolvedValue(true)
    renderNav()
    await screen.findByRole("link", { name: "Career Areas and Salary" })
    expect(pills()).toEqual(DIRECTION_SETTING_COMPACT_TOOLS.map((t) => t.label))
    expect(screen.queryByRole("link", { name: "What it pays" })).toBeNull()
    expect(screen.queryByRole("link", { name: "Career areas" })).toBeNull()
    expect(screen.getByRole("link", { name: "Career Areas and Salary" })).toHaveAttribute("href", ROUTES.DIRECTION_SETTING.CAREERS)
  })
})
