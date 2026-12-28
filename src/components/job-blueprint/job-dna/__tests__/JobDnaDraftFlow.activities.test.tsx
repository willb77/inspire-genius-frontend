/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { JobDnaDraftFlow } from "../JobDnaDraftFlow"
import type { DraftBenchmarkResponse, DraftDimension } from "@/types/job-blueprint"

/*
 * RWJD — the critical activities the drafter took from the job description.
 * They are a proposal: shown in the review step, editable, and sent as
 * deliverables.criticalActivities only once the reviewer confirms them. With
 * none drafted the review step and the create payload are unchanged.
 */

const mockNavigate = jest.fn()
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

const draftMutate = jest.fn()
const createMutateAsync = jest.fn()
const finalizeMutateAsync = jest.fn()

jest.mock("@/hooks/job-blueprint/useAllRoles", () => ({
  KCE_ORG_ID: "kce-capture",
  useAllRoles: () => ({ roles: [], isLoading: false }),
}))
jest.mock("@/hooks/job-blueprint/useDraftBenchmark", () => ({
  useDraftBenchmark: () => ({ mutate: draftMutate, isPending: false }),
}))
jest.mock("@/hooks/job-blueprint/useJobDna", () => ({
  useCreateJobDna: () => ({ mutateAsync: createMutateAsync, isPending: false }),
  useFinalizeBenchmark: () => ({ mutateAsync: finalizeMutateAsync, isPending: false }),
}))

const dim = (id: number, name: string, category: DraftDimension["category"], pct: number): DraftDimension => ({
  dimension_id: id,
  dimension_name: name,
  category,
  final_benchmark_percent: pct,
  rank_percent: pct,
  rate_value: 7,
  rank_position: id,
  interpretation: pct >= 70 ? "critical" : pct <= 20 ? "counter-productive" : "unimportant",
})

const ACTIVITIES = [
  "Plan weekly staffing schedules",
  "Monitor inbound and outbound shipment volumes",
  "Train new warehouse associates on safety procedures",
]

const draftWith = (critical_activities?: string[]): DraftBenchmarkResponse => ({
  role_title: "Operations Lead",
  archetype: "operational",
  rationale: "Hands-on delivery role.",
  behaviors: Array.from({ length: 8 }, (_, i) => dim(i + 1, `Beh${i + 1}`, "behavior", 80 - i * 5)),
  aptitudes: Array.from({ length: 8 }, (_, i) => dim(i + 1, `Apt${i + 1}`, "aptitude", 60 - i * 3)),
  core_traits: Array.from({ length: 6 }, (_, i) => dim(i + 1, `Trait${i + 1}`, "core-trait", 50 - i * 2)),
  ...(critical_activities ? { critical_activities } : {}),
})

async function openReview(draft: DraftBenchmarkResponse) {
  draftMutate.mockImplementation((_body, opts) => opts?.onSuccess?.(draft))
  render(<JobDnaDraftFlow />)
  fireEvent.change(screen.getByLabelText("Role title"), { target: { value: "Operations Lead" } })
  fireEvent.click(screen.getByRole("button", { name: /draft the blueprint/i }))
  await waitFor(() => expect(screen.getByText("Blueprint drafted")).toBeInTheDocument())
}

const saveButton = () => screen.getByRole("button", { name: /save role & blueprint/i })
const confirmBox = () => screen.getByLabelText(/I have checked these \d+ critical activities/)

beforeEach(() => {
  jest.clearAllMocks()
  createMutateAsync.mockResolvedValue({ id: "new-id" })
  finalizeMutateAsync.mockResolvedValue({})
})

describe("JobDnaDraftFlow — critical activities (RWJD)", () => {
  it("shows the drafted activities and saves nothing until they are confirmed", async () => {
    await openReview(draftWith(ACTIVITIES))
    expect(screen.getByText("Critical activities")).toBeInTheDocument()
    expect(screen.getByLabelText("Critical activity 1")).toHaveValue(ACTIVITIES[0])
    expect(screen.getByLabelText("Critical activity 3")).toHaveValue(ACTIVITIES[2])

    expect(saveButton()).toBeDisabled()
    fireEvent.click(saveButton())
    expect(createMutateAsync).not.toHaveBeenCalled()

    fireEvent.click(confirmBox())
    expect(saveButton()).toBeEnabled()
    fireEvent.click(saveButton())
    await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1))
    expect(createMutateAsync.mock.calls[0][0].deliverables).toEqual({
      jobDescription: "",
      kpis: [],
      criticalActivities: ACTIVITIES,
      keyInteractions: [],
    })
  })

  it("saves exactly the edited list: an edit, a removal and an addition", async () => {
    await openReview(draftWith(ACTIVITIES))
    fireEvent.change(screen.getByLabelText("Critical activity 1"), {
      target: { value: "Plan weekly staffing schedules for three shifts" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Remove critical activity 2" }))
    fireEvent.change(screen.getByLabelText("Add a critical activity"), { target: { value: "  Prepare the monthly cost report " } })
    fireEvent.click(screen.getByRole("button", { name: /^add$/i }))

    fireEvent.click(confirmBox())
    fireEvent.click(saveButton())
    await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1))
    expect(createMutateAsync.mock.calls[0][0].deliverables.criticalActivities).toEqual([
      "Plan weekly staffing schedules for three shifts",
      ACTIVITIES[2],
      "Prepare the monthly cost report",
    ])
  })

  it("a change after confirming clears the confirmation", async () => {
    await openReview(draftWith(ACTIVITIES))
    fireEvent.click(confirmBox())
    expect(saveButton()).toBeEnabled()
    fireEvent.change(screen.getByLabelText("Critical activity 2"), { target: { value: "Something else" } })
    expect(confirmBox()).not.toBeChecked()
    expect(saveButton()).toBeDisabled()
  })

  it("with every activity removed, saves without deliverables and needs no confirmation", async () => {
    await openReview(draftWith(ACTIVITIES.slice(0, 1)))
    fireEvent.click(screen.getByRole("button", { name: "Remove critical activity 1" }))
    expect(screen.getByTestId("draft-activities-none")).toBeInTheDocument()
    expect(screen.queryByLabelText(/I have checked these/)).not.toBeInTheDocument()
    fireEvent.click(saveButton())
    await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1))
    expect("deliverables" in createMutateAsync.mock.calls[0][0]).toBe(false)
  })

  it.each([
    ["an empty list", []],
    ["an older drafter (no field)", undefined],
  ])("with %s, the review step and the payload are as before", async (_label, acts) => {
    await openReview(draftWith(acts as string[] | undefined))
    expect(screen.queryByTestId("draft-activities")).not.toBeInTheDocument()
    expect(saveButton()).toBeEnabled()
    fireEvent.click(saveButton())
    await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1))
    expect("deliverables" in createMutateAsync.mock.calls[0][0]).toBe(false)
  })
})
