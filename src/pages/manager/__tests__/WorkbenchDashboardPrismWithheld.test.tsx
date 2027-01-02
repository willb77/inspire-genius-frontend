/**
 * @jest-environment jsdom
 *
 * `prism_withheld` on `/api/manager/team` members. Where an organisation lets
 * members decide who sees their PRISM, a member who has a result but has not
 * shared it with this manager arrives with `prism_color: null` and
 * `prism_withheld: true`. A null colour alone means "no PRISM on file", so
 * without this handling the member would be listed as PRISM outstanding and the
 * manager invited to re-assess someone who already has a result.
 *
 * The field is optional. With it absent, the page must behave exactly as before.
 */
import { render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

import ManagerWorkbenchDashboard from "../WorkbenchDashboard"
import type { ManagerTeamMember } from "@/types/manager/team"

jest.mock("@/layouts/ManagerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
jest.mock("@/context/useAuth", () => ({ useAuth: () => ({ user: { fullName: "Test Manager" } }) }))

let mockMembers: ManagerTeamMember[] = []
jest.mock("@/hooks/manager/useManagerTeam", () => ({
  useManagerTeam: () => ({ data: { members: mockMembers, total: mockMembers.length, empty_reason: null }, isLoading: false }),
  useManagerInterviews: () => ({ data: { interviews: [] }, isLoading: false }),
  useManagerTeamPrismSummary: () => ({
    data: { total: 0, assessed_count: 0, not_assessed_count: 0, distribution: { gold: 0, green: 0, blue: 0, orange: 0, none: 0 } },
    isLoading: false,
  }),
}))

function member(id: string, name: string, over: Partial<ManagerTeamMember> = {}): ManagerTeamMember {
  return {
    id,
    user_id: `u-${id}`,
    name,
    email: `${id}@example.test`,
    role: "user",
    department: null,
    position: null,
    prism_color: null,
    training_completion: 0,
    last_active: null,
    ...over,
  }
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ManagerWorkbenchDashboard />
    </MemoryRouter>,
  )
}

/** The "PRISM outstanding" stat tile's number. */
function outstandingStat(): string | null {
  const labels = screen.getAllByText("PRISM outstanding")
  for (const label of labels) {
    const card = label.parentElement
    const hint = card && within(card).queryByText("not yet scored")
    if (hint) return card.querySelector("p.font-serif")?.textContent ?? null
  }
  throw new Error("PRISM outstanding stat not found")
}

describe("Workbench dashboard: members who have not shared their PRISM", () => {
  it("field absent: a null colour is PRISM outstanding, exactly as before", () => {
    mockMembers = [member("a", "Avery One"), member("b", "Blake Two", { prism_color: "gold" })]
    renderPage()
    expect(screen.getByText("2 on your roster · 1 without a PRISM result.")).toBeInTheDocument()
    expect(outstandingStat()).toBe("1")
    expect(screen.getByText("Avery One")).toBeInTheDocument()
    expect(screen.queryByText("Blake Two")).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/not shared/i)
  })

  it("prism_withheld false is the same as absent", () => {
    mockMembers = [member("a", "Avery One", { prism_withheld: false }), member("b", "Blake Two", { prism_color: "gold", prism_withheld: false })]
    renderPage()
    expect(screen.getByText("2 on your roster · 1 without a PRISM result.")).toBeInTheDocument()
    expect(outstandingStat()).toBe("1")
    expect(screen.getByText("Avery One")).toBeInTheDocument()
  })

  it("a withheld member is not PRISM outstanding, and is counted as not shared with you", () => {
    mockMembers = [
      member("a", "Avery One"),
      member("c", "Casey Three", { prism_withheld: true }),
      member("b", "Blake Two", { prism_color: "green" }),
    ]
    renderPage()
    expect(
      screen.getByText("3 on your roster · 1 without a PRISM result · 1 not shared with you."),
    ).toBeInTheDocument()
    expect(outstandingStat()).toBe("1")
    expect(screen.getByText("Avery One")).toBeInTheDocument()
    // Never listed with "No PRISM result on file" / the outstanding badge.
    expect(screen.queryByText("Casey Three")).not.toBeInTheDocument()
  })

  it("when every null colour is withheld, the outstanding list is honestly empty", () => {
    mockMembers = [member("c", "Casey Three", { prism_withheld: true }), member("d", "Drew Four", { prism_withheld: true })]
    renderPage()
    expect(
      screen.getByText("2 on your roster · 0 without a PRISM result · 2 not shared with you."),
    ).toBeInTheDocument()
    expect(outstandingStat()).toBe("0")
    expect(screen.getByText("No one on your roster is missing a PRISM result.")).toBeInTheDocument()
    expect(screen.queryByText("No PRISM result on file")).not.toBeInTheDocument()
  })
})
