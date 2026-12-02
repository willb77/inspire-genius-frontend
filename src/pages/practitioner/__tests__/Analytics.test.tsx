/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react"
import PractitionerAnalytics from "../Analytics"

jest.mock("@/layouts/PractitionerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="practitioner-layout">{children}</div>
  ),
}))

const mockCredits = jest.fn()
const mockUsage = jest.fn()
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useCoachCredits: () => mockCredits(),
  useClientUsage: () => mockUsage(),
}))

// G-2: the roll-up fetches for itself and is covered in
// components/practitioner/__tests__/outcomes.test.tsx; here it is a marker.
jest.mock("@/components/practitioner/PracticeOutcomesSection", () => ({
  __esModule: true,
  default: () => <div data-testid="practice-outcomes" />,
}))

const q = (data: unknown, over: Record<string, unknown> = {}) => ({
  data,
  isLoading: false,
  error: null,
  refetch: jest.fn(),
  ...over,
})

describe("PractitionerAnalytics", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockCredits.mockReturnValue(q({ clientsUnderManagement: 3 }))
    mockUsage.mockReturnValue(
      q([{ clientName: "Marcus Chen", sessions: 12, creditsUsed: 24, lastActive: "2026-07-15" }]),
    )
  })

  it("renders inside the practitioner layout", () => {
    render(<PractitionerAnalytics />)
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
  })

  it("renders clients under management and the Client use section", () => {
    render(<PractitionerAnalytics />)
    expect(screen.getByRole("region", { name: "Clients under management" })).toBeInTheDocument()
    expect(screen.getByText("3")).toBeInTheDocument()
    expect(screen.getByText("Client use")).toBeInTheDocument()
    expect(screen.getByText("Marcus Chen")).toBeInTheDocument()
  })

  it("G2-F2: the Client use table says Booked, and has no Credits Used or Last Active column", () => {
    render(<PractitionerAnalytics />)
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent)
    expect(headers).toEqual(["Client", "Booked"])
    expect(screen.queryByText("Sessions")).not.toBeInTheDocument()
    expect(screen.queryByText("Credits Used")).not.toBeInTheDocument()
    expect(screen.queryByText("Last Active")).not.toBeInTheDocument()
    // the row still shows the client and the booking count
    expect(screen.getByText("12")).toBeInTheDocument()
    expect(screen.queryByText("24")).not.toBeInTheDocument()
  })

  it("G-2: mounts the practice outcomes roll-up", () => {
    render(<PractitionerAnalytics />)
    expect(screen.getByTestId("practice-outcomes")).toBeInTheDocument()
  })

  it("no longer claims a credit balance", () => {
    render(<PractitionerAnalytics />)
    expect(screen.queryByText(/PUK/)).not.toBeInTheDocument()
    expect(screen.queryByText(/balance/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/managed by your distributor/i)).not.toBeInTheDocument()
  })

  it("renders zero as a real zero, not as unavailable", () => {
    mockCredits.mockReturnValue(q({ clientsUnderManagement: 0 }))
    render(<PractitionerAnalytics />)
    expect(screen.getByText("0")).toBeInTheDocument()
    expect(screen.getByText(/activated their account and are linked to you/i)).toBeInTheDocument()
    expect(screen.queryByText(/not available/i)).not.toBeInTheDocument()
  })

  it("renders a missing count as unavailable, never as zero", () => {
    mockCredits.mockReturnValue(q({ clientsUnderManagement: null }))
    render(<PractitionerAnalytics />)
    expect(screen.getByText("—")).toBeInTheDocument()
    expect(screen.getByText(/not available/i)).toBeInTheDocument()
    expect(screen.queryByText("0")).not.toBeInTheDocument()
  })

  it("renders the error with a retry", () => {
    mockCredits.mockReturnValue(q(undefined, { error: new Error("boom") }))
    render(<PractitionerAnalytics />)
    expect(screen.getByText(/Failed to load clients under management/)).toBeInTheDocument()
  })

  it("renders a loading state without crashing", () => {
    mockCredits.mockReturnValue(q(undefined, { isLoading: true }))
    mockUsage.mockReturnValue(q(undefined, { isLoading: true }))
    render(<PractitionerAnalytics />)
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
  })

  // Walk F7: the page scrolled sideways (scrollWidth > viewport) because a wide
  // table grew the layout's flex column. jsdom has no layout, so this pins the
  // containment that stops it: everything on the page sits inside one box with
  // inline-size containment and min-width 0.
  it("contains its own width so a wide table cannot scroll the whole page sideways", () => {
    render(<PractitionerAnalytics />)
    const box = screen.getByTestId("practitioner-reports")
    expect(box.className).toContain("[contain:inline-size]")
    expect(box.className).toContain("min-w-0")
    expect(box).toContainElement(screen.getByRole("heading", { name: "Reports" }))
    expect(box).toContainElement(screen.getByRole("region", { name: "Client use" }))
  })
})
