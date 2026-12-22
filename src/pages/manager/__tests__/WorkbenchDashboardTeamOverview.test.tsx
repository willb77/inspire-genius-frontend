/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

import ManagerWorkbenchDashboard from "../WorkbenchDashboard"

jest.mock("@/layouts/ManagerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
jest.mock("@/context/useAuth", () => ({ useAuth: () => ({ user: { fullName: "Test Manager" } }) }))
jest.mock("@/hooks/manager/useManagerTeam", () => ({
  useManagerTeam: () => ({ data: { members: [], total: 0, empty_reason: "no_assignments" }, isLoading: false }),
  useManagerInterviews: () => ({ data: { interviews: [] }, isLoading: false }),
  useManagerTeamPrismSummary: () => ({
    data: { total: 2, assessed_count: 1, not_assessed_count: 1, distribution: { gold: 1, green: 0, blue: 0, orange: 0, none: 1 } },
    isLoading: false,
  }),
}))

describe("/manager/dashboard Workbench: Team overview", () => {
  it("renders the Team overview panel on the page the Team overview menu row opens", () => {
    render(
      <MemoryRouter>
        <ManagerWorkbenchDashboard />
      </MemoryRouter>,
    )
    expect(screen.getByRole("heading", { name: "Team overview" })).toBeInTheDocument()
    expect(screen.getByTestId("team-overview-size")).toHaveTextContent("2")
  })

  it("keeps its own state when the roster query is empty (panel is not derived from it)", () => {
    render(
      <MemoryRouter>
        <ManagerWorkbenchDashboard />
      </MemoryRouter>,
    )
    expect(screen.getByTestId("team-overview-notAssessed")).toHaveTextContent("1")
  })
})
