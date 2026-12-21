/**
 * Phase A of the Careers/Education merge (CSA 2026-11-19): the page named
 * "Careers, Jobs & Salary" must not call itself "Job Fit". Only under the v2 page —
 * every other Job Fit page keeps its wording.
 */
import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import FitPurpose from "../FitPurpose"
import JobFitHome from "../JobFitHome"

jest.mock("@/verticals/core", () => ({
  useVerticalAccess: () => ({ hasAccess: false, isLoading: false, enabledVerticals: [] }),
}))
jest.mock("@/hooks/career-exercise/useCounselorCareerExercise", () => ({ useCareerExerciseSwitch: () => "off" }))
jest.mock("../FavoritesList", () => ({ FavoritesList: () => null }))
jest.mock("../FitHistoryPanel", () => ({ FitHistoryPanel: () => null }))
// Shows which wording the page asked MatchesPage for.
jest.mock("../MatchesPage", () => ({
  __esModule: true,
  default: ({ careersAndJobs }: { careersAndJobs?: boolean }) => <p>{careersAndJobs ? "CJ-NAMED" : "JF-NAMED"}</p>,
}))

describe("FitPurpose wording", () => {
  beforeEach(() => window.localStorage.clear()) // the disclosure remembers its state (CF-5)
  it("default is Job Fit, untouched", () => {
    render(<FitPurpose />)
    fireEvent.click(screen.getByRole("button", { name: "What is this?" }))
    expect(screen.getByRole("heading", { name: "What Job Fit is for" })).toBeInTheDocument()
    expect(screen.getByText(/^Job Fit compares how you're wired/)).toBeInTheDocument()
  })
  it("careersAndJobs names the page Careers, Jobs & Salary, nowhere Job Fit", () => {
    const { container } = render(<FitPurpose careersAndJobs />)
    fireEvent.click(screen.getByRole("button", { name: "What is this?" }))
    expect(screen.getByRole("heading", { name: "What Careers, Jobs & Salary is for" })).toBeInTheDocument()
    expect(screen.getByText(/^Careers, Jobs & Salary compares how you're wired/)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/Job Fit/)
  })
})

describe("Careers, Jobs & Salary home", () => {
  it("asks the jobs section for the Careers, Jobs & Salary wording", () => {
    render(
      <MemoryRouter>
        <JobFitHome />
      </MemoryRouter>,
    )
    expect(screen.getByText("CJ-NAMED")).toBeInTheDocument()
    expect(screen.queryByText("JF-NAMED")).toBeNull()
  })
})
