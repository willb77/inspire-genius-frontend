/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import PractitionerHome from "../Home"

jest.mock("@/layouts/PractitionerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="practitioner-layout">{children}</div>
  ),
}))

const mockUseAuth = jest.fn()
jest.mock("@/context/useAuth", () => ({ useAuth: () => mockUseAuth() }))

const mockClients = jest.fn()
const mockCredits = jest.fn()
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useCoachClients: () => mockClients(),
  useCoachCredits: () => mockCredits(),
}))

const q = (data: unknown, over: Record<string, unknown> = {}) => ({
  data,
  isLoading: false,
  error: null,
  refetch: jest.fn(),
  ...over,
})

const ROSTER = [
  { id: "cl-1", name: "Marcus Chen", email: "m@x.com", org: "TechCorp", sessions: 12, prismScore: 82, prismStatus: "ready", topGoals: ["Delegation"], resourcesPresent: 7, status: "active" },
  { id: "cl-2", name: "Ryan Park", email: "r@x.com", org: "BuildRight", sessions: 4, prismScore: null, prismStatus: "none", topGoals: [], resourcesPresent: 1, status: "new" },
]

const PRISM_STATES = [
  { id: "p-1", name: "Client Shared Dated", email: "a@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "ready", prismAssessedAt: "2026-11-20T10:00:00Z", topGoals: [], resourcesPresent: 0, status: "new" },
  { id: "p-2", name: "Client Shared Undated", email: "b@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "ready", prismAssessedAt: null, topGoals: [], resourcesPresent: 0, status: "new" },
  { id: "p-3", name: "Client Not Shared", email: "c@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "not_shared", topGoals: [], resourcesPresent: 0, status: "new" },
  { id: "p-4", name: "Client Unavailable", email: "d@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "unavailable", topGoals: [], resourcesPresent: 0, status: "new" },
  { id: "p-5", name: "Client None", email: "e@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "none", topGoals: [], resourcesPresent: 0, status: "new" },
]

function renderHome() {
  return render(
    <MemoryRouter>
      <PractitionerHome />
    </MemoryRouter>,
  )
}

describe("PractitionerHome", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseAuth.mockReturnValue({ user: { fullName: "Dana Coach", name: "Dana Coach" } })
    mockClients.mockReturnValue(q(ROSTER))
    mockCredits.mockReturnValue(q({ clientsUnderManagement: 0 }))
  })

  it("renders inside the practitioner layout", () => {
    renderHome()
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
  })

  it("greets the practitioner by first name", () => {
    renderHome()
    expect(screen.getByText(/Welcome back, Dana/)).toBeInTheDocument()
  })

  it("renders the quick actions and status tiles", () => {
    renderHome()
    expect(screen.getByText("Schedule")).toBeInTheDocument()
    expect(screen.getByText("Meeting")).toBeInTheDocument()
    expect(screen.getByText("Add a Client")).toBeInTheDocument()
    expect(screen.getByText("Active Clients")).toBeInTheDocument()
    expect(screen.getByText("Clients Under Management")).toBeInTheDocument()
    expect(screen.queryByText("Credit Balance")).not.toBeInTheDocument()
  })

  it("shows zero clients under management as 0, and an unreported count as a dash", () => {
    const tile = () =>
      screen.getByText("Clients Under Management").closest("div")?.parentElement?.textContent ?? ""
    const { unmount } = renderHome()
    expect(tile()).toContain("0")
    expect(tile()).not.toContain("—")
    unmount()
    mockCredits.mockReturnValue(q({ clientsUnderManagement: null }))
    renderHome()
    expect(tile()).toContain("—")
  })

  // Walk F2: same reading as the roster.
  it("labels each client's PRISM the same way the roster does", () => {
    mockClients.mockReturnValue(q(PRISM_STATES))
    renderHome()
    const body = document.body
    expect(body).toHaveTextContent("PRISM completed 20 Nov 2026")
    expect(body).toHaveTextContent("PRISM not shared")
    expect(body).toHaveTextContent("PRISM couldn't load")
    // Only the client with neither link nor PRISM says "No PRISM".
    expect(screen.getAllByText((_, el) => el?.tagName === "SPAN" && el.textContent === "No PRISM")).toHaveLength(1)
  })

  it("renders the 2-column client list", () => {
    renderHome()
    expect(screen.getByText("Marcus Chen")).toBeInTheDocument()
    expect(screen.getByText("Ryan Park")).toBeInTheDocument()
  })

  it("falls back to a friendly greeting when no name is present", () => {
    mockUseAuth.mockReturnValue({ user: {} })
    renderHome()
    expect(screen.getByText(/Welcome back, there/)).toBeInTheDocument()
  })
})
