/**
 * @jest-environment jsdom
 *
 * BR-4 — Career Fit's entry into Team fit. Pins who is offered the link and
 * where it goes. The link is navigation only: no subject, no request of its own.
 *
 * The gate is Team fit's own (menu row for the role AND `job_fit_v2` AND the
 * build flag), so the matrix below is that gate, not a new rule.
 */
import fs from "fs"
import path from "path"
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { ROUTES } from "@/constants/routes"
import { AuthContext } from "@/context/auth-context"
import type { AuthContextValue } from "@/types/auth"

let mockRole: string | undefined = "user"
let mockV2 = true
let mockBuild = true

jest.mock("@/hooks/job-fit/useSavedJobs", () => ({
  useSavedJobsEnabled: () => mockV2,
}))
jest.mock("@/constants/teamFit", () => ({
  get TEAM_FIT_BUILD_ENABLED() {
    return mockBuild
  },
}))

import { TeamFitEntry } from "../TeamFitEntry"

function mount() {
  return render(
    <AuthContext.Provider
      value={(mockRole === undefined ? { user: null } : { user: { role: mockRole } }) as unknown as AuthContextValue}
    >
      <MemoryRouter>
        <TeamFitEntry />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  mockRole = "user"
  mockV2 = true
  mockBuild = true
})

describe("BR-4 — who is offered the entry", () => {
  it.each([
    ["user", false],
    ["company-admin", false],
    ["distributor", false],
    ["super-admin", false],
    ["manager", true],
    ["practitioner", true],
  ])("role %s: shown = %s", (role, shown) => {
    mockRole = role
    const { container } = mount()
    if (shown) expect(screen.getByRole("link")).toBeInTheDocument()
    else expect(container).toBeEmptyDOMElement()
  })

  it("an unknown role or no signed-in user sees nothing", () => {
    mockRole = "root"
    expect(mount().container).toBeEmptyDOMElement()
    mockRole = undefined
    expect(mount().container).toBeEmptyDOMElement()
  })

  it("is hidden from a manager when job_fit_v2 is off", () => {
    mockRole = "manager"
    mockV2 = false
    expect(mount().container).toBeEmptyDOMElement()
  })

  it("is hidden from a manager when the build does not offer Team fit", () => {
    mockRole = "manager"
    mockBuild = false
    expect(mount().container).toBeEmptyDOMElement()
  })
})

describe("BR-4 — where it goes", () => {
  it("a manager's link opens the manager Team fit page", () => {
    mockRole = "manager"
    mount()
    const a = screen.getByRole("link", { name: "See fit for someone on your team" })
    expect(a).toHaveAttribute("href", ROUTES.MANAGER.TEAM_FIT)
    expect(a.getAttribute("href")).toBe("/manager/team-fit")
  })

  it("a practitioner's link opens the practitioner Team fit page", () => {
    mockRole = "practitioner"
    mount()
    const a = screen.getByRole("link", { name: "See fit for one of your clients" })
    expect(a).toHaveAttribute("href", ROUTES.PRACTITIONER.TEAM_FIT)
    expect(a.getAttribute("href")).toBe("/practitioner/team-fit")
  })

  it("carries no subject: the href has no query or person", () => {
    mockRole = "manager"
    mount()
    expect(screen.getByRole("link").getAttribute("href")).not.toMatch(/[?#:]/)
  })
})

describe("BR-4 — it is mounted on Career Fit", () => {
  it("MatchesPage renders the entry", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../MatchesPage.tsx"), "utf8")
    expect(src).toMatch(/<TeamFitEntry \/>/)
  })
})

describe("BR-4 — no AuthProvider", () => {
  it("draws nothing instead of throwing (pages rendered without a provider)", () => {
    const { container } = render(
      <MemoryRouter>
        <TeamFitEntry />
      </MemoryRouter>,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
