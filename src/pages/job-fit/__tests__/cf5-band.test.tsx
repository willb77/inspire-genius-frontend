/**
 * @jest-environment jsdom
 *
 * CF-5 (3.5, 3.6) — the consolidated band on Careers, Jobs & Salary: every tool
 * link in ONE row (same gates, same destinations), "Your fit reports" as the
 * latest report + View history, Favorites as a closed "Favorites · N" while it
 * has entries. Loading / error / empty states keep their words.
 */
import { fireEvent, render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

let mockAccess: Record<string, boolean> = {}
jest.mock("@/verticals/core", () => ({
  useVerticalAccess: (key: string) => ({ hasAccess: !!mockAccess[key], isLoading: false, enabledVerticals: [] }),
}))
jest.mock("@/hooks/career-exercise/useCounselorCareerExercise", () => ({
  useCareerExerciseSwitch: () => "on",
}))
jest.mock("../MatchesPage", () => ({ __esModule: true, default: () => <p>JOBS-LIST</p> }))
jest.mock("@/hooks/career-discovery/useCareerDiscovery", () => ({
  discoveryErrorMessage: () => "Discovery could not load.",
  useDiscoveryStatus: () => ({ data: { enabled: true } }),
  useDiscoveryJourney: () => ({ data: { mayProceed: true } }),
  useDiscoveryCareers: () => ({ data: { families: [{ family: "People & Care", affinity: 82.4 }] } }),
}))

const mockHistory = jest.fn()
jest.mock("@/hooks/job-fit/useFitHistory", () => ({
  useFitHistory: () => mockHistory(),
  useSaveFitReport: () => ({ mutateAsync: jest.fn(), isPending: false }),
}))
const mockSaved = jest.fn()
jest.mock("@/hooks/job-fit/useSavedJobs", () => ({
  useSavedJobsEnabled: () => true,
  useSavedJobs: () => mockSaved(),
  useRemoveSavedJob: () => ({ isPending: false, isError: false, mutate: jest.fn() }),
}))
jest.mock("@/hooks/switches/useGoalTargetsEnabled", () => ({ useGoalTargetsEnabled: () => false }))
jest.mock("@/hooks/goals/useGoalTargets", () => ({ useMyTargets: () => ({ data: [] }) }))

import JobFitHome from "../JobFitHome"

const ROWS = [
  { id: "s1", source: "detail", jobId: "j1", roleTitle: "Ops Lead", fitScore: 77, computedAt: "2026-09-09T12:00:00Z" },
  { id: "s2", source: "matches", jobId: null, roleTitle: null, fitScore: null, computedAt: "2026-09-08T12:00:00Z" },
  { id: "s3", source: "matches", jobId: null, roleTitle: null, fitScore: null, computedAt: "2026-09-07T12:00:00Z" },
]

function renderHome() {
  return render(
    <MemoryRouter>
      <JobFitHome />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  mockAccess = { "career-discovery": true, "direction-setting": true }
  mockHistory.mockReturnValue({ data: ROWS, isLoading: false, isError: false })
  mockSaved.mockReturnValue({ isSuccess: true, isLoading: false, isError: false, data: [] })
})

describe("the band", () => {
  test("all five tool links sit in ONE row, each with its destination", () => {
    renderHome()
    const row = screen.getByRole("navigation", { name: "Next steps" })
    const links = within(row).getAllByRole("link")
    // Mutation: a link dropped (or the interview tools left out of the row) turns this red.
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Career Pathway", "/vertical/job-fit/pathway"],
      ["Learning and Education", "/vertical/career-discovery/education"],
      ["Career exploration", "/vertical/career-discovery/exercise"],
      ["Interview prep", "/vertical/direction-setting/interview"],
      ["Practise answers", "/vertical/direction-setting/rehearse"],
    ])
  })

  test("gates are as before: no Direction Setting → no interview links; no Discovery → no learning or exploration", () => {
    mockAccess = { "direction-setting": false, "career-discovery": false }
    renderHome()
    const links = within(screen.getByRole("navigation", { name: "Next steps" })).getAllByRole("link")
    expect(links.map((a) => a.textContent)).toEqual(["Career Pathway"])
    expect(screen.queryByText("Fields that suit you")).not.toBeInTheDocument()
  })

  test("the band comes before the jobs, and keeps the fields entry", () => {
    renderHome()
    const text = document.body.textContent ?? ""
    expect(text.indexOf("Career Pathway")).toBeLessThan(text.indexOf("JOBS-LIST"))
    expect(text.indexOf("Your fit reports")).toBeLessThan(text.indexOf("JOBS-LIST"))
    expect(screen.getByRole("list", { name: "Fields that suit you" })).toBeInTheDocument()
  })
})

describe("Your fit reports (3.6)", () => {
  test("latest report only; View history opens the rest; the #fit-reports anchor is kept", () => {
    const { container } = renderHome()
    expect(container.querySelector("#fit-reports")).not.toBeNull()
    const panel = container.querySelector("#fit-reports") as HTMLElement
    expect(within(panel).getAllByRole("link")).toHaveLength(1)
    expect(within(panel).getByText("Ops Lead")).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole("button", { name: "View history (2 more)" }))
    expect(within(panel).getAllByRole("link")).toHaveLength(3)
  })

  test("empty and error words are unchanged", () => {
    mockHistory.mockReturnValue({ data: [], isLoading: false, isError: false })
    const { unmount } = renderHome()
    expect(screen.getByText(/No fit reports yet/)).toBeInTheDocument()
    unmount()
    mockHistory.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    renderHome()
    expect(screen.getByText("We couldn't load your fit reports right now.")).toBeInTheDocument()
  })
})

describe("Favorites in the band (3.5)", () => {
  const FAVS = [
    { jobId: "f1", roleTitle: "Welder" },
    { jobId: "f2", roleTitle: "Nurse" },
  ]
  test("a non-empty list is 'Favorites · N', closed; opening shows the same rows", () => {
    mockSaved.mockReturnValue({ isSuccess: true, isLoading: false, isError: false, data: FAVS })
    renderHome()
    const toggle = screen.getByRole("button", { name: /Favorites\s*· 2/ })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(screen.queryByText("Welder")).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(screen.getByRole("link", { name: "Welder" })).toHaveAttribute("href", "/vertical/job-fit/fit/f1")
    expect(screen.getByRole("link", { name: "Nurse" })).toBeInTheDocument()
  })

  test("empty stays the one-line chip; an error is still said out loud, never folded away", () => {
    renderHome()
    expect(screen.getByTestId("favorites-empty-chip")).toHaveTextContent("No favorites yet")
    mockSaved.mockReturnValue({ isSuccess: false, isLoading: false, isError: true, error: new Error("x"), data: undefined })
    const { container } = renderHome()
    expect(container.querySelector("#favorites-heading")).not.toBeNull()
    expect(screen.getAllByRole("alert").some((e) => /Couldn't load your favorites/.test(e.textContent ?? ""))).toBe(true)
  })
})
