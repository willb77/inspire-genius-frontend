/** @jest-environment jsdom */
/**
 * G-1: the whole round trip, not each half (the TDS-U8 lesson: ship no control
 * whose round trip is incomplete).
 *
 * A fake growth-service sits behind `getApi()`; everything above it is real:
 * the services, the hooks, React Query, the Add-task form and the client's
 * "Mark done". The practitioner adds a task, the client sees it with its due
 * date, marks it done (the PATCH body is status only), and the practitioner's
 * Roadmap then shows it as Done. With the switch reading off, neither control
 * is drawn.
 */
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import "@testing-library/jest-dom"

import type { Milestone, SummitGoal } from "@/types/development"

type Req = { url: string; body?: unknown }
const patchBodies: unknown[] = []
const server: { switchOn: boolean; rows: Milestone[] } = { switchOn: true, rows: [] }

function reply(data: unknown) {
  return Promise.resolve({ data: { status: true, data } })
}

jest.mock("@/lib/agentApi", () => {
  const api = {
    get: (url: string) => {
      if (url === "/v1/growth/switches/between-session-tasks") {
        return reply({ enabled: server.switchOn })
      }
      if (url === "/v1/growth/me/milestones" || url === "/v1/growth/members/client-1/milestones") {
        // A copy: React Query's structural sharing would otherwise see the same
        // (mutated) array as "unchanged" and render nothing new.
        return reply(server.rows.map((r) => ({ ...r })))
      }
      return Promise.reject(new Error(`unexpected GET ${url}`))
    },
    post: (url: string, body: Record<string, unknown>) => {
      if (url !== "/v1/growth/members/client-1/milestones") {
        return Promise.reject(new Error(`unexpected POST ${url}`))
      }
      const row: Milestone = {
        milestoneId: `m${server.rows.length + 1}`,
        goalId: (body.goalId as string | undefined) ?? null,
        title: body.title as string,
        horizon: body.horizon as Milestone["horizon"],
        dueDate: body.dueDate as string | undefined,
        sequence: server.rows.length + 1,
        status: "planned",
      }
      server.rows.push(row)
      return reply(row)
    },
    patch: (url: string, body: Req["body"]) => {
      patchBodies.push(body)
      const id = url.split("/").pop()
      const row = server.rows.find((m) => m.milestoneId === id)
      if (!row) return Promise.reject(new Error("404"))
      row.status = (body as { status: Milestone["status"] }).status
      return reply(row)
    },
  }
  return { agentApi: api, getApi: () => api }
})
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }))
jest.mock("@/hooks/manager/development", () => ({
  useSharePlan: () => ({ mutate: jest.fn(), isPending: false }),
  useUpdateMilestone: () => ({ mutate: jest.fn(), isPending: false }),
}))

import { RoadmapTimeline } from "@/components/manager/development/tabs/RoadmapTimeline"
import MyMilestonesSection from "@/components/user/development/MyMilestonesSection"
import { useMilestones } from "@/hooks/manager/development/useMilestones"
import { useBetweenSessionTasksEnabled } from "@/hooks/switches/useBetweenSessionTasksEnabled"

const goals = [{ goalId: "goal-1", title: "Lead the Q3 launch" } as SummitGoal]

function Practitioner() {
  const tasksOn = useBetweenSessionTasksEnabled()
  const q = useMilestones("client-1")
  return (
    <RoadmapTimeline
      memberId="client-1"
      memberName="Casey"
      milestones={q.data ?? []}
      goals={goals}
      canAddTask={tasksOn}
    />
  )
}

function Refresh() {
  const qc = useQueryClient()
  return <button onClick={() => void qc.invalidateQueries()}>refresh-all</button>
}

function setup(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}

beforeEach(() => {
  server.switchOn = true
  server.rows = []
  patchBodies.length = 0
})

it("create -> the client sees it -> the client marks it done -> the practitioner sees Done", async () => {
  setup(
    <>
      <Refresh />
      <div data-testid="coach">
        <Practitioner />
      </div>
      <div data-testid="client">
        <MyMilestonesSection />
      </div>
    </>,
  )

  // The practitioner adds a task with a goal and a due date.
  fireEvent.change(await screen.findByLabelText("Task"), { target: { value: "Send the CV" } })
  fireEvent.change(screen.getByLabelText("Goal"), { target: { value: "goal-1" } })
  fireEvent.change(screen.getByLabelText("Due date"), { target: { value: "2030-03-01" } })
  fireEvent.click(within(screen.getByTestId("coach")).getByRole("button", { name: "Add task" }))
  await waitFor(() => expect(server.rows).toHaveLength(1))
  expect(server.rows[0]).toMatchObject({ title: "Send the CV", goalId: "goal-1" })
  expect(server.rows[0].dueDate).toBe("2030-03-01T00:00:00.000Z")

  // The client sees it, with its due date and as Planned.
  fireEvent.click(screen.getByText("refresh-all"))
  const client = screen.getByTestId("client")
  expect(await within(client).findByText("Send the CV")).toBeInTheDocument()
  expect(within(client).getByText(/Due 2030-03-01/)).toBeInTheDocument()
  expect(within(client).getByText("Planned")).toBeInTheDocument()

  // The client marks it done: the body is status only.
  fireEvent.click(await within(client).findByRole("button", { name: "Mark done" }))
  await waitFor(() => expect(server.rows[0].status).toBe("done"))
  expect(patchBodies).toEqual([{ status: "done" }])

  // The practitioner's Roadmap now shows it as Done.
  fireEvent.click(screen.getByText("refresh-all"))
  const coach = screen.getByTestId("coach")
  await waitFor(() => expect(within(coach).getAllByText("Done").length).toBeGreaterThan(0))
  expect(within(coach).queryByText("Planned")).not.toBeInTheDocument()
  // And the client's row no longer offers the control.
  await waitFor(() =>
    expect(within(client).queryByRole("button", { name: "Mark done" })).not.toBeInTheDocument(),
  )
})

it("draws neither control while the server's switch reads off", async () => {
  server.switchOn = false
  server.rows = [
    { milestoneId: "m1", goalId: "goal-1", title: "Existing", horizon: "d30", sequence: 1, status: "planned" },
  ]
  setup(
    <>
      <div data-testid="coach">
        <Practitioner />
      </div>
      <div data-testid="client">
        <MyMilestonesSection />
      </div>
    </>,
  )
  expect(await within(screen.getByTestId("client")).findByText("Existing")).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByTestId("add-task-form")).not.toBeInTheDocument())
  expect(screen.queryByRole("button", { name: "Mark done" })).not.toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "Add task" })).not.toBeInTheDocument()
})
