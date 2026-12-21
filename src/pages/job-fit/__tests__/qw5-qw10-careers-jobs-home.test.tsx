/**
 * @jest-environment jsdom
 *
 * QW10 — the Careers, Jobs & Salary role list shows the top 7 plus "Show all", the
 * saved target pinned first; the plain Job Fit page is untouched.
 * QW5 — an empty Favorites collapses to one line; the explainer is folded.
 */
import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { FitMatch } from "@/types/job-fit"
import { previewRows } from "@/lib/job-fit/matchesPreview"
import FitPurpose from "../FitPurpose"

const mockMatches = jest.fn()
jest.mock("@/hooks/job-fit/useFitMatches", () => ({
  useFitMatches: () => mockMatches(),
}))
jest.mock("@/hooks/switches/useJobFitComponentsEnabled", () => ({ useJobFitComponentsEnabled: () => false }))
jest.mock("@/hooks/job-fit/useFitComponents", () => ({ useFitComponents: () => ({ data: undefined, isError: false }) }))
jest.mock("../ManagerFitViewsNotice", () => ({ ManagerFitViewsNotice: () => null }))
jest.mock("../FitHistoryPanel", () => ({ FitHistoryPanel: () => <p>HISTORY</p> }))

const mockSavedOn = jest.fn()
const mockTargetsOn = jest.fn()
const mockMine = jest.fn()
jest.mock("@/hooks/job-fit/useSavedJobs", () => ({
  useSavedJobsEnabled: () => mockSavedOn(),
  useSavedJobs: () => ({ isSuccess: true, isLoading: false, isError: false, data: [] }),
  useRemoveSavedJob: () => ({ isPending: false, isError: false, mutate: jest.fn() }),
}))
jest.mock("@/hooks/switches/useGoalTargetsEnabled", () => ({ useGoalTargetsEnabled: () => mockTargetsOn() }))
jest.mock("@/hooks/goals/useGoalTargets", () => ({ useMyTargets: () => ({ data: mockMine() }) }))

import MatchesPage from "../MatchesPage"
import { FavoritesList } from "../FavoritesList"

const rows = (n: number): FitMatch[] =>
  Array.from({ length: n }, (_, i) => ({ jobId: `j${i}`, roleTitle: `Role ${i}`, fitScore: 90 - i, method: "gap" }) as unknown as FitMatch)

function renderPage(careers: boolean) {
  const qc = new QueryClient()
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <MatchesPage careersAndJobs={careers} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const titles = () => screen.queryAllByText(/^Role \d+$/).map((e) => e.textContent)

beforeEach(() => {
  mockMatches.mockReturnValue({ data: rows(20), isLoading: false, isError: false, gated: false, emptyReason: undefined })
  mockSavedOn.mockReturnValue(true)
  mockTargetsOn.mockReturnValue(true)
  mockMine.mockReturnValue([])
})

describe("previewRows", () => {
  it("keeps arrival order and cuts to 7", () => {
    expect(previewRows(rows(20), [], false).map((r) => r.jobId)).toEqual(["j0", "j1", "j2", "j3", "j4", "j5", "j6"])
  })
  it("pins the target first even from deep in the list, still 7 rows", () => {
    const out = previewRows(rows(20), ["j15"], false).map((r) => r.jobId)
    expect(out).toEqual(["j15", "j0", "j1", "j2", "j3", "j4", "j5"])
  })
  it("showAll returns every row", () => {
    expect(previewRows(rows(20), ["j15"], true)).toHaveLength(20)
  })
})

describe("Careers, Jobs & Salary matches list", () => {
  it("shows 7 and a Show all control that reveals the rest and folds back", () => {
    renderPage(true)
    expect(titles()).toHaveLength(7)
    fireEvent.click(screen.getByRole("button", { name: "Show all 20 roles" }))
    expect(titles()).toHaveLength(20)
    fireEvent.click(screen.getByRole("button", { name: "Show top 7 only" }))
    expect(titles()).toHaveLength(7)
  })
  it("pins the saved target at the top", () => {
    mockMine.mockReturnValue([{ jobId: "j15", goalId: "g" }])
    renderPage(true)
    expect(titles()[0]).toBe("Role 15")
  })
  it("no Show all when 7 or fewer", () => {
    mockMatches.mockReturnValue({ data: rows(7), isLoading: false, isError: false, gated: false })
    renderPage(true)
    expect(screen.queryByRole("button", { name: /Show all/ })).not.toBeInTheDocument()
  })
  it("the plain Job Fit page still lists every role", () => {
    renderPage(false)
    expect(titles()).toHaveLength(20)
    expect(screen.queryByRole("button", { name: /Show all/ })).not.toBeInTheDocument()
  })
})

describe("QW5 folds", () => {
  it("CF-5: the explainer is one sentence plus a closed 'What is this?' disclosure, on Careers, Jobs & Salary", () => {
    render(<FitPurpose careersAndJobs foldable />)
    const btn = screen.getByRole("button", { name: "What is this?" })
    expect(btn).toHaveAttribute("aria-expanded", "false")
    expect(screen.getByText(/^Careers, Jobs & Salary compares how you're wired/)).toBeInTheDocument()
    expect(screen.queryByText("What Careers, Jobs & Salary is for")).not.toBeInTheDocument()
    fireEvent.click(btn)
    expect(screen.getByText("What Careers, Jobs & Salary is for")).toBeInTheDocument()
  })
  it("an empty Favorites is one line, not a card", () => {
    render(
      <MemoryRouter>
        <FavoritesList />
      </MemoryRouter>,
    )
    expect(screen.getByTestId("favorites-empty-chip")).toHaveTextContent("No favorites yet")
    expect(screen.queryByRole("heading", { name: "Favorites" })).not.toBeInTheDocument()
  })
})
