/**
 * @jest-environment jsdom
 *
 * BR-6 — Team fit opens one member's row from `?member=<id>`.
 *
 * The id is untrusted input: it opens a row only when it equals a member id on
 * the roster the page itself loaded. Opening goes through the ordinary row, so
 * every existing state wording is the same. With no parameter the page is as
 * before. Every name and id is invented.
 */
import { act, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import type { ReactNode } from "react"

jest.mock("@/services/job-fit/savedJobs.service", () => ({
  getSavedJobsEnabled: () => Promise.resolve(true),
  getSavedJobs: () => Promise.resolve([]),
  saveJob: jest.fn(),
  removeSavedJob: jest.fn(),
}))
jest.mock("@/constants/teamFit", () => ({ TEAM_FIT_BUILD_ENABLED: true, TEAM_FIT_PAGE_SIZE: 25 }))

const mockRoster = jest.fn()
const mockFitMatches = jest.fn()
jest.mock("@/services/manager/development/growthService", () => ({
  getTeamDevelopmentRoster: () => mockRoster(),
  getMemberFitMatches: (memberId: string) => mockFitMatches(memberId),
  getMemberFitOnDemandRoles: () => Promise.resolve({ data: { data: { state: "off", roles: [] } } }),
  scoreMemberFitOnDemand: () => Promise.reject(new Error("never scores")),
}))

import TeamFitBody from "../TeamFitBody"

const coverage = { prism: true, clifton: false, disc: false }
const ROSTER = [
  { memberId: "member-0001", name: "Ada Example", title: "Sample Analyst", coverage, planStatus: "no_plan" },
  { memberId: "member-0002", name: "Ben Placeholder", coverage, planStatus: "no_plan" },
  { memberId: "member-0003", name: "Cy Fixture", coverage, planStatus: "no_plan" },
]
const envelope = (data: unknown) => Promise.resolve({ data: { data } })

async function mount(search: string, audience: "manager" | "practitioner" = "manager") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/x${search}`]}>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  render(<TeamFitBody audience={audience} />, { wrapper })
  await act(async () => {})
}
const rowOf = (name: string) => screen.getByText(name).closest("li") as HTMLElement

beforeEach(() => {
  mockRoster.mockReset().mockImplementation(() => envelope(ROSTER))
  mockFitMatches.mockReset().mockImplementation(() => envelope({ state: "not_shared" }))
})

describe("BR-6 — ?member= opens the matching row", () => {
  it("opens that member's row and requests that member's matches only, once", async () => {
    await mount("?member=member-0002")
    await screen.findByText("Ben Placeholder")
    expect(screen.getByRole("button", { name: "Hide matches for Ben Placeholder" })).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("button", { name: "Show matches for Ada Example" })).toHaveAttribute("aria-expanded", "false")
    await waitFor(() => expect(mockFitMatches).toHaveBeenCalledTimes(1))
    expect(mockFitMatches.mock.calls).toEqual([["member-0002"]])
    expect(mockRoster).toHaveBeenCalledTimes(1)
  })

  it("the opened row draws through the ordinary state path (not-shared wording unchanged)", async () => {
    await mount("?member=member-0001")
    await screen.findByText("Ada Example")
    await waitFor(() => expect(within(rowOf("Ada Example")).queryByText("Loading matches…")).toBeNull())
    expect(within(rowOf("Ada Example")).queryByRole("button", { name: /Hide matches/ })).toBeInTheDocument()
    expect(within(rowOf("Ben Placeholder")).queryByText(/shared/i)).toBeNull()
  })

  it("a failed load of the opened row is the usual alert with a retry", async () => {
    mockFitMatches.mockImplementation(() => Promise.reject(new Error("down")))
    await mount("?member=member-0003")
    const alert = await within(await screen.findByText("Cy Fixture").then(() => rowOf("Cy Fixture"))).findByRole("alert")
    expect(alert).toBeInTheDocument()
    expect(within(rowOf("Cy Fixture")).getByRole("button", { name: "Try again" })).toBeInTheDocument()
  })

  it("an id that is not on the roster opens nothing, requests nothing, and shows no error", async () => {
    await mount("?member=member-9999")
    await screen.findByText("Ada Example")
    for (const n of ["Ada Example", "Ben Placeholder", "Cy Fixture"]) {
      expect(screen.getByRole("button", { name: `Show matches for ${n}` })).toHaveAttribute("aria-expanded", "false")
    }
    expect(screen.queryByRole("alert")).toBeNull()
    expect(mockFitMatches).not.toHaveBeenCalled()
  })

  it("a name in the parameter is not matched (ids only)", async () => {
    await mount("?member=Ada%20Example")
    await screen.findByText("Ada Example")
    expect(screen.getByRole("button", { name: "Show matches for Ada Example" })).toHaveAttribute("aria-expanded", "false")
    expect(mockFitMatches).not.toHaveBeenCalled()
  })

  it("an empty parameter opens nothing", async () => {
    await mount("?member=")
    await screen.findByText("Ada Example")
    expect(mockFitMatches).not.toHaveBeenCalled()
  })

  it("works under the practitioner audience too, and its member link stays on the practitioner path", async () => {
    await mount("?member=member-0001", "practitioner")
    await screen.findByText("Ada Example")
    expect(screen.getByRole("button", { name: "Hide matches for Ada Example" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Open Ada Example in Client Development Studio/ }).getAttribute("href")).toMatch(
      /^\/practitioner\//,
    )
  })

  it("an opened member beyond the first page is still drawn", async () => {
    const LONG = Array.from({ length: 60 }, (_, i) => ({
      memberId: `member-${String(i).padStart(4, "0")}`,
      name: `Person Number${i}`,
      coverage,
      planStatus: "no_plan",
    }))
    mockRoster.mockImplementation(() => envelope(LONG))
    await mount("?member=member-0040")
    expect(await screen.findByRole("button", { name: "Hide matches for Person Number40" })).toBeInTheDocument()
    await waitFor(() => expect(mockFitMatches.mock.calls).toEqual([["member-0040"]]))
  })
})

describe("BR-6 — with no parameter the page is as it was", () => {
  it("nothing is opened and nothing is requested but the roster", async () => {
    await mount("")
    await screen.findByText("Ada Example")
    for (const n of ["Ada Example", "Ben Placeholder", "Cy Fixture"]) {
      expect(screen.getByRole("button", { name: `Show matches for ${n}` })).toHaveAttribute("aria-expanded", "false")
    }
    expect(mockRoster).toHaveBeenCalledTimes(1)
    expect(mockFitMatches).not.toHaveBeenCalled()
  })

  it("an unrelated parameter changes nothing", async () => {
    await mount("?foo=member-0001")
    await screen.findByText("Ada Example")
    expect(mockFitMatches).not.toHaveBeenCalled()
  })
})
