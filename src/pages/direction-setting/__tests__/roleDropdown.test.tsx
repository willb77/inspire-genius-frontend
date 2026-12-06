/**
 * DS-1 — Interview's "Which role are you preparing for?" is a dropdown while the
 * `goals_compact_layout` switch is ON, and exactly today's pills while it is OFF.
 *
 * Every "absent" has its control in this file: the pills are asserted PRESENT with
 * the switch off, so "no pills" with it on cannot pass on a page that never had any.
 */
import { render, screen, fireEvent, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import type { FitMatch } from "@/types/job-fit"

// Radix Select in jsdom: pointer-capture and scroll APIs it calls are absent.
beforeAll(() => {
  const p = window.HTMLElement.prototype as unknown as Record<string, unknown>
  p.hasPointerCapture = () => false
  p.setPointerCapture = () => undefined
  p.releasePointerCapture = () => undefined
  p.scrollIntoView = () => undefined
})

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { id: "cand-1", email: "someone@example.com" } }),
}))
let mockCompact = false
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled", () => ({
  useGoalsCompactLayoutEnabled: () => mockCompact,
}))
const mockUseFitMatches = jest.fn()
jest.mock("@/hooks/job-fit/useFitMatches", () => ({ useFitMatches: () => mockUseFitMatches() }))
jest.mock("@/hooks/job-fit/useFitDetail", () => ({
  useFitDetail: () => ({ data: undefined, isLoading: false, isError: false }),
}))
const mockReset = jest.fn()
jest.mock("@/hooks/job-blueprint/useScorecard", () => ({
  useInterviewGuide: () => ({ data: undefined, isLoading: false }),
  useGenerateInterviewGuide: () => ({
    mutate: jest.fn(),
    reset: mockReset,
    data: undefined,
    isPending: false,
    isError: false,
  }),
}))
jest.mock("@/hooks/direction-setting/useJourney", () => ({
  useAdvanceJourney: () => ({ mutate: jest.fn(), isPending: false }),
}))

import InterviewPage from "../InterviewPage"

const match = (jobId: string, roleTitle: string) =>
  ({
    jobId,
    roleTitle,
    criticalGaps: [],
    coachingGaps: [],
    overdoneFlags: [],
    interviewSelfAdvocacy: [],
    methodologyNote: "",
  }) as unknown as FitMatch

const withMatches = (list: FitMatch[]) =>
  mockUseFitMatches.mockReturnValue({ data: list, isLoading: false, isError: false })

const renderPage = () => render(<MemoryRouter><InterviewPage /></MemoryRouter>)
const TWO = [match("job-1", "Electrician"), match("job-2", "Site Supervisor")]

beforeEach(() => {
  jest.clearAllMocks()
  mockCompact = false
  withMatches(TWO)
})

describe("Interview role choice (DS-1)", () => {
  it("control — switch OFF: one pill per role, no dropdown", () => {
    renderPage()
    expect(screen.getByRole("button", { name: "Electrician" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "Site Supervisor" })).toHaveAttribute("aria-pressed", "false")
    expect(screen.queryByTestId("role-picker")).not.toBeInTheDocument()
  })

  it("switch ON: a dropdown showing the chosen role, no pills", () => {
    mockCompact = true
    renderPage()
    const picker = screen.getByTestId("role-picker")
    expect(within(picker).getByText("Which role are you preparing for?")).toBeInTheDocument()
    const trigger = within(picker).getByRole("combobox", { name: /which role are you preparing for/i })
    expect(trigger).toHaveTextContent("Electrician")
    expect(screen.queryByRole("button", { name: "Site Supervisor" })).not.toBeInTheDocument()
  })

  it("switch ON: choosing a role changes the selection and resets the generated guide", async () => {
    mockCompact = true
    renderPage()
    fireEvent.click(screen.getByRole("combobox", { name: /which role/i }))
    fireEvent.click(await screen.findByRole("option", { name: "Site Supervisor" }))
    expect(screen.getByRole("combobox", { name: /which role/i })).toHaveTextContent("Site Supervisor")
    expect(mockReset).toHaveBeenCalledTimes(1)
  })

  it.each([
    ["off", false],
    ["on", true],
  ])("switch %s: one match asks for no choice at all", (_l, on) => {
    mockCompact = on
    withMatches([match("job-1", "Electrician")])
    renderPage()
    expect(screen.queryByTestId("role-picker")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Electrician" })).not.toBeInTheDocument()
    expect(screen.queryByText("Which role are you preparing for?")).not.toBeInTheDocument()
  })
})
