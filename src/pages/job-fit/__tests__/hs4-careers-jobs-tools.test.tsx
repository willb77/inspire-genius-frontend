/**
 * @jest-environment jsdom
 *
 * HS-4 — the Tools group on Careers, Jobs & Salary. Interview prep and Practise
 * answers are Direction Setting routes, shown only to an account entitled to it.
 * Fit a JD and Coaching are already on the page in the shell's FitNav pill row;
 * the last test pins that, since the menu entries for them are going away.
 */
import { render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

let mockAccess: Record<string, boolean> = {}
jest.mock("@/verticals/core", () => ({
  useVerticalAccess: (key: string) => ({ hasAccess: !!mockAccess[key], isLoading: false, enabledVerticals: [] }),
}))
const mockUseAuth = jest.fn()
jest.mock("@/context/useAuth", () => ({ useAuth: () => mockUseAuth() }))
jest.mock("@/hooks/job-fit/useSavedJobs", () => ({
  ...jest.requireActual("@/hooks/job-fit/useSavedJobs"),
  useSavedJobsEnabled: () => true,
}))

import CareersJobsTools from "../CareersJobsTools"
import FitNav from "../FitNav"

function renderTools() {
  return render(
    <MemoryRouter>
      <CareersJobsTools />
    </MemoryRouter>,
  )
}

describe("HS-4 — Careers, Jobs & Salary Tools group", () => {
  it("links Interview prep and Practise answers when entitled to Direction Setting", () => {
    mockAccess = { "direction-setting": true }
    renderTools()
    const nav = screen.getByRole("navigation", { name: "Tools" })
    expect(within(nav).getByRole("link", { name: "Interview prep" })).toHaveAttribute(
      "href",
      "/vertical/direction-setting/interview",
    )
    expect(within(nav).getByRole("link", { name: "Practise answers" })).toHaveAttribute(
      "href",
      "/vertical/direction-setting/rehearse",
    )
  })

  it("renders nothing when not entitled to Direction Setting", () => {
    mockAccess = { "job-fit": true }
    const { container } = renderTools()
    expect(container).toBeEmptyDOMElement()
  })

  it("Fit a JD and Coaching are reachable on the page through FitNav, for a User", () => {
    mockUseAuth.mockReturnValue({ user: { id: "me", role: "user" } })
    render(
      <MemoryRouter>
        <FitNav />
      </MemoryRouter>,
    )
    expect(screen.getByRole("link", { name: "Fit a JD" })).toHaveAttribute("href", "/vertical/job-fit/target")
    expect(screen.getByRole("link", { name: "Coaching" })).toHaveAttribute("href", "/vertical/job-fit/coach")
  })
})
