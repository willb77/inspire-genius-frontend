/**
 * Milestones, self-scoped. Read-only unless the server's `between_session_tasks`
 * switch reads on (G-1); then a "Start" / "Mark done" control per row, status
 * only.
 *
 * With the switch off the empty state says who CAN put a milestone here rather
 * than offering a control that cannot save, and no control appears on any row.
 */
import { fireEvent, render, screen } from "@testing-library/react"
import type { Milestone } from "@/types/development"

const useMyMilestones = jest.fn()
const moveMutate = jest.fn()
let moveState: { isPending: boolean; isError: boolean; error: unknown } = {
  isPending: false,
  isError: false,
  error: null,
}
jest.mock("@/hooks/me/useMyDevelopment", () => ({
  useMyMilestones: () => useMyMilestones(),
  useUpdateMyMilestoneStatus: () => ({ mutate: moveMutate, ...moveState }),
}))
let tasksOn = false
jest.mock("@/hooks/switches/useBetweenSessionTasksEnabled", () => ({
  useBetweenSessionTasksEnabled: () => tasksOn,
}))

import MyMilestonesSection from "../MyMilestonesSection"

const milestone = (over: Partial<Milestone> = {}): Milestone => ({
  milestoneId: "m1",
  goalId: "g1",
  title: "Run a review unaided",
  horizon: "d30",
  sequence: 1,
  status: "planned",
  ...over,
})

function query(over: Record<string, unknown> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
    ...over,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  tasksOn = false
  moveState = { isPending: false, isError: false, error: null }
  useMyMilestones.mockReturnValue(query({ data: [] }))
})

it("says a milestone is set with a coach, because nothing here can add one", () => {
  render(<MyMilestonesSection />)
  expect(screen.getByText("No milestones on your roadmap yet.")).toBeInTheDocument()
  expect(screen.getByText(/no way to add one from this page/i)).toBeInTheDocument()
  // No control that cannot save — the failure this lane has shipped before.
  expect(screen.queryByRole("button", { name: /add/i })).not.toBeInTheDocument()
})

it("distinguishes a failed read from an empty roadmap", () => {
  useMyMilestones.mockReturnValue(query({ isError: true, error: new Error("boom") }))
  render(<MyMilestonesSection />)
  expect(screen.getByRole("alert")).toHaveTextContent(/couldn't load this section/i)
  expect(screen.queryByText("No milestones on your roadmap yet.")).not.toBeInTheDocument()
})

it("groups by horizon in the canonical order, and omits an empty lane", () => {
  useMyMilestones.mockReturnValue(
    query({
      data: [
        milestone({ milestoneId: "m2", horizon: "d90", title: "Later thing" }),
        milestone({ milestoneId: "m1", horizon: "d30", title: "Sooner thing" }),
      ],
    }),
  )
  const { container } = render(<MyMilestonesSection />)
  const text = container.textContent ?? ""
  expect(text.indexOf("30 days")).toBeGreaterThan(-1)
  expect(text.indexOf("30 days")).toBeLessThan(text.indexOf("90 days"))
  // Five empty lanes would read as five things going wrong.
  expect(screen.queryByText("60 days")).not.toBeInTheDocument()
  expect(screen.queryByText("12 months+")).not.toBeInTheDocument()
})

it("orders within a lane by the server's sequence, not by arrival", () => {
  useMyMilestones.mockReturnValue(
    query({
      data: [
        milestone({ milestoneId: "b", sequence: 2, title: "Second" }),
        milestone({ milestoneId: "a", sequence: 1, title: "First" }),
      ],
    }),
  )
  const { container } = render(<MyMilestonesSection />)
  const text = container.textContent ?? ""
  expect(text.indexOf("First")).toBeLessThan(text.indexOf("Second"))
})

it("gives the reason a milestone is blocked, not just the badge", () => {
  useMyMilestones.mockReturnValue(
    query({
      data: [milestone({ status: "blocked", blockedReason: "Waiting on a budget decision" })],
    }),
  )
  render(<MyMilestonesSection />)
  expect(screen.getByText("Blocked")).toBeInTheDocument()
  // "Blocked" alone tells the person nothing they can act on.
  expect(screen.getByText(/Waiting on a budget decision/)).toBeInTheDocument()
})

describe("G-1: marking a task done", () => {
  const rows = () =>
    useMyMilestones.mockReturnValue(
      query({
        data: [
          milestone({ milestoneId: "p", title: "Planned one", status: "planned", sequence: 1 }),
          milestone({ milestoneId: "i", title: "Going one", status: "in_progress", sequence: 2 }),
          milestone({ milestoneId: "d", title: "Finished one", status: "done", sequence: 3 }),
        ],
      }),
    )

  it("offers no control on any row while the switch is off", () => {
    rows()
    render(<MyMilestonesSection />)
    expect(screen.queryByRole("button", { name: /mark done/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^start$/i })).not.toBeInTheDocument()
  })

  it("offers Start on a planned row and Mark done on every unfinished row, none on a done one", () => {
    tasksOn = true
    rows()
    render(<MyMilestonesSection />)
    expect(screen.getAllByRole("button", { name: /mark done/i })).toHaveLength(2)
    expect(screen.getAllByRole("button", { name: /^start$/i })).toHaveLength(1)
  })

  it("sends the milestone id and the chosen status, and only those", () => {
    tasksOn = true
    rows()
    render(<MyMilestonesSection />)
    fireEvent.click(screen.getAllByRole("button", { name: /mark done/i })[0])
    expect(moveMutate).toHaveBeenCalledWith({ milestoneId: "p", status: "done" })
    fireEvent.click(screen.getByRole("button", { name: /^start$/i }))
    expect(moveMutate).toHaveBeenCalledWith({ milestoneId: "p", status: "in_progress" })
  })

  it("renders a failed write as an alert, with the server's reason", () => {
    tasksOn = true
    rows()
    moveState = {
      isPending: false,
      isError: true,
      error: { response: { data: { detail: "Milestone not found" } } },
    }
    render(<MyMilestonesSection />)
    expect(screen.getByRole("alert")).toHaveTextContent("Milestone not found")
  })
})
