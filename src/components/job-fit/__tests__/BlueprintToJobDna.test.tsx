/**
 * @jest-environment jsdom
 *
 * BR-2 — a role blueprinted in Job Fit is published as a Job DNA blueprint
 * through the same path the authoring page uses, behind an org guard.
 *
 * Fixtures are neutral placeholder data. The review step is the REAL one
 * (imported from the authoring flow, not forked); only the network hooks are
 * mocked, so the request bodies asserted here are what the page really sends.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { ReviewStep } from "@/components/job-blueprint/job-dna/JobDnaDraftFlow"
import { KCE_MAX_CONTEXT } from "@/services/knowledge-continuity/llmGuards"
import { BlueprintToJobDna } from "../BlueprintToJobDna"
import { ROUTES } from "@/constants/routes"
import type { DraftBenchmarkResponse, DraftDimension } from "@/types/job-blueprint"

let mockIsSuperAdmin = false
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ hasRole: (r: string) => mockIsSuperAdmin && r === "super-admin" }),
}))

const mockNavigate = jest.fn()
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

const mockInvalidate = jest.fn()
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQueryClient: () => ({ invalidateQueries: mockInvalidate }),
}))

const draftMutateAsync = jest.fn()
const createMutateAsync = jest.fn()
const finalizeMutateAsync = jest.fn()

jest.mock("@/hooks/job-blueprint/useAllRoles", () => ({
  KCE_ORG_ID: "placeholder-org",
  useAllRoles: () => ({ roles: [], isLoading: false }),
}))
jest.mock("@/hooks/job-blueprint/useDraftBenchmark", () => ({
  useDraftBenchmark: () => ({ mutateAsync: draftMutateAsync, isPending: false }),
}))
jest.mock("@/hooks/job-blueprint/useJobDna", () => ({
  useCreateJobDna: () => ({ mutateAsync: createMutateAsync, isPending: false }),
  useFinalizeBenchmark: () => ({ mutateAsync: finalizeMutateAsync, isPending: false }),
}))

function dims(category: DraftDimension["category"], n: number): DraftDimension[] {
  return Array.from({ length: n }, (_, i) => ({
    dimension_id: i + 1,
    dimension_name: `${category} ${i + 1}`,
    category,
    rank_position: i + 1,
    rank_percent: 50,
    rate_value: 4,
    final_benchmark_percent: 50,
    interpretation: "unimportant",
    rate_source: "ai-proposed",
    ai_score: 50,
    ai_rate: 4,
    rate_min: 1,
    rate_max: 8,
    max_rate: 8,
  })) as DraftDimension[]
}

const DRAFT: DraftBenchmarkResponse = {
  role_title: "Sample Role",
  archetype: "managerial",
  rationale: "Placeholder rationale.",
  method: "rank-then-rate",
  rate_status: "ai-proposed",
  behaviors: dims("behavior", 8),
  aptitudes: dims("aptitude", 8),
  core_traits: dims("core-trait", 6),
} as DraftBenchmarkResponse

function httpError(status: number, detail: string) {
  return Object.assign(new Error("request failed"), { response: { status, data: { detail } } })
}

function renderIt(onSkip = jest.fn()) {
  render(
    <BlueprintToJobDna
      roleTitle="Sample Role"
      knowledgeAreas={["Area one", "Area two"]}
      archetype="managerial"
      onSkip={onSkip}
    />,
  )
  return onSkip
}

async function openReview() {
  fireEvent.click(screen.getByRole("button", { name: /draft the benchmark/i }))
  await waitFor(() => expect(screen.getByText("Blueprint drafted")).toBeInTheDocument())
}

const confirmAndSave = () => {
  fireEvent.click(screen.getByLabelText(/I have reviewed all 22 rates/))
  fireEvent.click(screen.getByRole("button", { name: /save role & blueprint/i }))
}

beforeEach(() => {
  jest.clearAllMocks()
  mockIsSuperAdmin = false
  draftMutateAsync.mockResolvedValue(DRAFT)
  createMutateAsync.mockResolvedValue({ id: "new-id", orgId: "org-1", status: "draft" })
  finalizeMutateAsync.mockResolvedValue({})
})

describe("BlueprintToJobDna", () => {
  it("drafts from the saved areas, then creates a DRAFT llm-draft blueprint and finalizes it", async () => {
    renderIt()
    await openReview()
    expect(draftMutateAsync).toHaveBeenCalledWith({
      role_title: "Sample Role",
      context: expect.stringContaining("- Area one\n- Area two"),
      archetype: "managerial",
    })

    confirmAndSave()
    await waitFor(() => expect(finalizeMutateAsync).toHaveBeenCalledTimes(1))

    const body = createMutateAsync.mock.calls[0][0]
    expect(body.benchmarkSource).toBe("llm-draft")
    // created as a draft: never asks for an active row, never names an org
    expect(body).not.toHaveProperty("status")
    expect(body).not.toHaveProperty("orgId")
    expect(body.behaviors).toHaveLength(8)
    expect(body.aptitudes).toHaveLength(8)
    expect(body.coreTraits).toHaveLength(6)
    expect(finalizeMutateAsync).toHaveBeenCalledWith(expect.objectContaining({ id: "new-id" }))
  })

  it("will not create anything until the reviewer confirms every rate", async () => {
    renderIt()
    await openReview()
    const save = screen.getByRole("button", { name: /save role & blueprint/i })
    expect(save).toBeDisabled()
    fireEvent.click(save)
    expect(createMutateAsync).not.toHaveBeenCalled()
    expect(finalizeMutateAsync).not.toHaveBeenCalled()
  })

  it("navigates to the role's fit DETAIL, not Matches, after publishing", async () => {
    renderIt()
    await openReview()
    confirmAndSave()
    const seeFit = await screen.findByRole("button", { name: /see my fit/i })
    fireEvent.click(seeFit)
    expect(mockNavigate).toHaveBeenCalledWith(ROUTES.JOB_FIT.detail("new-id"))
    expect(mockNavigate).not.toHaveBeenCalledWith(ROUTES.JOB_FIT.MATCHES)
  })

  it.each([["empty string", ""], ["blank", "   "], ["missing", undefined]])(
    "STOPS before finalize when the server stamped no organisation (%s), and says so",
    async (_label, orgId) => {
      createMutateAsync.mockResolvedValue({ id: "global-id", orgId, status: "draft" })
      renderIt()
      await openReview()
      confirmAndSave()

      const alert = await screen.findByRole("alert")
      expect(alert).toHaveTextContent(/no organisation/i)
      expect(alert).toHaveTextContent(/can't be published/i)
      expect(finalizeMutateAsync).not.toHaveBeenCalled()
      expect(screen.queryByRole("button", { name: /see my fit/i })).not.toBeInTheDocument()
    },
  )

  it("tells a super-admin why the role can't be published, and still never finalizes", async () => {
    mockIsSuperAdmin = true
    createMutateAsync.mockResolvedValue({ id: "global-id", orgId: "", status: "draft" })
    renderIt()
    await openReview()
    confirmAndSave()

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/Super-admin accounts save roles without an organisation/)
    expect(alert).toHaveTextContent(/ask a platform administrator to publish it as a global role/)
    expect(alert).not.toHaveTextContent(/Your account has no organisation/)
    expect(finalizeMutateAsync).not.toHaveBeenCalled()
  })

  it("keeps the original wording for a non-super-admin, and never finalizes", async () => {
    mockIsSuperAdmin = false
    createMutateAsync.mockResolvedValue({ id: "global-id", orgId: "", status: "draft" })
    renderIt()
    await openReview()
    confirmAndSave()

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(
      "Your account has no organisation, so this role can't be published. The unpublished draft was kept and is not ranked in My fit.",
    )
    expect(alert).not.toHaveTextContent(/Super-admin/)
    expect(finalizeMutateAsync).not.toHaveBeenCalled()
  })

  it("surfaces the server's own message when the draft is refused (403)", async () => {
    draftMutateAsync.mockRejectedValue(httpError(403, "Role not permitted to draft blueprints"))
    renderIt()
    fireEvent.click(screen.getByRole("button", { name: /draft the benchmark/i }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Role not permitted to draft blueprints")
    expect(createMutateAsync).not.toHaveBeenCalled()
  })

  it("surfaces the server's own message when create is refused (403) and does not finalize", async () => {
    createMutateAsync.mockRejectedValue(httpError(403, "Entitlement required for this action"))
    renderIt()
    await openReview()
    confirmAndSave()
    expect(await screen.findByText("Entitlement required for this action")).toBeInTheDocument()
    expect(finalizeMutateAsync).not.toHaveBeenCalled()
  })

  it("uses a generic message for a failure that has no message the person needs", async () => {
    draftMutateAsync.mockRejectedValue(httpError(500, "traceback internals"))
    renderIt()
    fireEvent.click(screen.getByRole("button", { name: /draft the benchmark/i }))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/couldn't draft the benchmark/i)
    expect(alert).not.toHaveTextContent("traceback internals")
  })

  it("lets the person decline: 'Not now' calls onSkip and drafts nothing", () => {
    const onSkip = renderIt()
    fireEvent.click(screen.getByRole("button", { name: /not now/i }))
    expect(onSkip).toHaveBeenCalledTimes(1)
    expect(draftMutateAsync).not.toHaveBeenCalled()
  })

  it("invalidates the My fit matches and detail caches after a publish", async () => {
    renderIt()
    await openReview()
    confirmAndSave()
    await screen.findByRole("button", { name: /see my fit/i })
    expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["job-fit", "matches"] })
    expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["job-fit", "detail"] })
  })

  it("does NOT invalidate on the no-org path or after a failed save", async () => {
    createMutateAsync.mockResolvedValueOnce({ id: "g", orgId: "", status: "draft" })
    renderIt()
    await openReview()
    confirmAndSave()
    await screen.findByText(/no organisation/i)
    expect(mockInvalidate).not.toHaveBeenCalled()
  })

  it("does NOT invalidate when finalize fails", async () => {
    finalizeMutateAsync.mockRejectedValue(httpError(500, "boom"))
    renderIt()
    await openReview()
    confirmAndSave()
    await screen.findByText(/couldn't publish this role/i)
    expect(mockInvalidate).not.toHaveBeenCalled()
  })

  it("shows the server's detail for a 503 from draft-benchmark", async () => {
    draftMutateAsync.mockRejectedValue(httpError(503, "Could not confirm your organisation; nothing was saved"))
    renderIt()
    fireEvent.click(screen.getByRole("button", { name: /draft the benchmark/i }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not confirm your organisation; nothing was saved")
  })

  it("shows the server's detail for a 503 from create, and does not finalize", async () => {
    createMutateAsync.mockRejectedValue(httpError(503, "Could not confirm your organisation; nothing was saved"))
    renderIt()
    await openReview()
    confirmAndSave()
    expect(await screen.findByText("Could not confirm your organisation; nothing was saved")).toBeInTheDocument()
    expect(finalizeMutateAsync).not.toHaveBeenCalled()
  })

  it("caps the drafting context at KCE_MAX_CONTEXT", async () => {
    render(
      <BlueprintToJobDna
        roleTitle="Sample Role"
        knowledgeAreas={["x".repeat(KCE_MAX_CONTEXT + 500)]}
        archetype=""
        onSkip={jest.fn()}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: /draft the benchmark/i }))
    await waitFor(() => expect(draftMutateAsync).toHaveBeenCalled())
    const ctx = draftMutateAsync.mock.calls[0][0].context as string
    expect(ctx.length).toBe(KCE_MAX_CONTEXT)
    expect(draftMutateAsync.mock.calls[0][0].archetype).toBe("auto")
  })

  it("does not enter review for a draft that is not Rank-then-Rate (no confirmation step exists)", async () => {
    draftMutateAsync.mockResolvedValue({ ...DRAFT, method: undefined })
    renderIt()
    fireEvent.click(screen.getByRole("button", { name: /draft the benchmark/i }))
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't draft the benchmark/i)
    expect(screen.queryByText("Blueprint drafted")).not.toBeInTheDocument()
    expect(createMutateAsync).not.toHaveBeenCalled()
  })

  it("ReviewStep in publish mode refuses a non-Rank-then-Rate draft: nothing created, error reported", async () => {
    const onError = jest.fn()
    render(
      <ReviewStep
        draft={{ ...DRAFT, method: undefined } as DraftBenchmarkResponse}
        onStartOver={jest.fn()}
        onSaved={jest.fn()}
        publish={{ onNoOrg: jest.fn(), onError }}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: /save role & blueprint/i }))
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1))
    expect(createMutateAsync).not.toHaveBeenCalled()
    expect(finalizeMutateAsync).not.toHaveBeenCalled()
  })

  it("authoring mode (no publish prop) is unchanged for a non-Rank-then-Rate draft: one click saves", async () => {
    const onSaved = jest.fn()
    render(
      <ReviewStep
        draft={{ ...DRAFT, method: undefined } as DraftBenchmarkResponse}
        onStartOver={jest.fn()}
        onSaved={onSaved}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: /save role & blueprint/i }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("Sample Role", "new-id"))
    expect(finalizeMutateAsync).toHaveBeenCalledTimes(1)
  })
})
