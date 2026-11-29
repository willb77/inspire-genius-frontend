/** @jest-environment jsdom */
/**
 * G-1: the practitioner's "Add task" form on the Roadmap tab.
 *
 * Drawn only when the parent says the server's switch reads on (`canAddTask`),
 * and never when the roadmap is not shared. A failure is rendered, not only
 * toasted.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import "@testing-library/jest-dom"

import { RoadmapTimeline } from "../RoadmapTimeline"
import { horizonForDueDate } from "../taskHorizon"
import type { Milestone, SummitGoal } from "@/types/development"

const createMutateAsync = jest.fn()
let createState: { isPending: boolean; isError: boolean; error: unknown } = {
  isPending: false,
  isError: false,
  error: null,
}

jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
}))
import { toast } from "sonner"

jest.mock("@/hooks/manager/development", () => ({
  useSharePlan: jest.fn(() => ({ mutate: jest.fn(), isPending: false })),
  useUpdateMilestone: jest.fn(() => ({ mutate: jest.fn(), isPending: false })),
}))
jest.mock("@/hooks/manager/development/useMilestones", () => ({
  useCreateTask: jest.fn(() => ({ mutateAsync: createMutateAsync, ...createState })),
}))

const goals: SummitGoal[] = [{ goalId: "goal-1", title: "Lead the Q3 launch" } as SummitGoal]
const milestone: Milestone = {
  milestoneId: "m1",
  goalId: "goal-1",
  title: "Existing",
  horizon: "d30",
  sequence: 1,
  status: "planned",
}

beforeEach(() => {
  createMutateAsync.mockReset()
  createState = { isPending: false, isError: false, error: null }
  jest.mocked(toast.success).mockClear()
})

function roadmap(props: Partial<React.ComponentProps<typeof RoadmapTimeline>> = {}) {
  return render(
    <RoadmapTimeline
      memberId="client-1"
      memberName="Casey"
      milestones={[milestone]}
      goals={goals}
      {...props}
    />,
  )
}

it("draws no Add task form unless the switch says so", () => {
  roadmap()
  expect(screen.queryByTestId("add-task-form")).not.toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "Add task" })).not.toBeInTheDocument()
})

it("draws the form when enabled, also over an empty roadmap", () => {
  const { unmount } = roadmap({ canAddTask: true })
  expect(screen.getByTestId("add-task-form")).toBeInTheDocument()
  unmount()
  roadmap({ canAddTask: true, milestones: [] })
  expect(screen.getByTestId("add-task-form")).toBeInTheDocument()
  expect(screen.getByText("No milestones planned yet.")).toBeInTheDocument()
})

it("never draws the form when the roadmap is not shared", () => {
  roadmap({ canAddTask: true, notShared: true })
  expect(screen.queryByTestId("add-task-form")).not.toBeInTheDocument()
  expect(screen.getByTestId("roadmap-not-shared")).toBeInTheDocument()
})

it("posts the title, the chosen goal and the due date as an ISO instant", async () => {
  createMutateAsync.mockResolvedValue({})
  roadmap({ canAddTask: true })
  fireEvent.change(screen.getByLabelText("Task"), { target: { value: "  Send the CV  " } })
  fireEvent.change(screen.getByLabelText("Goal"), { target: { value: "goal-1" } })
  fireEvent.change(screen.getByLabelText("Due date"), { target: { value: "2030-03-01" } })
  fireEvent.click(screen.getByRole("button", { name: "Add task" }))
  await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1))
  expect(createMutateAsync).toHaveBeenCalledWith({
    title: "Send the CV",
    goalId: "goal-1",
    dueDate: "2030-03-01T00:00:00.000Z",
    horizon: "y_plus",
  })
  await waitFor(() => expect(toast.success).toHaveBeenCalled())
})

it("sends no goalId and no dueDate when neither is chosen", async () => {
  createMutateAsync.mockResolvedValue({})
  roadmap({ canAddTask: true })
  fireEvent.change(screen.getByLabelText("Task"), { target: { value: "Call them" } })
  fireEvent.click(screen.getByRole("button", { name: "Add task" }))
  await waitFor(() => expect(createMutateAsync).toHaveBeenCalled())
  expect(createMutateAsync).toHaveBeenCalledWith({ title: "Call them", horizon: "d30" })
})

it("refuses an empty title and sends nothing", async () => {
  roadmap({ canAddTask: true })
  fireEvent.click(screen.getByRole("button", { name: "Add task" }))
  expect(await screen.findByText("Give the task a title")).toBeInTheDocument()
  expect(createMutateAsync).not.toHaveBeenCalled()
})

it("renders a failed create as an alert, with the server's own reason", () => {
  createState = {
    isPending: false,
    isError: true,
    error: { response: { data: { detail: "This member has not shared their development data with you" } } },
  }
  roadmap({ canAddTask: true })
  expect(screen.getByRole("alert")).toHaveTextContent(/has not shared their development data/)
})

it("keeps the form's text when the create fails", async () => {
  createMutateAsync.mockRejectedValue(new Error("nope"))
  roadmap({ canAddTask: true })
  fireEvent.change(screen.getByLabelText("Task"), { target: { value: "Keep me" } })
  fireEvent.click(screen.getByRole("button", { name: "Add task" }))
  await waitFor(() => expect(createMutateAsync).toHaveBeenCalled())
  expect(screen.getByLabelText("Task")).toHaveValue("Keep me")
  expect(toast.success).not.toHaveBeenCalled()
})

it("puts a due date in the roadmap lane it falls in", () => {
  const now = new Date("2030-01-01T00:00:00Z")
  expect(horizonForDueDate("", now)).toBe("d30")
  expect(horizonForDueDate("2030-01-20", now)).toBe("d30")
  expect(horizonForDueDate("2030-02-15", now)).toBe("d60")
  expect(horizonForDueDate("2030-03-20", now)).toBe("d90")
  expect(horizonForDueDate("2030-08-01", now)).toBe("q")
  expect(horizonForDueDate("2032-01-01", now)).toBe("y_plus")
})
