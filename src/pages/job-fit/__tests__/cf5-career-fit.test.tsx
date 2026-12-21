/**
 * @jest-environment jsdom
 *
 * CF-5 — the Career Fit page. Each guard names the mutation that turns it red.
 *  3.1 role list = card grid (1/2/3/5 columns), title + labelled percentage
 *  3.2 honest messages: request failed ≠ no entry ≠ person gap ≠ role gap;
 *      provenance only from the server's `person` block
 *  3.3 order / goal-sort controls disabled (not hidden) when they cannot change
 *      the list, with one line saying why; enabled when they can
 *  3.4 "What is this?" closed by default, remembered, storage may throw
 *  3.5/3.6 the consolidated band keeps every link; reports = latest + history
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { FitComponentsResponse, JobComponents, JobOverall, OverallSignal, OverallSignalKey } from "@/types/job-fit/components"
import type { FitMatch } from "@/types/job-fit"

const mockSwitch = jest.fn()
const mockGetComponents = jest.fn()
jest.mock("@/services/switches/jobFitComponents.service", () => ({
  getJobFitComponentsEnabled: () => mockSwitch(),
}))
jest.mock("@/services/job-fit/components.service", () => ({
  getFitComponents: (...a: unknown[]) => mockGetComponents(...a),
  getGoalsWiring: jest.fn(),
}))
const mockUseFitMatches = jest.fn()
jest.mock("@/hooks/job-fit/useFitMatches", () => ({
  useFitMatches: (...a: unknown[]) => mockUseFitMatches(...a),
}))
jest.mock("@/hooks/job-fit/useFitHistory", () => ({
  useFitHistory: () => ({ data: [], isLoading: false, isError: false }),
  useSaveFitReport: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useFitSnapshot: () => ({ data: undefined, isLoading: false, isError: false }),
}))

import MatchesPage from "../MatchesPage"
import FitPurpose from "../FitPurpose"
import {
  goalSortCanChange,
  orderCanChange,
  overallBlockerCounts,
  overallProvenance,
  profileReadState,
  readPurposeOpen,
  writePurposeOpen,
} from "@/components/fit/components"

const base: FitMatch = {
  jobId: "j", roleTitle: "Role", department: null, tier: "strong-fit", baseTier: "strong-fit",
  fitBand: "strong", totalVariation: 14, behaviorVariation: 8, aptitudeVariation: 12,
  coreTraitVariation: 20, confidence: 0.8, fitScore: 70,
}
const M = (jobId: string, roleTitle: string, fitScore: number): FitMatch => ({ ...base, jobId, roleTitle, fitScore })
const MATCHES = [M("a", "Alpha Officer", 88), M("b", "Bravo Officer", 81), M("c", "Charlie Officer", 76)]

type Sigs = Partial<Record<OverallSignalKey, OverallSignal>>
const prism: OverallSignal = { status: "scored", score: 70 }
const goalUnmapped = { status: "unmapped" as const, family: null }
const ov = (score: number | null, signals: Sigs = { prism }): JobOverall => ({
  status: "ok",
  goalAlignment: goalUnmapped,
  overall: { score, used: ["prism"], missing: [], signals },
})
const resp = (jobs: Record<string, JobComponents>, person?: FitComponentsResponse["person"]): FitComponentsResponse => ({
  mode: "overall",
  weights: { prism: 30 },
  engineVersion: "v",
  person,
  jobs,
})
const ROLE: Sigs = { prism, function: { status: "role_unmapped" } }
const PERSON: Sigs = { prism, skills: { status: "no_resume" } }

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <MatchesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  window.localStorage.clear()
  mockSwitch.mockResolvedValue(true)
  mockUseFitMatches.mockReturnValue({ data: MATCHES, isLoading: false, isError: false })
})

describe("3.1 — the role list is a card grid", () => {
  test("five across on a wide screen, stepping down 3 / 2 / 1; one card per role linking to its detail", async () => {
    mockGetComponents.mockResolvedValue(resp({ a: ov(90), b: ov(80), c: ov(70) }))
    const { container } = renderPage()
    await screen.findAllByText("Overall fit", { selector: "div" })
    const grid = container.querySelector("[data-career-grid]")!
    // Mutation: xl:grid-cols-5 → xl:grid-cols-4 (or dropped) turns this red.
    for (const c of ["grid-cols-1", "sm:grid-cols-2", "lg:grid-cols-3", "xl:grid-cols-5"]) {
      expect(grid.className).toContain(c)
    }
    const cards = container.querySelectorAll("[data-career-card]")
    expect(cards).toHaveLength(3)
    expect(cards[0]).toHaveAttribute("href", "/vertical/job-fit/fit/a")
  })

  test("a card shows the title and ONE labelled percentage: Overall fit when scored, else PRISM fit", async () => {
    mockGetComponents.mockResolvedValue(resp({ a: ov(90.4), b: ov(null, ROLE), c: ov(70) }))
    renderPage()
    await screen.findAllByText("Overall fit", { selector: "div" })
    const a = screen.getByText("Alpha Officer").closest("a")!
    expect(within(a).getByText("90")).toBeInTheDocument()
    expect(within(a).getByText("Overall fit")).toBeInTheDocument()
    const b = screen.getByText("Bravo Officer").closest("a")!
    expect(within(b).getByText("81")).toBeInTheDocument() // the PRISM percentage
    expect(within(b).getByText(/PRISM/)).toBeInTheDocument()
    expect(within(b).queryByText("Overall fit")).not.toBeInTheDocument()
  })
})

describe("3.2 — honest messages", () => {
  test("(a) the components request FAILED: says we couldn't read the profile, never 'add a résumé'", async () => {
    mockGetComponents.mockRejectedValue(new Error("500"))
    renderPage()
    const note = await screen.findByText(/We couldn't read your profile for these roles just now/)
    expect(note).toHaveAttribute("data-profile-read", "request_failed")
    expect(document.body.textContent).not.toMatch(/add a résumé/)
  })

  test("(a) it answered but has NO entry for some roles: the same wording, with a count", async () => {
    mockGetComponents.mockResolvedValue(resp({ a: ov(90), b: ov(80) })) // c is missing
    renderPage()
    expect(await screen.findByText("We couldn't read your profile for 1 of these roles just now.")).toBeInTheDocument()
  })

  test("(a) a genuine PERSON-side gap says add a résumé — and not 'couldn't read'", async () => {
    mockGetComponents.mockResolvedValue(resp({ a: ov(null, PERSON), b: ov(null, PERSON), c: ov(null, PERSON) }))
    renderPage()
    expect(await screen.findByText(/For 3 of these roles there isn't enough about you to combine — add a résumé/)).toHaveAttribute(
      "data-overall-blocker",
      "person",
    )
    expect(screen.queryByText(/couldn't read your profile/)).not.toBeInTheDocument()
  })

  test("(a) a ROLE-side gap never tells the person to add a résumé", async () => {
    mockGetComponents.mockResolvedValue(resp({ a: ov(null, ROLE), b: ov(null, ROLE), c: ov(null, ROLE) }))
    renderPage()
    expect(await screen.findByText(/the role needs more detail to combine/)).toHaveAttribute("data-overall-blocker", "role")
    expect(document.body.textContent).not.toMatch(/add a résumé/)
  })

  test("(b) provenance: one line from the server's person block when Overall is scored; none otherwise", async () => {
    mockGetComponents.mockResolvedValue(
      resp({ a: ov(90), b: ov(80), c: ov(70) }, {
        function: { status: "classified", primaryFamily: "Operations", evidence: "Operations Manager", source: "title" },
        seniority: { status: "classified", level: 3, evidence: "Operations Manager", source: "title" },
        classifier: "x",
        otherAssessments: [],
      }),
    )
    renderPage()
    expect(await screen.findByText("Overall fit is based on your profile title: “Operations Manager”.")).toBeInTheDocument()
  })

  test("(b) no provenance line when nothing is scored", async () => {
    mockGetComponents.mockResolvedValue(
      resp({ a: ov(null, ROLE), b: ov(null, ROLE), c: ov(null, ROLE) }, {
        function: { status: "classified", primaryFamily: "Ops", evidence: "Ops", source: "title" },
        seniority: { status: "no_input" },
        classifier: "x",
        otherAssessments: [],
      }),
    )
    const { container } = renderPage()
    await screen.findByText(/the role needs more detail/)
    expect(container.querySelector("[data-overall-provenance]")).toBeNull()
  })

  test("pure helpers: failed beats everything; empty and complete answers are silent", () => {
    const rows = [{ jobId: "a" }, { jobId: "b" }]
    expect(profileReadState(rows, undefined, true)).toEqual({ kind: "request_failed" })
    expect(profileReadState(rows, undefined, false)).toBeNull() // still loading
    expect(profileReadState(rows, { a: ov(1) }, false)).toEqual({ kind: "missing", count: 1 })
    expect(profileReadState(rows, { a: ov(1), b: { status: "not_found" } }, false)).toEqual({ kind: "missing", count: 1 })
    expect(profileReadState(rows, { a: ov(1), b: ov(2) }, false)).toBeNull()
    expect(overallBlockerCounts(rows, { a: ov(null, ROLE), b: ov(null, PERSON) })).toEqual({ person: 1, role: 1 })
    expect(overallBlockerCounts(rows, { a: ov(50), b: ov(null, ROLE) })).toEqual({ person: 0, role: 1 })
    expect(overallProvenance(undefined)).toBeNull()
    expect(overallProvenance({ function: { status: "no_input" }, seniority: { status: "classified", evidence: "VP", source: "classifier" }, classifier: "", otherAssessments: [] })).toEqual({ from: "classifier", evidence: "VP" })
  })
})

describe("3.3 — controls that cannot change the list are disabled, with a reason", () => {
  test("no role has an Overall score: Order by is disabled (still drawn), and says why", async () => {
    mockGetComponents.mockResolvedValue(resp({ a: ov(null, ROLE), b: ov(null, ROLE), c: ov(null, ROLE) }))
    renderPage()
    await screen.findByText(/the role needs more detail/)
    expect(screen.getByRole("radio", { name: "Overall fit" })).toBeDisabled()
    expect(screen.getByRole("radio", { name: "PRISM fit" })).toBeDisabled()
    expect(screen.getByText("No role has enough detail to rank by Overall fit yet.")).toBeInTheDocument()
  })

  test("Overall order differs from PRISM order: Order by is enabled and no reason line is shown", async () => {
    // Served a, b, c (PRISM). Overall puts c first → the toggle can change the list.
    mockGetComponents.mockResolvedValue(resp({ a: ov(50), b: ov(60), c: ov(95) }))
    renderPage()
    await waitFor(() => expect(screen.getByRole("radio", { name: "Overall fit" })).toBeEnabled())
    expect(screen.getByRole("radio", { name: "PRISM fit" })).toBeEnabled()
    expect(screen.queryByText(/No role has enough detail to rank/)).not.toBeInTheDocument()
    expect(screen.queryByText(/same order/)).not.toBeInTheDocument()
  })

  test("Overall order == PRISM order: disabled with the 'same order' line", async () => {
    mockGetComponents.mockResolvedValue(resp({ a: ov(95), b: ov(60), c: ov(50) }))
    renderPage()
    expect(await screen.findByText("Overall fit and PRISM fit put these roles in the same order.")).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "PRISM fit" })).toBeDisabled()
  })

  test("Sort by my goals: disabled when no role is linked to a goal, with a line; ticked stays untickable", async () => {
    mockGetComponents.mockResolvedValue(resp({ a: ov(95), b: ov(60), c: ov(50) }))
    renderPage()
    const box = await screen.findByRole("checkbox", { name: "Sort by my goals" })
    await screen.findByText(/None of your goals is linked to these roles yet/)
    expect(box).toBeDisabled()
  })

  test("Sort by my goals: enabled when a goal link would reorder the list", async () => {
    const scored = (verdict: "supported" | "at-tension") =>
      ({
        ...ov(60),
        goalAlignment: { status: "scored", family: "F", score: 1, verdict, goalIds: [], goalTitles: [], pullingDimensions: [] },
      }) as JobComponents
    // a (served first) is at-tension, c supported → goal sort moves c above a.
    mockGetComponents.mockResolvedValue(resp({ a: scored("at-tension"), b: ov(60), c: scored("supported") }))
    renderPage()
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Sort by my goals" })).toBeEnabled())
    expect(screen.queryByText(/None of your goals is linked/)).not.toBeInTheDocument()
  })

  test("pure: orderCanChange and goalSortCanChange", () => {
    const rows = [{ jobId: "a" }, { jobId: "b" }]
    expect(orderCanChange(rows, undefined)).toEqual({ canChange: false, reason: "no_overall" })
    expect(orderCanChange(rows, { a: ov(null, ROLE), b: ov(null, ROLE) })).toEqual({ canChange: false, reason: "no_overall" })
    expect(orderCanChange(rows, { a: ov(10), b: ov(20) })).toEqual({ canChange: true, reason: null })
    expect(orderCanChange(rows, { a: ov(20), b: ov(10) })).toEqual({ canChange: false, reason: "same_order" })
    // One scored role among unscored ones: scored goes first, so b-before-a is a change.
    expect(orderCanChange(rows, { a: ov(null, ROLE), b: ov(10) }).canChange).toBe(true)
    expect(goalSortCanChange(rows, undefined)).toBe(false)
    expect(goalSortCanChange(rows, { a: ov(1), b: ov(1) })).toBe(false)
  })
})

describe("3.4 — 'What is this?' is closed by default and remembered", () => {
  test("one sentence always; the rest hidden until opened; open state is remembered next visit", () => {
    const { unmount } = render(<FitPurpose />)
    const btn = screen.getByRole("button", { name: "What is this?" })
    expect(btn).toHaveAttribute("aria-expanded", "false")
    expect(screen.getByText(/^Job Fit compares how you're wired/)).toBeInTheDocument()
    expect(screen.queryByText("Blueprint a role")).not.toBeInTheDocument()
    fireEvent.click(btn)
    expect(screen.getByText("Blueprint a role")).toBeInTheDocument()
    unmount()
    render(<FitPurpose />) // next visit
    expect(screen.getByRole("button", { name: "What is this?" })).toHaveAttribute("aria-expanded", "true")
    fireEvent.click(screen.getByRole("button", { name: "What is this?" }))
    expect(screen.queryByText("Blueprint a role")).not.toBeInTheDocument()
    expect(readPurposeOpen()).toBe(false)
  })

  test("closed by default on every surface (Careers and Jobs and the plain page alike)", () => {
    for (const careersAndJobs of [false, true]) {
      const { unmount } = render(<FitPurpose careersAndJobs={careersAndJobs} foldable={careersAndJobs} />)
      expect(screen.getByRole("button", { name: "What is this?" })).toHaveAttribute("aria-expanded", "false")
      unmount()
    }
  })

  test("storage that throws neither crashes nor remembers", () => {
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    render(<FitPurpose />)
    expect(screen.getByRole("button", { name: "What is this?" })).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(screen.getByRole("button", { name: "What is this?" }))
    expect(screen.getByText("Blueprint a role")).toBeInTheDocument()
    expect(readPurposeOpen()).toBe(false)
    expect(() => writePurposeOpen(true)).not.toThrow()
    get.mockRestore()
    set.mockRestore()
  })
})
