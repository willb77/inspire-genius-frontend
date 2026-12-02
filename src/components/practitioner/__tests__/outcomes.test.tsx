/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react"
import ClientOutcomesCard from "../ClientOutcomesCard"
import PracticeOutcomesSection from "../PracticeOutcomesSection"
import ClientSessionsCard from "../ClientSessionsCard"
import ClientGoalsCard from "../ClientGoalsCard"
import { bookingsForClient } from "../clientSessions"
import type { ClientOutcomes, OutcomeMetric } from "@/types/practitioner/outcomes"
import type { ScheduleEntry } from "@/types/practitioner/coachClient"

const mockClient = jest.fn()
const mockPractice = jest.fn()
jest.mock("@/hooks/practitioner/usePractitionerOutcomes", () => ({
  useClientOutcomes: () => mockClient(),
  usePracticeOutcomes: () => mockPractice(),
}))
const mockSchedule = jest.fn()
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useCoachSchedule: () => mockSchedule(),
}))

const q = (data: unknown, over: Record<string, unknown> = {}) => ({
  data, isLoading: false, isError: false, refetch: jest.fn(), ...over,
})
const m = <V,>(state: OutcomeMetric<V>["state"], value: V | null = null): OutcomeMetric<V> => ({ state, value })

function outcomes(over: Partial<ClientOutcomes> = {}): ClientOutcomes {
  return {
    clientId: "c1", displayName: "Casey Client", connected: true,
    prism: m("ok", { assessedAt: "2026-10-05T00:00:00+00:00" }),
    goals: m("ok", { set: 3, confirmed: 2, reviewed: 1 }),
    milestones: m("ok", { done: 1, total: 4 }),
    learning: m("none_yet"),
    sessions: m("ok", { bookedPast: 2, upcoming: 1 }),
    notes: m("ok", { count: 5 }),
    ...over,
  }
}

beforeEach(() => jest.clearAllMocks())

describe("ClientOutcomesCard", () => {
  it("renders every metric with its words", () => {
    mockClient.mockReturnValue(q(outcomes()))
    render(<ClientOutcomesCard clientId="c1" />)
    expect(screen.getByText("Completed 5 Oct 2026")).toBeInTheDocument()
    expect(screen.getByText("3 set (2 confirmed) · you have reviewed 1")).toBeInTheDocument()
    expect(screen.getByText("1 of 4 done")).toBeInTheDocument()
    expect(screen.getByText("No learning plan yet")).toBeInTheDocument()
    expect(screen.getByText("2 booked, date passed · 1 upcoming")).toBeInTheDocument()
    expect(screen.getByText(/does not record whether a goal was met/)).toBeInTheDocument()
  })

  it("says not shared, never zero, for a category the client has not shared", () => {
    mockClient.mockReturnValue(
      q(outcomes({ prism: m("not_shared"), goals: m("not_shared"), milestones: m("not_shared"), learning: m("not_shared") })),
    )
    render(<ClientOutcomesCard clientId="c1" />)
    expect(screen.getAllByText("Not shared by this client")).toHaveLength(4)
    expect(screen.queryByText(/\b0\b/)).not.toBeInTheDocument()
  })

  it("says not connected for an unlinked client and shows no zeros", () => {
    mockClient.mockReturnValue(
      q(outcomes({
        connected: false, prism: m("not_linked"), goals: m("not_linked"), milestones: m("not_linked"),
        learning: m("not_linked"), notes: m("not_linked"),
      })),
    )
    render(<ClientOutcomesCard clientId="c1" />)
    expect(screen.getAllByText("Not connected yet")).toHaveLength(5)
    expect(screen.getByText(/has not connected an account yet/)).toBeInTheDocument()
  })

  it("renders an unavailable metric as an error, not a number", () => {
    mockClient.mockReturnValue(q(outcomes({ milestones: m("unavailable") })))
    render(<ClientOutcomesCard clientId="c1" />)
    expect(screen.getByRole("alert")).toHaveTextContent("Could not be loaded")
  })

  it("renders a fetch error as a visible alert, not an empty card", () => {
    mockClient.mockReturnValue(q(undefined, { isError: true }))
    render(<ClientOutcomesCard clientId="c1" />)
    expect(screen.getByRole("alert")).toHaveTextContent(/failure, not an empty report/)
  })

  it("renders nothing when the feature is off (null) and while loading", () => {
    mockClient.mockReturnValue(q(null))
    const { container, rerender } = render(<ClientOutcomesCard clientId="c1" />)
    expect(container).toBeEmptyDOMElement()
    mockClient.mockReturnValue(q(undefined, { isLoading: true }))
    rerender(<ClientOutcomesCard clientId="c1" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe("PracticeOutcomesSection", () => {
  it("renders a row per client with honest states", () => {
    mockPractice.mockReturnValue(
      q({
        clients: [outcomes(), outcomes({ clientId: "c2", displayName: "Una Linked", connected: false, goals: m("not_linked") })],
        total: 2, limit: 100, truncated: false,
      }),
    )
    render(<PracticeOutcomesSection />)
    expect(screen.getByText("Casey Client")).toBeInTheDocument()
    expect(screen.getByText("Una Linked")).toBeInTheDocument()
    expect(screen.getByText("Not connected yet")).toBeInTheDocument()
    expect(screen.queryByText(/Showing the first/)).not.toBeInTheDocument()
  })

  // Walk F7: long metric values wrap instead of forcing the table wider.
  it("lets metric cells wrap (the shared table cell defaults to nowrap)", () => {
    mockPractice.mockReturnValue(q({ clients: [outcomes()], total: 1, limit: 100, truncated: false }))
    render(<PracticeOutcomesSection />)
    const row = screen.getByText("Casey Client").closest("tr")!
    const cells = Array.from(row.querySelectorAll("td")).slice(1)
    expect(cells.length).toBeGreaterThan(0)
    for (const c of cells) expect(c.className).toContain("whitespace-normal")
  })

  it("says when the roll-up was truncated", () => {
    mockPractice.mockReturnValue(q({ clients: [outcomes()], total: 130, limit: 100, truncated: true }))
    render(<PracticeOutcomesSection />)
    expect(screen.getByText("Showing the first 1 of 130 clients.")).toBeInTheDocument()
  })

  it("shows an empty state only when the server says there are no clients", () => {
    mockPractice.mockReturnValue(q({ clients: [], total: 0, limit: 100, truncated: false }))
    render(<PracticeOutcomesSection />)
    expect(screen.getByText(/no clients on a live link/)).toBeInTheDocument()
  })

  it("renders a fetch error as a visible alert", () => {
    mockPractice.mockReturnValue(q(undefined, { isError: true }))
    render(<PracticeOutcomesSection />)
    expect(screen.getByRole("alert")).toBeInTheDocument()
  })

  it("renders nothing when the feature is off", () => {
    mockPractice.mockReturnValue(q(null))
    const { container } = render(<PracticeOutcomesSection />)
    expect(container).toBeEmptyDOMElement()
  })
})

// ── G2-F1 ────────────────────────────────────────────────────────────────────

const entry = (id: string, clientId: string | undefined, startsAt: string): ScheduleEntry => ({
  id, clientId, clientName: clientId ?? "?", startsAt, durationMin: 45, topic: `topic-${id}`,
})

describe("G2-F1 bookingsForClient", () => {
  const all = [
    entry("a", "c1", "2026-11-01T10:00:00Z"),
    entry("b", "c2", "2026-11-02T10:00:00Z"),
    entry("c", "c1", "2026-12-01T10:00:00Z"),
    entry("d", undefined, "2026-12-02T10:00:00Z"),
  ]
  it("keeps only this client's bookings, newest first", () => {
    expect(bookingsForClient(all, "c1").map((e) => e.id)).toEqual(["c", "a"])
  })
  it("never gives an entry with no client id to anyone", () => {
    expect(bookingsForClient(all, "").map((e) => e.id)).toEqual([])
  })
})

describe("G2-F1 ClientSessionsCard", () => {
  it("shows only this client's bookings, not every client's", () => {
    mockSchedule.mockReturnValue(
      q([entry("a", "c1", "2026-11-01T10:00:00Z"), entry("b", "c2", "2026-11-02T10:00:00Z")]),
    )
    render(<ClientSessionsCard clientId="c1" />)
    expect(screen.getByText("topic-a")).toBeInTheDocument()
    expect(screen.queryByText("topic-b")).not.toBeInTheDocument()
    expect(screen.getByText("1 booked")).toBeInTheDocument()
  })

  it("says no sessions booked only when the schedule loaded and holds none for this client", () => {
    mockSchedule.mockReturnValue(q([entry("b", "c2", "2026-11-02T10:00:00Z")]))
    render(<ClientSessionsCard clientId="c1" />)
    expect(screen.getByText("No sessions booked with this client yet.")).toBeInTheDocument()
  })

  it("renders a failed schedule as a visible error, never an empty list", () => {
    mockSchedule.mockReturnValue(q(undefined, { isError: true }))
    render(<ClientSessionsCard clientId="c1" />)
    expect(screen.getByRole("alert")).toHaveTextContent(/failure, not an empty list/)
    expect(screen.queryByText(/No sessions booked/)).not.toBeInTheDocument()
  })
})

describe("G2-F1 ClientGoalsCard", () => {
  it("states the goals read, not a false empty", () => {
    mockClient.mockReturnValue(q(outcomes()))
    render(<ClientGoalsCard clientId="c1" />)
    expect(screen.getByText("3 set (2 confirmed) · you have reviewed 1")).toBeInTheDocument()
    expect(screen.queryByText("No goals defined yet.")).not.toBeInTheDocument()
  })

  it("renders not shared honestly", () => {
    mockClient.mockReturnValue(q(outcomes({ goals: m("not_shared") })))
    render(<ClientGoalsCard clientId="c1" />)
    expect(screen.getByText("Not shared by this client")).toBeInTheDocument()
  })

  it("does not claim there are no goals when the report is off", () => {
    mockClient.mockReturnValue(q(null))
    render(<ClientGoalsCard clientId="c1" />)
    expect(screen.getByText("Goals are not shown on this page.")).toBeInTheDocument()
    expect(screen.queryByText("No goals defined yet.")).not.toBeInTheDocument()
  })

  it("renders a failed read as a visible error", () => {
    mockClient.mockReturnValue(q(undefined, { isError: true }))
    render(<ClientGoalsCard clientId="c1" />)
    expect(screen.getByRole("alert")).toBeInTheDocument()
  })
})
