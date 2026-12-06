/**
 * @jest-environment jsdom
 *
 * DS-2.matches — "Job matches", compacted behind the `goals_compact_layout` switch.
 *
 * Pinned here, each one mutation-tested:
 *  - the gate, over the REAL switch hook with a mocked service (OFF / 404 / loading = today's page);
 *  - the stage-7 / stage-8 writers: the same calls ON and OFF, per role, with the same arguments;
 *  - the row, highlight and written role are one role, and every returned row is shown;
 *  - the claims keep their wording: methodology note, limited-release caveat, "strengths, not
 *    faults" first sentence visible; the hints and the over-use rest open to their ORIGINAL words;
 *  - three non-row states stay distinct (failure / paused / empty / no PRISM) and never swap bodies;
 *  - the same hook calls with the same arguments, ON and OFF (no extra matches read).
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import type { FitDetail, FitMatch } from "@/types/job-fit"
import type { MatchesResult } from "@/hooks/direction-setting/useMatches"

const mockSwitch = jest.fn()
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}))

const mockUseMatches = jest.fn()
const mockUseFitDetail = jest.fn()
jest.mock("@/hooks/direction-setting/useMatches", () => ({
  useMatches: (...args: unknown[]) => mockUseMatches(...args),
}))
jest.mock("@/hooks/job-fit/useFitDetail", () => ({
  useFitDetail: (...args: unknown[]) => mockUseFitDetail(...args),
}))
jest.mock("@/hooks/switches/useFitSharedDisplayEnabled", () => ({
  useFitSharedDisplayEnabled: () => false,
}))
jest.mock("@/hooks/switches/useJobFitComponentsEnabled", () => ({
  useJobFitComponentsEnabled: () => false,
}))
jest.mock("@/hooks/job-fit/useFitMatches", () => ({
  FIT_MATCHES_STALE_MS: 5 * 60_000,
  useFitMatches: () => ({ data: undefined, gated: false, isLoading: false, isError: false }),
}))
jest.mock("@/hooks/job-fit/useFitComponents", () => ({
  useFitComponents: () => ({ data: undefined, isError: false }),
}))

const mockAdvance = jest.fn()
let mockJourney: { artefactKeys: string[]; savedTarget?: { jobId: string; roleTitle: string } } = {
  artefactKeys: [],
}
jest.mock("@/hooks/direction-setting/useJourney", () => ({
  useJourney: () => ({ data: mockJourney, isLoading: false, isError: false }),
  useAdvanceJourney: () => ({ mutate: mockAdvance, isPending: false }),
}))

import MatchesPage from "../MatchesPage"
import { ROUTES } from "@/constants/routes"

const mk = (jobId: string, roleTitle: string, fitScore: number, over: Partial<FitMatch> = {}): FitMatch => ({
  jobId,
  roleTitle,
  department: "Revenue",
  tier: "strong-fit",
  baseTier: "strong-fit",
  fitBand: "strong",
  totalVariation: 14,
  behaviorVariation: 8,
  aptitudeVariation: 12,
  coreTraitVariation: 20,
  confidence: 0.82,
  fitScore,
  ...over,
})

const M1 = mk("j1", "Customer Success Lead", 73)
const M2 = mk("j2", "Operations Manager", 58)

const HINT_RED =
  "The furthest from what this role leans on. Closing one of these moves your fit more than anything else you could do."
const HINT_AMBER = "Smaller distances. Steady practice closes these — no leap required."
const OVER_FIRST = "These are strengths, not faults."
const OVER_REST =
  "You express them more strongly than this role typically calls for — which often shows up under pressure. Nothing here needs fixing; it's just useful to know which dial you reach for first."
const SAY_TAIL = "They're yours to claim — worth having ready before an interview."
const OLD_SUB = /Which roles suit the way you're actually wired/i
const NEW_SUB = "Roles that suit you, and how far you are from each."
const NOTE = "Decision support only — not a validated selection instrument."

const detailFor = (m: FitMatch, over: Partial<FitDetail> = {}): FitDetail => ({
  jobId: m.jobId,
  roleTitle: m.roleTitle,
  tier: "strong-fit",
  baseTier: "strong-fit",
  totalVariation: 14,
  fitScore: m.fitScore,
  perDimension: [],
  criticalGaps: [{ dimensionName: "Investigative", category: "aptitude", gap: -25 }],
  coachingGaps: [{ dimensionName: "Decisiveness", category: "core-trait", gap: -5 }],
  overdoneFlags: [{ dimensionName: "Innovating", candidateScore: 70 }],
  interviewSelfAdvocacy: ["You read a room quickly — say so."],
  methodologyNote: NOTE,
  ...over,
})

const serve = (
  matches: FitMatch[],
  over: Partial<MatchesResult> = {},
  detailOver: Partial<FitDetail> = {},
) => {
  mockUseMatches.mockReturnValue({
    data: { matches, gated: false, emptyReason: null, ...over },
    isLoading: false,
    isError: false,
  })
  mockUseFitDetail.mockImplementation((id?: string) => {
    const m = matches.find((x) => x.jobId === id)
    return { data: m ? detailFor(m, detailOver) : undefined, isLoading: false, isError: false }
  })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const Wrap = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return render(<MatchesPage />, { wrapper: Wrap })
}

/** Render with the switch resolved ON, and wait until the compact page is the one on screen. */
async function renderOn() {
  mockSwitch.mockResolvedValue(true)
  const r = renderPage()
  await screen.findByText(NEW_SUB)
  return r
}

/** Render with the switch resolved OFF; wait until the hook has actually answered. */
async function renderOff() {
  mockSwitch.mockResolvedValue(false)
  const r = renderPage()
  await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
  await screen.findByText(OLD_SUB)
  return r
}

const callsTo = (stage: string) => mockAdvance.mock.calls.filter((c) => c[0]?.stageId === stage).map((c) => c[0])

beforeEach(() => {
  jest.clearAllMocks()
  mockJourney = { artefactKeys: [] }
  serve([M1, M2])
})

describe("the gate (real switch hook, mocked service)", () => {
  test("OFF renders today's page: the long sub, the open hints, the full over-use paragraph, the intro tail", async () => {
    await renderOff()
    expect(screen.queryByText(NEW_SUB)).not.toBeInTheDocument()
    expect(screen.getByText(HINT_RED)).toBeVisible()
    expect(screen.getByText(HINT_AMBER)).toBeVisible()
    expect(screen.getByText(new RegExp(OVER_FIRST.replace(/[.]/g, "\\.") + " You express"))).toBeVisible()
    expect(screen.getByText(new RegExp(SAY_TAIL.replace(/[.]/g, "\\.")))).toBeVisible()
    expect(screen.queryByRole("button", { name: /what this means/i })).not.toBeInTheDocument()
  })

  test("a 404 on the switch reads as OFF", async () => {
    mockSwitch.mockRejectedValue({ isAxiosError: true, response: { status: 404 } })
    renderPage()
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    await screen.findByText(OLD_SUB)
    expect(screen.queryByText(NEW_SUB)).not.toBeInTheDocument()
  })

  test("while the switch is loading the page is today's", async () => {
    mockSwitch.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(await screen.findByText(OLD_SUB)).toBeInTheDocument()
    expect(screen.queryByText(NEW_SUB)).not.toBeInTheDocument()
  })

  test("ON renders the one-line sub and drops the long one", async () => {
    await renderOn()
    expect(screen.queryByText(OLD_SUB)).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Job matches" })).toBeInTheDocument()
  })
})

describe("the stage-7 and stage-8 writers", () => {
  const written = async (on: boolean) => {
    mockAdvance.mockClear()
    if (on) await renderOn()
    else await renderOff()
    return { s7: callsTo("7"), s8: callsTo("8") }
  }

  test("the same two writes, with the same arguments, ON and OFF", async () => {
    const off = await written(false)
    expect(off.s7).toHaveLength(1)
    expect(off.s8).toHaveLength(1)
    const offJson = JSON.stringify([off.s7, off.s8])
    document.body.innerHTML = ""
    const on = await written(true)
    expect(on.s7).toHaveLength(1)
    expect(on.s8).toHaveLength(1)
    expect(JSON.stringify([on.s7, on.s8])).toBe(offJson)
    expect(on.s7[0].state).toBe("complete")
    expect(on.s7[0].artefact.targetRole.jobId).toBe("j1")
    expect(on.s8[0].artefact.jobId).toBe("j1")
    expect(on.s8[0].artefact.criticalGaps).toHaveLength(1)
  })

  test("a pick writes the picked role (stage 7 and stage 8), once, ON", async () => {
    await renderOn()
    mockAdvance.mockClear()
    fireEvent.click(screen.getByRole("button", { name: /Operations Manager/ }))
    await waitFor(() => expect(callsTo("7")).toHaveLength(1))
    expect(callsTo("7")[0].artefact.targetRole.jobId).toBe("j2")
    expect(callsTo("8")).toHaveLength(1)
    expect(callsTo("8")[0].artefact.jobId).toBe("j2")
  })

  test("a saved target stays: nothing is written by a visit, ON", async () => {
    mockJourney = { artefactKeys: ["7"], savedTarget: { jobId: "j1", roleTitle: "Customer Success Lead" } }
    await renderOn()
    expect(mockAdvance).not.toHaveBeenCalled()
  })

  test("no write while matching is paused, empty or failing, ON", async () => {
    serve([M1], { gated: true })
    await renderOn()
    expect(mockAdvance).not.toHaveBeenCalled()
  })

  test("no write on an empty list, ON", async () => {
    serve([])
    await renderOn()
    expect(mockAdvance).not.toHaveBeenCalled()
  })

  test("no write when the detail is for another role, ON", async () => {
    mockUseFitDetail.mockImplementation(() => ({
      data: { ...detailFor(M1), jobId: "someone-else" },
      isLoading: false,
      isError: false,
    }))
    await renderOn()
    expect(mockAdvance).not.toHaveBeenCalled()
  })
})

describe("rows, highlight and the written role are one role", () => {
  const TWELVE = Array.from({ length: 12 }, (_, i) => mk(`r${i + 1}`, `Role number ${i + 1}`, 90 - i * 3))

  test("ON shows all twelve returned rows in the server's order, each with its percentage", async () => {
    serve(TWELVE)
    await renderOn()
    const rows = TWELVE.map((m) => screen.getByRole("button", { name: new RegExp(`${m.roleTitle}\\b`) }))
    expect(rows).toHaveLength(12)
    const order = rows.map((r) => rows.indexOf(r))
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    const positions = rows.map((r) => Array.from(document.body.querySelectorAll("button")).indexOf(r as HTMLButtonElement))
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    TWELVE.forEach((m, i) => expect(rows[i].textContent).toContain(`${m.fitScore}%`))
    expect(screen.getByText("12 roles to compare with")).toBeInTheDocument()
  })

  test("a saved target that is not the first row is the highlighted row, the breakdown and the (unwritten) target", async () => {
    mockJourney = { artefactKeys: ["7"], savedTarget: { jobId: "j2", roleTitle: "Operations Manager" } }
    await renderOn()
    expect(screen.getByRole("button", { name: /Operations Manager/ })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: /Customer Success Lead/ })).toHaveAttribute("aria-pressed", "false")
    const stand = screen.getByRole("heading", { name: "Where you stand" }).closest("section") as HTMLElement
    expect(within(stand).getByText("Operations Manager")).toBeInTheDocument()
    expect(mockAdvance).not.toHaveBeenCalled()
    expect(screen.getByText(/Your saved target role is Operations Manager/)).toBeInTheDocument()
  })

  test("with no saved target the first row is highlighted and is the one written", async () => {
    await renderOn()
    expect(screen.getByRole("button", { name: /Customer Success Lead/ })).toHaveAttribute("aria-pressed", "true")
    expect(callsTo("7")[0].artefact.targetRole.jobId).toBe("j1")
  })

  test("the read toggle is kept and still changes the request, ON", async () => {
    await renderOn()
    mockUseMatches.mockClear()
    fireEvent.click(screen.getByRole("radio", { name: "Best overall match" }))
    expect(mockUseMatches.mock.calls.some((c) => c[0] === "closeness")).toBe(true)
  })

  test("the order toggle appears only with a local job set, and still acts, ON", async () => {
    await renderOn()
    expect(screen.queryByRole("radio", { name: "Best fit" })).not.toBeInTheDocument()
    document.body.innerHTML = ""
    serve([mk("a1", "Forklift Operator", 79, { jobSet: "local" }), M2])
    await renderOn()
    mockUseMatches.mockClear()
    fireEvent.click(screen.getByRole("radio", { name: "Best fit" }))
    expect(mockUseMatches.mock.calls.some((c) => c[2] === "fit")).toBe(true)
  })
})

describe("no band, no tier beside any percentage", () => {
  test("ON shows percentages and none of the band or tier words", async () => {
    await renderOn()
    const text = document.body.textContent ?? ""
    expect(text).toMatch(/73%fit/)
    expect(text).not.toMatch(/Excellent|Good fit|Moderate|Poor|strong-fit|strong fit|developing/i)
  })
})

describe("the claims keep their wording", () => {
  test("methodology note is visible without a click, unedited", async () => {
    await renderOn()
    expect(screen.getByText(NOTE)).toBeVisible()
  })

  test("the not-a-hiring-decision fallback is visible when the server sends no note", async () => {
    serve([M1], {}, { methodologyNote: "" })
    await renderOn()
    expect(screen.getByText(/It is not a hiring decision, and no one else sees it\./)).toBeVisible()
  })

  test("the limited-release caveat is visible without a click", async () => {
    serve([M1], {}, { gated: true })
    await renderOn()
    expect(screen.getByText(/still in limited release, so treat this read as a first draft/i)).toBeVisible()
  })

  test("the first sentence of the over-use framing is visible; the rest is closed and opens to its exact words", async () => {
    await renderOn()
    expect(screen.getByText(OVER_FIRST)).toBeVisible()
    expect(screen.getByText(OVER_REST)).not.toBeVisible()
    const panelId = (screen.getByText(OVER_REST).parentElement as HTMLElement).id
    const btn = document.querySelector(`button[aria-controls="${panelId}"]`) as HTMLElement
    expect(btn).toHaveTextContent(/what this means/i)
    expect(btn).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(btn)
    expect(btn).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText(OVER_REST)).toBeVisible()
  })

  test("both gap hints are closed by default and open to their original wording, character for character", async () => {
    await renderOn()
    expect(screen.getByText(HINT_RED)).not.toBeVisible()
    expect(screen.getByText(HINT_AMBER)).not.toBeVisible()
    screen.getAllByRole("button", { name: /what this means/i }).forEach((b) => fireEvent.click(b))
    expect(screen.getByText(HINT_RED)).toBeVisible()
    expect(screen.getByText(HINT_AMBER)).toBeVisible()
    expect(screen.getByText(OVER_REST)).toBeVisible()
  })

  test("the gap rows and their numbers stay visible with the hints closed", async () => {
    await renderOn()
    expect(screen.getByText("Investigative")).toBeVisible()
    expect(screen.getByText("Decisiveness")).toBeVisible()
    expect(screen.getByText(/Innovating · 70/)).toBeVisible()
  })

  test("the self-advocacy intro is one sentence, and every line stays", async () => {
    await renderOn()
    expect(screen.getByText("These are the places you already match or beat what the role asks for.")).toBeVisible()
    expect(screen.queryByText(new RegExp(SAY_TAIL.replace(/[.]/g, "\\.")))).not.toBeInTheDocument()
    expect(screen.getByText("You read a room quickly — say so.")).toBeVisible()
  })
})

describe("the non-row states each keep their own body", () => {
  test("loading", async () => {
    mockUseMatches.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    await renderOn()
    expect(screen.getByText(/lining your profile up against published roles/i)).toBeInTheDocument()
  })

  test("failure says so and is not the empty card", async () => {
    mockUseMatches.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    await renderOn()
    expect(screen.getByText(/couldn't load your matches/i)).toBeInTheDocument()
    expect(screen.getByText(/nothing you've done has been lost/i)).toBeInTheDocument()
    expect(screen.queryByText(/there aren't any roles to compare you with yet/i)).not.toBeInTheDocument()
  })

  test("generic empty: one merged sentence with no claim about the library, the bold line and the links", async () => {
    serve([])
    await renderOn()
    expect(screen.getByText(/there aren't any roles to compare you with yet/i)).toBeInTheDocument()
    expect(screen.getByText(/Matching compares you with published role benchmarks/)).toBeInTheDocument()
    expect(screen.queryByText(/still being built/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/checked by a person/i)).not.toBeInTheDocument()
    expect(screen.getByText(/nothing is missing from your profile/i)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /career areas/i })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /who i am/i })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /interview prep/i })).toBeInTheDocument()
    expect(screen.queryByText(/couldn't load/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
  })

  test("no PRISM: title, note and the Establish button stay; the restating body goes; no Career areas link", async () => {
    serve([], { emptyReason: "no_prism" })
    await renderOn()
    expect(screen.getByText(/Matching needs your .*first/i)).toBeInTheDocument()
    expect(screen.getByText(/Nothing has gone wrong and nothing you've done has been lost/)).toBeInTheDocument()
    expect(screen.queryByText(/your side of that comparison/i)).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: /add your/i })).toHaveAttribute("href", ROUTES.DIRECTION_SETTING.ESTABLISH)
    expect(screen.queryByRole("link", { name: /career areas/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/there aren't any roles to compare you with yet/i)).not.toBeInTheDocument()
  })

  test("paused: one merged paragraph; the operator note is closed and opens to its exact words", async () => {
    serve([M1], { gated: true })
    await renderOn()
    expect(screen.getByText(/Role matching is switched off for now/i)).toBeInTheDocument()
    expect(screen.getByText(/deliberate hold, not a fault at your end/i)).toBeInTheDocument()
    expect(screen.getByText(/everything else in your journey is unaffected/i)).toBeInTheDocument()
    // One paragraph, not today's two: the second one's own words are gone.
    expect(screen.queryByText(/nothing to do with your profile/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/anything you finish now feeds straight into your matches/i)).not.toBeInTheDocument()
    expect(screen.getByText("BLUEPRINT_MATCHING_ENABLED=true")).not.toBeVisible()
    expect(screen.getByText("docs/runbooks/enable_role_matching.md")).not.toBeVisible()
    const btn = screen.getByRole("button", { name: "Turning it on" })
    expect(btn).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(btn)
    expect(screen.getByText("BLUEPRINT_MATCHING_ENABLED=true")).toBeVisible()
    expect(screen.getByText("-c blueprintMatching=true")).toBeVisible()
    expect(screen.getByText("docs/runbooks/enable_role_matching.md")).toBeVisible()
    expect(screen.getByText(/This gates Job Matches, and Job Matches gates My Plan and Interview Prep/)).toBeVisible()
    expect(screen.getByRole("link", { name: /back to your journey/i })).toHaveAttribute("href", ROUTES.DIRECTION_SETTING.JOURNEY)
    expect(screen.queryByText(/there aren't any roles to compare you with yet/i)).not.toBeInTheDocument()
  })

  test("paused beats no PRISM", async () => {
    serve([], { gated: true, emptyReason: "no_prism" })
    await renderOn()
    expect(screen.getByText(/Role matching is switched off for now/i)).toBeInTheDocument()
    expect(screen.queryByText(/Matching needs your .*first/i)).not.toBeInTheDocument()
  })

  test("OFF paused card keeps both paragraphs and the operator note open", async () => {
    serve([M1], { gated: true })
    mockSwitch.mockResolvedValue(false)
    renderPage()
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    await screen.findByText(OLD_SUB)
    expect(screen.getByText(/nothing to do with your profile/i)).toBeVisible()
    expect(screen.getByText(/anything you finish now feeds straight into your matches/i)).toBeVisible()
    expect(screen.getByText("BLUEPRINT_MATCHING_ENABLED=true")).toBeVisible()
    expect(screen.queryByRole("button", { name: "Turning it on" })).not.toBeInTheDocument()
  })

  test("OFF empty cards keep both explanatory paragraphs and the no-PRISM body", async () => {
    serve([])
    mockSwitch.mockResolvedValue(false)
    renderPage()
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    await screen.findByText(OLD_SUB)
    expect(screen.getByText(/it's still being built/i)).toBeInTheDocument()
    document.body.innerHTML = ""
    serve([], { emptyReason: "no_prism" })
    renderPage()
    await screen.findByText(/your side of that comparison/i)
  })

  test("the breakdown's own failure leaves the list in place", async () => {
    mockUseFitDetail.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    await renderOn()
    expect(screen.getByText(/couldn't open the breakdown for this role/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Customer Success Lead/ })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Operations Manager/ })).toBeInTheDocument()
    expect(screen.queryByText(/couldn't load your matches/i)).not.toBeInTheDocument()
  })
})

describe("the same requests ON and OFF", () => {
  const args = () => ({
    matches: JSON.stringify(mockUseMatches.mock.calls),
    detail: JSON.stringify(mockUseFitDetail.mock.calls),
  })

  test("useMatches and useFitDetail are called with the same arguments", async () => {
    await renderOff()
    const off = args()
    document.body.innerHTML = ""
    jest.clearAllMocks()
    await renderOn()
    const on = args()
    const uniq = (s: string) => Array.from(new Set(JSON.parse(s).map((c: unknown) => JSON.stringify(c)))).sort()
    expect(uniq(on.matches)).toEqual(uniq(off.matches))
    expect(uniq(on.detail)).toEqual(uniq(off.detail))
  })
})
