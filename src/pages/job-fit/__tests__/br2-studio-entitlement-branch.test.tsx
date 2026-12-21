/**
 * @jest-environment jsdom
 *
 * BR-2 — the entitlement branch on Blueprint Studio's save.
 *
 * Without the job-blueprint entitlement the save ends exactly as before (the
 * knowledge-tree done step, no Job DNA call). With it, the same save goes on to
 * the publish step. The tree save itself runs either way.
 */
import { fireEvent, render, screen } from "@testing-library/react"

const navigate = jest.fn()
jest.mock("react-router-dom", () => ({ useNavigate: () => navigate }))
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}))

jest.mock("@/context/useAuth", () => ({ useAuth: () => ({ hasRole: () => false }) }))

const NODES = [
  { ref: "a", parent_ref: null, name: "Budgeting", node_type: "domain", section: "Finance", depth: 0, rationale: null },
]

const generateMutate = jest.fn((_body: unknown, opts: { onSuccess: (bp: unknown) => void }) =>
  opts.onSuccess({
    role_title: "CIO",
    archetype: "executive",
    archetype_rationale: "Strategy led",
    sections: ["Finance"],
    nodes: NODES,
  }),
)
const persistMutate = jest.fn((_body: unknown, opts: { onSuccess: (res: unknown) => void }) =>
  opts.onSuccess({ created: 7 }),
)
const loadSavedMutate = jest.fn((_title: string, opts: { onSuccess: (bp: unknown) => void }) =>
  opts.onSuccess({ role_title: "CIO", nodes: NODES }),
)

let mockEntitled = false
jest.mock("@/verticals/core", () => ({
  useVerticalAccess: () => ({ hasAccess: mockEntitled, isLoading: false, enabledVerticals: [] }),
}))

jest.mock("@/hooks/knowledge-continuity/useGenerateBlueprint", () => ({
  useGenerateBlueprint: () => ({ mutate: generateMutate, isPending: false }),
}))
jest.mock("@/hooks/knowledge-continuity/usePersistBlueprint", () => ({
  usePersistBlueprint: () => ({ mutate: persistMutate, isPending: false }),
}))
jest.mock("@/hooks/job-blueprint", () => ({
  useJobDnaList: () => ({ data: [], isLoading: false }),
}))
jest.mock("@/hooks/knowledge-continuity/useJobDnaSeed", () => ({
  useJobDnaSeed: () => ({ mutate: jest.fn(), isPending: false }),
}))
jest.mock("@/hooks/knowledge-continuity/useSavedRoles", () => ({
  useSavedRoles: () => ({
    data: [{ role_title: "CIO", node_count: 7 }],
    isLoading: false,
    isError: false,
    error: null,
  }),
}))
jest.mock("@/hooks/knowledge-continuity/useSavedRoleBlueprint", () => ({
  useSavedRoleBlueprint: () => ({ mutate: loadSavedMutate, isPending: false }),
}))
jest.mock("@/lib/extractRoleText", () => ({
  ACCEPTED_ROLE_FILE_TYPES: ".txt,.pdf,.docx",
  extractRoleText: jest.fn(),
}))

jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}))
jest.mock("@/hooks/job-blueprint/useDraftBenchmark", () => ({
  useDraftBenchmark: () => ({ mutateAsync: jest.fn(), isPending: false }),
}))

import BlueprintStudioPage from "../BlueprintStudioPage"

beforeEach(() => {
  jest.clearAllMocks()
  mockEntitled = false
})

async function saveTheTree() {
  render(<BlueprintStudioPage />)
  fireEvent.change(screen.getByLabelText(/role title/i), { target: { value: "CIO" } })
  fireEvent.click(screen.getByRole("button", { name: /draft the blueprint/i }))
  fireEvent.click(await screen.findByRole("button", { name: /save role/i }))
}

describe("Blueprint Studio — entitlement branch on save", () => {
  test("un-entitled: legacy done step, tree saved, no publish step", async () => {
    mockEntitled = false
    await saveTheTree()
    expect(await screen.findByText(/saved “CIO”/i)).toBeInTheDocument()
    expect(persistMutate).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/publish this role/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /draft the benchmark/i })).not.toBeInTheDocument()
  })

  test("entitled: the tree still saves, then the publish step is offered instead of the done step", async () => {
    mockEntitled = true
    await saveTheTree()
    expect(await screen.findByText(/publish this role to role blueprint match/i)).toBeInTheDocument()
    expect(persistMutate).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("button", { name: /draft the benchmark/i })).toBeInTheDocument()
    expect(screen.queryByText(/saved “CIO”/i)).not.toBeInTheDocument()
  })

  test("entitled, declined: 'Not now' falls back to the legacy done step", async () => {
    mockEntitled = true
    await saveTheTree()
    fireEvent.click(await screen.findByRole("button", { name: /not now/i }))
    expect(await screen.findByText(/saved “CIO”/i)).toBeInTheDocument()
  })
})
