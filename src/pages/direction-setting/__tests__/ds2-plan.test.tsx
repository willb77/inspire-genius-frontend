/**
 * @jest-environment jsdom
 *
 * DS-2.plan — "My plan", compacted behind the `goals_compact_layout` switch.
 *
 * Pinned here, each one mutation-tested:
 *  - the gate, over the REAL switch hook with a mocked service;
 *  - the starters (this page has no client stage writer; the server job completes
 *    stages 9 and 10): auto-start once, never from failed, "Rebuild", and the ROI
 *    start's income argument (blank = undefined, typed = number, "not earning" = 0),
 *    the same ON and OFF;
 *  - the honesty states survive the fold: unknown effort says so with the row closed,
 *    a behavioural step still says it isn't bought, cost opens, totals stay;
 *  - empty is not failure and failure is not empty; the ROI still refuses.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import type { PlanItem, PlanResultPayload, RoiResultPayload } from "@/types/direction-setting"

const mockSwitch = jest.fn()
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}))

const mockUsePlan = jest.fn()
const mockUseRoi = jest.fn()
jest.mock("@/hooks/direction-setting/usePlan", () => ({
  usePlan: () => mockUsePlan(),
  useRoi: () => mockUseRoi(),
}))

import PlanPage from "../PlanPage"

const BEHAVIOURAL = {
  itemId: "i1",
  gapId: "g1",
  competency: "Investigative & Analytical",
  title: "Practise structured analysis",
  provider: null,
  source: "behavioral",
  costable: false,
  severity: "critical",
  rank: 1,
  origin: "fit-engine",
  goalId: null,
  category: "aptitude",
  currentScore: 34,
  targetScore: 90,
  magnitude: 56,
  direction: "below",
  format: "reading",
  effort: {
    hours: null,
    horizon: "every fortnight",
    known: false,
    basis: "unknown",
    statement: "We do not know how long this takes. Nothing on file estimates it.",
  },
  why: "The biggest single distance between you and this role.",
  status: "not_started",
  phrasing: "derived",
} as unknown as PlanItem

const SKILL = {
  ...BEHAVIOURAL,
  itemId: "i2",
  gapId: "g2",
  competency: "Data Analysis Certificate",
  title: "Data Analysis Certificate",
  provider: "A named provider",
  source: "skill",
  costable: true,
  severity: "coaching",
  rank: 2,
  effort: { hours: 40, horizon: "monthly", known: true, basis: "stated", statement: "40 hours, as stated." },
  why: "A credential the role's postings ask for by name.",
  cost: { amount: 1200, currency: "USD", known: true, basis: "stated", statement: "Priced at 1200 USD." },
} as unknown as PlanItem

const BASIS = "Critical gaps first, then coaching gaps; within a tier, the largest miss first."
const TIME_STATEMENT = "1 of 2 items state a duration; 1 does not and is not guessed at."
const MONEY_STATEMENT = "1 of 1 purchasable item(s) are priced."

const plan = (over: Partial<PlanResultPayload> = {}): PlanResultPayload =>
  ({
    targetRole: { title: "Operations Analyst", blueprintId: null },
    targetRolePending: false,
    gapsPending: false,
    sequence: [BEHAVIOURAL, SKILL],
    counts: { total: 2, behavioural: 1, skill: 1, critical: 1, coaching: 1 },
    effort: {
      statedHours: 40,
      itemsWithStatedEffort: 1,
      itemsWithUnknownEffort: 1,
      complete: false,
      statement: TIME_STATEMENT,
    },
    cost: {
      knownTotal: 1200,
      currency: "USD",
      costableItems: 1,
      itemsWithKnownCost: 1,
      itemsWithUnknownCost: 0,
      itemsNotCostable: 1,
      complete: true,
      statement: MONEY_STATEMENT,
    },
    advisories: { overdone: [{ dimension: "Innovating" }] },
    refusals: ["A behavioural gap arrived carrying a price; it was dropped."],
    learningFormat: "reading",
    dominantQuadrant: "analytical",
    sequenceBasis: BASIS,
    note: "Deterministic: sequenced from the fit engine's own gap tiers.",
    ...over,
  }) as unknown as PlanResultPayload

const REFUSAL = "Every gap on your plan is behavioural — this is not a purchasable transition."
const refusingRoi = () =>
  ({
    targetRole: { title: "Operations Analyst", blueprintId: null },
    targetRolePending: false,
    occupation: null,
    salary: null,
    outlook: null,
    currentIncome: null,
    cost: {
      total: null,
      currency: "USD",
      costableItems: 0,
      itemsWithKnownCost: 0,
      itemsWithUnknownCost: 0,
      complete: false,
      basis: "unknown",
      statement: "No purchasable items.",
    },
    effort: {
      statedHours: null,
      itemsWithStatedEffort: 0,
      itemsWithUnknownEffort: 2,
      complete: false,
      convertedToMoney: false,
      statement: "No durations stated.",
    },
    roi: null,
    missing: ["purchasable-path"],
    missingStatements: [REFUSAL],
    computable: false,
    confidence: {
      score: 0.3,
      band: "low",
      inputs: [],
      degradedBy: [],
      ceiling: "No ROI from the curated static wage table can reach the 'high' band.",
      statement: "Confidence: low.",
    },
    recommendation: {
      recommendDifferentTarget: false,
      tier: "strong",
      criticalGaps: 0,
      grounds: [],
      decisiveGrounds: [],
      cautions: [],
      alternatives: [],
      statement: "Nothing here argues against Operations Analyst.",
    },
    narration: null,
    refusals: [],
    note: "Deterministic.",
  }) as unknown as RoiResultPayload

const jobState = (over: Record<string, unknown> = {}) => ({
  phase: "idle",
  result: null,
  jobStatus: null,
  jobError: null,
  isStarting: false,
  start: jest.fn(),
  storedFailed: false,
  ...over,
})

const OLD_SUB = /in the order that actually moves it/i
const NEW_SUB = "Close the distance to a role you want, in the order that moves it — and see whether the move pays off."
const MILESTONE_TITLE = "How you'll know it's working"
const MILESTONE_OLD = /We don't set you dated checkpoints/
const NO_CHECKPOINTS = "No dated checkpoints; each step carries a review horizon instead."
const INCOME_OLD = /needs the side of the sum only you know/
const INCOME_NEW = "Used for this calculation and nothing else."
const WHY_B = "The biggest single distance between you and this role."
const WHY_S = "A credential the role's postings ask for by name."
const NOT_BOUGHT = "Not something you buy — this one is coached, practised and reviewed."

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const Wrap = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return render(<PlanPage />, { wrapper: Wrap })
}

async function renderOn() {
  mockSwitch.mockResolvedValue(true)
  const r = renderPage()
  await screen.findByText(NEW_SUB)
  return r
}

async function renderOff() {
  mockSwitch.mockResolvedValue(false)
  const r = renderPage()
  await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
  await screen.findByText(OLD_SUB)
  return r
}

const ready = (over: Record<string, unknown> = {}) =>
  mockUsePlan.mockReturnValue(jobState({ phase: "ready", result: plan(), ...over }))

const stepRow = (title: string) => screen.getByText(title).closest("li") as HTMLElement
const openIn = (el: HTMLElement) => fireEvent.click(within(el).getByRole("button", { name: /why, effort and cost/i }))

beforeEach(() => {
  jest.clearAllMocks()
  mockUsePlan.mockReturnValue(jobState())
  mockUseRoi.mockReturnValue(jobState())
})

describe("the gate (real switch hook, mocked service)", () => {
  test("OFF renders today's page: long sub, milestone card, open basis, open why, full income paragraph", async () => {
    ready()
    await renderOff()
    expect(screen.queryByText(NEW_SUB)).not.toBeInTheDocument()
    expect(screen.getByText(MILESTONE_TITLE)).toBeVisible()
    expect(screen.getByText(MILESTONE_OLD)).toBeVisible()
    expect(screen.getByText(BASIS)).toBeVisible()
    expect(screen.getByText(WHY_B)).toBeVisible()
    expect(screen.getByText(INCOME_OLD)).toBeVisible()
    expect(screen.queryByRole("button", { name: /why this order/i })).not.toBeInTheDocument()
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

  test("ON: one-line sub, milestone card gone and replaced by one line, one-line income note", async () => {
    ready()
    await renderOn()
    expect(screen.queryByText(OLD_SUB)).not.toBeInTheDocument()
    expect(screen.queryByText(MILESTONE_TITLE)).not.toBeInTheDocument()
    expect(screen.queryByText(MILESTONE_OLD)).not.toBeInTheDocument()
    expect(screen.getByText(NO_CHECKPOINTS)).toBeVisible()
    expect(screen.getByText(INCOME_NEW)).toBeVisible()
    expect(screen.queryByText(INCOME_OLD)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/current annual income/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/not earning anything/i)).toBeInTheDocument()
  })
})

describe("the starters (the same calls ON and OFF)", () => {
  test("an idle plan auto-starts exactly once, even when the phase flickers", async () => {
    const start = jest.fn()
    mockUsePlan.mockReturnValue(jobState({ start }))
    const { rerender } = await renderOn()
    expect(start).toHaveBeenCalledTimes(1)
    mockUsePlan.mockReturnValue(jobState({ phase: "waiting", start }))
    rerender(<PlanPage />)
    mockUsePlan.mockReturnValue(jobState({ start }))
    rerender(<PlanPage />)
    expect(start).toHaveBeenCalledTimes(1)
  })

  test("OFF auto-starts once too", async () => {
    const start = jest.fn()
    mockUsePlan.mockReturnValue(jobState({ start }))
    await renderOff()
    expect(start).toHaveBeenCalledTimes(1)
  })

  test("a failed plan is never auto-restarted, and its retry works, ON", async () => {
    const start = jest.fn()
    mockUsePlan.mockReturnValue(jobState({ phase: "failed", jobError: "worker died", start }))
    await renderOn()
    expect(start).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: /try again/i }))
    expect(start).toHaveBeenCalledTimes(1)
  })

  test("Rebuild the plan calls plan.start(), ON", async () => {
    const start = jest.fn()
    ready({ start })
    await renderOn()
    fireEvent.click(screen.getByRole("button", { name: /rebuild the plan/i }))
    expect(start).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/worth doing after you change your target role/i)).toBeVisible()
  })

  const roiStart = async (on: boolean, act: () => void) => {
    const start = jest.fn()
    mockUseRoi.mockReturnValue(jobState({ start }))
    if (on) await renderOn()
    else await renderOff()
    act()
    fireEvent.click(screen.getByRole("button", { name: /work out whether it pays off/i }))
    return start
  }

  test.each([true, false])("blank income sends undefined, never 0 (on=%s)", async (on) => {
    const start = await roiStart(on, () => undefined)
    expect(start).toHaveBeenCalledWith({ currentIncome: undefined })
  })

  test.each([true, false])("a typed income is passed through (on=%s)", async (on) => {
    const start = await roiStart(on, () =>
      fireEvent.change(screen.getByLabelText(/current annual income/i), { target: { value: "42000" } })
    )
    expect(start).toHaveBeenCalledWith({ currentIncome: 42000 })
  })

  test.each([true, false])("'not earning' states a zero (on=%s)", async (on) => {
    const start = await roiStart(on, () => fireEvent.click(screen.getByLabelText(/not earning anything/i)))
    expect(start).toHaveBeenCalledWith({ currentIncome: 0 })
  })
})

describe("the honesty states survive the fold", () => {
  test("a step row shows rank, title, severity and an effort headline with the detail closed", async () => {
    ready()
    await renderOn()
    const b = stepRow("Practise structured analysis")
    expect(within(b).getByText(/moves your fit most/i)).toBeVisible()
    expect(within(b).getByText("1")).toBeVisible()
    const s = stepRow("Data Analysis Certificate")
    expect(within(s).getByText("Effort: 40 hours")).toBeVisible()
    expect(screen.getByText(WHY_B)).not.toBeVisible()
    expect(screen.getByText(WHY_S)).not.toBeVisible()
  })

  test("unknown effort says so with the row closed, never blank or 0 hours; the statement opens", async () => {
    ready()
    await renderOn()
    const b = stepRow("Practise structured analysis")
    expect(within(b).getByText("We don't know how long this takes.")).toBeVisible()
    expect(within(b).queryByText(/0 hours?/)).not.toBeInTheDocument()
    expect(within(b).getByText(/Nothing on file estimates it/)).not.toBeVisible()
    openIn(b)
    expect(within(b).getByText(/Nothing on file estimates it/)).toBeVisible()
    expect(within(b).getByText(/We'd look at it again every fortnight/)).toBeVisible()
    expect(within(b).getByText(WHY_B)).toBeVisible()
  })

  test("a behavioural step has no cost and still says it isn't bought once opened", async () => {
    ready()
    await renderOn()
    const b = stepRow("Practise structured analysis")
    expect(within(b).getByText(NOT_BOUGHT)).not.toBeVisible()
    openIn(b)
    expect(within(b).getByText(NOT_BOUGHT)).toBeVisible()
    expect(within(b).queryByText(/Cost:/)).not.toBeInTheDocument()
  })

  test("a purchasable step's cost and review horizon appear on opening", async () => {
    ready()
    await renderOn()
    const s = stepRow("Data Analysis Certificate")
    expect(within(s).getByText(/Cost: \$1,200/)).not.toBeVisible()
    openIn(s)
    expect(within(s).getByText(/Cost: \$1,200/)).toBeVisible()
    expect(within(s).getByText(/Effort: 40 hours · review monthly/)).toBeVisible()
    expect(within(s).queryByText(NOT_BOUGHT)).not.toBeInTheDocument()
  })

  test("an unpriced purchasable step still says its cost is not known (key presence, not value)", async () => {
    const unpriced = {
      ...SKILL,
      cost: { amount: null, currency: null, known: false, basis: "unknown", statement: "Nothing on file prices this." },
    } as unknown as PlanItem
    mockUsePlan.mockReturnValue(jobState({ phase: "ready", result: plan({ sequence: [unpriced] }) }))
    await renderOn()
    const s = stepRow("Data Analysis Certificate")
    openIn(s)
    expect(within(s).getByText(/Cost: not known\. Nothing on file prices this\./)).toBeVisible()
    expect(within(s).queryByText(NOT_BOUGHT)).not.toBeInTheDocument()
  })

  test("the order rule is closed under 'Why this order' and opens to the server's exact text", async () => {
    ready()
    await renderOn()
    expect(screen.getByText(BASIS)).not.toBeVisible()
    const btn = screen.getByRole("button", { name: /why this order/i })
    expect(btn).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(btn)
    expect(btn).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText(BASIS)).toBeVisible()
  })

  test("Towards, the Time and Money totals, advisories, refusals and the note stay visible", async () => {
    ready()
    await renderOn()
    expect(screen.getByText("Operations Analyst")).toBeVisible()
    expect(screen.getByText(new RegExp(TIME_STATEMENT.replace(/[.;()]/g, "\\$&")))).toBeVisible()
    expect(screen.getByText(new RegExp(MONEY_STATEMENT.replace(/[.;()]/g, "\\$&")))).toBeVisible()
    expect(screen.getByText("Innovating")).toBeVisible()
    expect(screen.getByText(/nothing here needs fixing/i)).toBeVisible()
    expect(screen.getByText(/1 input was refused/i)).toBeVisible()
    expect(screen.getByText(/arrived carrying a price; it was dropped/i)).toBeVisible()
    expect(screen.getByText(/Deterministic: sequenced from the fit engine/)).toBeVisible()
  })

  test("the server's order is kept, never re-sorted, ON", async () => {
    const coachingFirst = { ...SKILL, rank: 1 } as PlanItem
    const criticalSecond = { ...BEHAVIOURAL, rank: 2 } as PlanItem
    mockUsePlan.mockReturnValue(jobState({ phase: "ready", result: plan({ sequence: [coachingFirst, criticalSecond] }) }))
    await renderOn()
    const li = screen.getAllByRole("listitem")
    expect(within(li[0]).getByText("Data Analysis Certificate")).toBeInTheDocument()
    expect(within(li[1]).getByText("Practise structured analysis")).toBeInTheDocument()
  })
})

describe("empty is not failure, failure is not empty", () => {
  test("an empty sequence shows the server note and the way to a role, never a failure", async () => {
    mockUsePlan.mockReturnValue(
      jobState({ phase: "ready", result: plan({ sequence: [], note: "No target role and no gaps on file." }) })
    )
    await renderOn()
    expect(screen.getByText("No target role and no gaps on file.")).toBeVisible()
    expect(screen.getByRole("link", { name: /pick a role to aim at/i })).toBeInTheDocument()
    expect(screen.queryByText(/didn't finish/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/fault on our side/i)).not.toBeInTheDocument()
  })

  test("a failed job says it didn't finish, offers a retry, and is not the empty note", async () => {
    mockUsePlan.mockReturnValue(jobState({ phase: "failed", jobError: "worker died" }))
    await renderOn()
    expect(screen.getByText(/didn't finish/i)).toBeVisible()
    expect(screen.getByText("worker died")).toBeVisible()
    expect(screen.queryByRole("link", { name: /pick a role to aim at/i })).not.toBeInTheDocument()
  })

  test("a mount-read failure says it is our fault, not that there is nothing here (both branches)", async () => {
    mockUsePlan.mockReturnValue(jobState({ storedFailed: true }))
    await renderOn()
    expect(screen.getByText(/that's a fault on our side/i)).toBeVisible()
    document.body.innerHTML = ""
    await renderOff()
    expect(screen.getByText(/that's a fault on our side/i)).toBeVisible()
  })

  test("waiting and lost keep their own words", async () => {
    mockUsePlan.mockReturnValue(jobState({ phase: "waiting" }))
    await renderOn()
    expect(screen.getByText(/working on your plan/i)).toBeVisible()
    document.body.innerHTML = ""
    mockUsePlan.mockReturnValue(jobState({ phase: "lost" }))
    await renderOn()
    expect(screen.getByText(/lost track of that run/i)).toBeVisible()
    expect(screen.queryByText(/didn't finish/i)).not.toBeInTheDocument()
  })

  test("a failed re-run keeps the last good plan on screen", async () => {
    mockUsePlan.mockReturnValue(jobState({ phase: "failed", jobError: "worker died", result: plan() }))
    await renderOn()
    expect(screen.getByText("Practise structured analysis")).toBeInTheDocument()
    expect(screen.getByText(/didn't finish/i)).toBeVisible()
    expect(screen.queryByRole("button", { name: /rebuild the plan/i })).not.toBeInTheDocument()
  })
})

describe("the ROI is not softened", () => {
  test("a refusing ROI shows no figures and lists its reason, the same ON and OFF", async () => {
    ready()
    mockUseRoi.mockReturnValue(jobState({ phase: "ready", result: refusingRoi() }))
    await renderOff()
    const offText = screen.getByRole("region", { name: /is it worth it/i }).textContent
    document.body.innerHTML = ""
    await renderOn()
    const section = screen.getByRole("region", { name: /is it worth it/i })
    expect(screen.getByText(REFUSAL)).toBeVisible()
    expect(section.textContent).not.toMatch(/\d+(\.\d+)? years/)
    // Only the income paragraph differs inside this section.
    expect((section.textContent ?? "").replace(INCOME_NEW, "")).toBe((offText ?? "").replace(/Working out whether a move pays off needs the side of the sum only you know\. It is used for this calculation and nothing else\./, ""))
  })
})
