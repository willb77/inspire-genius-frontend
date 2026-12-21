/**
 * @jest-environment jsdom
 *
 * BR-6 — "Choose a person" on Career Fit. Navigation only.
 *
 * Pins: who is offered it (BR-4's gate, reused), that the roster is requested
 * only when the control is opened, which people a practitioner is offered, that
 * the link carries an opaque id and never a name, and that the picker makes no
 * request to any scoring or matches route. Every name and id below is invented.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import { ROUTES } from "@/constants/routes"
import { AuthContext } from "@/context/auth-context"
import type { AuthContextValue } from "@/types/auth"

let mockRole: string | undefined = "manager"
let mockV2 = true
let mockBuild = true

jest.mock("@/hooks/job-fit/useSavedJobs", () => ({ useSavedJobsEnabled: () => mockV2 }))
jest.mock("@/constants/teamFit", () => ({
  get TEAM_FIT_BUILD_ENABLED() {
    return mockBuild
  },
}))

const mockRoster = jest.fn()
const mockMatches = jest.fn()
const mockOnDemand = jest.fn()
jest.mock("@/services/manager/development/growthService", () => ({
  getTeamDevelopmentRoster: () => mockRoster(),
  getMemberFitMatches: (...a: unknown[]) => mockMatches(...a),
  getMemberFitOnDemandRoles: (...a: unknown[]) => mockOnDemand(...a),
  scoreMemberFitOnDemand: (...a: unknown[]) => mockOnDemand(...a),
}))

import { TeamFitEntry } from "../TeamFitEntry"

const coverage = { prism: true, clifton: false, disc: false }
const card = (memberId: string | null, name: string, extra: Record<string, unknown> = {}) => ({
  memberId,
  name,
  title: "Sample Role",
  coverage,
  planStatus: "no_plan",
  ...extra,
})
const MANAGER_ROSTER = [card("m-aaa-1", "Ada Example"), card("m-bbb-2", "Ben Placeholder")]
const CLIENT_ROSTER = [
  card("m-ccc-3", "Cy Client", { clientId: "c-1", connected: true }),
  card(null, "Dee Unconnected", { clientId: "c-2", connected: false }),
]
const ORG_FALLBACK_ROSTER = [card("m-ddd-4", "Eve Orgmember"), card("m-eee-5", "Fay Orgmember")]

const envelope = (data: unknown) => Promise.resolve({ data: { data } })

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider
        value={(mockRole === undefined ? { user: null } : { user: { role: mockRole } }) as unknown as AuthContextValue}
      >
        <MemoryRouter>
          <TeamFitEntry />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
}

async function openPicker(name: RegExp = /Choose a (person|client)/) {
  fireEvent.click(screen.getByRole("button", { name }))
  await waitFor(() => expect(screen.queryByText("Loading your list…")).toBeNull())
}

beforeEach(() => {
  mockRole = "manager"
  mockV2 = true
  mockBuild = true
  mockRoster.mockReset().mockImplementation(() => envelope(MANAGER_ROSTER))
  mockMatches.mockReset()
  mockOnDemand.mockReset()
})

describe("BR-6 — who is offered the picker (BR-4's gate, reused)", () => {
  it.each([
    ["user", false],
    ["company-admin", false],
    ["distributor", false],
    ["super-admin", false],
    ["manager", true],
    ["practitioner", true],
  ])("role %s: picker shown = %s", (role, shown) => {
    mockRole = role
    mount()
    const btn = screen.queryByRole("button", { name: /Choose a (person|client)/ })
    if (shown) expect(btn).toBeInTheDocument()
    else expect(btn).toBeNull()
  })

  it("is hidden when job_fit_v2 is off", () => {
    mockV2 = false
    mount()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("is hidden when the build does not offer Team fit", () => {
    mockBuild = false
    mount()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("BR-4's plain link is still there beside it", () => {
    mount()
    expect(screen.getByRole("link", { name: "See fit for someone on your team" })).toHaveAttribute(
      "href",
      ROUTES.MANAGER.TEAM_FIT,
    )
  })
})

describe("BR-6 — the roster is requested only when the control is opened", () => {
  it("not on mount; once on open; not again on close and reopen", async () => {
    mount()
    await act(async () => {})
    expect(mockRoster).not.toHaveBeenCalled()
    await openPicker()
    expect(mockRoster).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole("button", { name: "Choose a person" }))
    await openPicker()
    expect(mockRoster).toHaveBeenCalledTimes(1)
  })
})

describe("BR-6 — a manager", () => {
  it("is offered their roster by name and title, linking to their Team fit with an opaque id", async () => {
    mount()
    await openPicker()
    const ada = screen.getByRole("link", { name: /Ada Example/ })
    expect(ada).toHaveAttribute("href", "/manager/team-fit?member=m-aaa-1")
    expect(ada.getAttribute("href")).toBe(`${ROUTES.MANAGER.TEAM_FIT}?member=m-aaa-1`)
    expect(ada.getAttribute("href")).not.toMatch(/Ada|Example/)
    expect(screen.getByRole("link", { name: /Ben Placeholder/ })).toHaveAttribute("href", "/manager/team-fit?member=m-bbb-2")
  })

  it("an id that needs escaping is encoded, so it cannot add a parameter", async () => {
    mockRoster.mockImplementation(() => envelope([card("x&member=y #1", "Gus Escape")]))
    mount()
    await openPicker()
    expect(screen.getByRole("link", { name: /Gus Escape/ }).getAttribute("href")).toBe(
      "/manager/team-fit?member=x%26member%3Dy%20%231",
    )
  })

  it("an empty roster says so and lists nobody", async () => {
    mockRoster.mockImplementation(() => envelope([]))
    mount()
    await openPicker()
    expect(screen.getByText(/You have no team members in Team Development Studio yet/)).toBeInTheDocument()
  })

  it("a failed roster is an alert with a retry, not an empty list", async () => {
    mockRoster.mockImplementationOnce(() => Promise.reject(new Error("down")))
    mount()
    await openPicker()
    expect(screen.getByRole("alert")).toHaveTextContent(/not an empty list/)
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByRole("link", { name: /Ada Example/ })).toBeInTheDocument()
  })
})

describe("BR-6 — a practitioner", () => {
  beforeEach(() => {
    mockRole = "practitioner"
  })

  it("with connected client cards: is offered those clients, under the practitioner path", async () => {
    mockRoster.mockImplementation(() => envelope(CLIENT_ROSTER))
    mount()
    await openPicker(/Choose a client/)
    const cy = screen.getByRole("link", { name: /Cy Client/ })
    expect(cy).toHaveAttribute("href", "/practitioner/team-fit?member=m-ccc-3")
    expect(cy.getAttribute("href")).not.toMatch(/^\/manager/)
  })

  it("a client with no account (member id null) is not listed", async () => {
    mockRoster.mockImplementation(() => envelope(CLIENT_ROSTER))
    mount()
    await openPicker(/Choose a client/)
    expect(screen.queryByText(/Dee Unconnected/)).toBeNull()
    expect(screen.getAllByRole("link", { name: /.*/ }).filter((a) => a.getAttribute("href")?.includes("member="))).toHaveLength(1)
  })

  it("with an organisation roster (no client cards, the server's fallback): offers no names", async () => {
    mockRoster.mockImplementation(() => envelope(ORG_FALLBACK_ROSTER))
    mount()
    await openPicker(/Choose a client/)
    expect(screen.queryByText(/Orgmember/)).toBeNull()
    expect(screen.queryByRole("list")).toBeNull()
    expect(screen.getByText(/None of your clients are connected yet/)).toBeInTheDocument()
    // BR-4's plain link is still the way in.
    expect(screen.getByRole("link", { name: "See fit for one of your clients" })).toHaveAttribute(
      "href",
      ROUTES.PRACTITIONER.TEAM_FIT,
    )
  })

  it("with no clients at all: no names, same note", async () => {
    mockRoster.mockImplementation(() => envelope([]))
    mount()
    await openPicker(/Choose a client/)
    expect(screen.getByText(/None of your clients are connected yet/)).toBeInTheDocument()
  })

  it("a mixed list (a client and organisation cards): only the client is offered", async () => {
    mockRoster.mockImplementation(() =>
      envelope([...ORG_FALLBACK_ROSTER, card("m-ccc-3", "Cy Client", { clientId: "c-1", connected: true })]),
    )
    mount()
    await openPicker(/Choose a client/)
    expect(screen.getByRole("link", { name: /Cy Client/ })).toBeInTheDocument()
    expect(screen.queryByText(/Orgmember/)).toBeNull()
  })
})

describe("BR-6 — the picker is navigation only", () => {
  it.each(["manager", "practitioner"])("%s: opening it and listing people requests no matches and no scoring", async (role) => {
    mockRole = role
    mockRoster.mockImplementation(() => envelope(role === "manager" ? MANAGER_ROSTER : CLIENT_ROSTER))
    mount()
    await openPicker()
    expect(mockRoster).toHaveBeenCalledTimes(1)
    expect(mockMatches).not.toHaveBeenCalled()
    expect(mockOnDemand).not.toHaveBeenCalled()
  })
})
