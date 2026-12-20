/**
 * @jest-environment jsdom
 *
 * BR-1 — Blueprint Studio's "saved" copy tells the truth.
 *
 * A role saved from the Studio is a KCE knowledge tree with no benchmark.
 * `fit_matches` ranks only active JobBlueprint rows, so it can never appear on
 * Matches. Both the post-save step and the saved-role view used to say the user
 * could now measure themselves against it. They now say the role is saved as a
 * knowledge blueprint, is not ranked in My fit yet, and where a fit comes from.
 * Behaviour is unchanged: the button still opens Matches.
 */
import { fireEvent, render, screen } from "@testing-library/react"

const navigate = jest.fn()
jest.mock("react-router-dom", () => ({ useNavigate: () => navigate }))
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}))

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

// BR-2: the review step reads the job-blueprint entitlement. This file pins the
// UN-entitled behaviour, which must not have moved.
jest.mock("@/verticals/core", () => ({
  useVerticalAccess: () => ({ hasAccess: false, isLoading: false, enabledVerticals: [] }),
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

import BlueprintStudioPage from "../BlueprintStudioPage"

beforeEach(() => jest.clearAllMocks())

// The claims that used to be on screen and are not true.
const FALSE_CLAIMS = [
  /now find out how you measure against them/i,
  /ready to measure yourself against/i,
  /how your profile lines up against this role/i,
  /\(recommended\)/i,
]

function reachDoneStep() {
  render(<BlueprintStudioPage />)
  fireEvent.change(screen.getByLabelText(/role title/i), { target: { value: "CIO" } })
  fireEvent.click(screen.getByRole("button", { name: /draft the blueprint/i }))
}

describe("Blueprint Studio — post-save step", () => {
  async function done() {
    reachDoneStep()
    fireEvent.click(await screen.findByRole("button", { name: /save role/i }))
    return screen.findByText(/saved “CIO”/i)
  }

  test("says it is saved as a knowledge blueprint, not ranked in My fit, and where a fit comes from", async () => {
    await done()
    expect(screen.getByText(/7 knowledge areas are saved as a knowledge blueprint/i)).toBeInTheDocument()
    expect(screen.getByText(/not ranked in My fit yet/i)).toBeInTheDocument()
    expect(screen.getByText(/author it on the Role Blueprint Match page/i)).toBeInTheDocument()
  })

  test("'See my fit' no longer claims a fit exists for this role", async () => {
    await done()
    expect(screen.getByText(/this saved role is not listed there yet/i)).toBeInTheDocument()
    for (const claim of FALSE_CLAIMS) expect(screen.queryByText(claim)).not.toBeInTheDocument()
  })

  test("behaviour unchanged: 'See my fit' still opens Matches", async () => {
    await done()
    fireEvent.click(screen.getByText("See my fit").closest("button") as HTMLElement)
    expect(navigate).toHaveBeenCalledWith("/vertical/job-fit/matches")
  })
})

describe("Blueprint Studio — saved role view", () => {
  function savedView() {
    render(<BlueprintStudioPage />)
    fireEvent.change(document.getElementById("saved_role") as HTMLSelectElement, { target: { value: "CIO" } })
  }

  test("says it is a saved knowledge blueprint that is not ranked in My fit yet", () => {
    savedView()
    expect(screen.getByText(/saved knowledge blueprint · 1 knowledge areas\. not ranked in my fit yet/i)).toBeInTheDocument()
    for (const claim of FALSE_CLAIMS) expect(screen.queryByText(claim)).not.toBeInTheDocument()
  })

  test("behaviour unchanged: 'See my fit' still opens Matches", () => {
    savedView()
    fireEvent.click(screen.getByRole("button", { name: /see my fit/i }))
    expect(navigate).toHaveBeenCalledWith("/vertical/job-fit/matches")
  })
})
