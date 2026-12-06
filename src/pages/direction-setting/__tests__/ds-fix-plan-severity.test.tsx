/**
 * @jest-environment jsdom
 *
 * DS-FIX (Plan) — every severity the backend emits has a label.
 *
 * agent-engine's plan builder emits `critical | moderate | minor`
 * (direction_setting/plan.py SEVERITIES). The page mapped only `critical` and
 * `coaching`, so a `moderate` step rendered the raw word "moderate". Pinned on
 * both layouts (the switch ON and OFF render the step row separately).
 */
import { render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import type { PlanItem, PlanResultPayload } from "@/types/direction-setting"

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

const item = (itemId: string, title: string, severity: string, rank: number) =>
  ({
    itemId,
    gapId: `g-${itemId}`,
    competency: title,
    title,
    provider: null,
    source: "behavioral",
    costable: false,
    severity,
    rank,
    origin: "fit-engine",
    goalId: null,
    category: "behavior",
    currentScore: 40,
    targetScore: 70,
    magnitude: 30,
    direction: "below",
    format: "reading",
    effort: { hours: null, horizon: "monthly", known: false, basis: "unknown", statement: "Not known." },
    why: `Why ${title}.`,
    status: "not_started",
    phrasing: "derived",
  }) as unknown as PlanItem

const SEQUENCE = [
  item("a", "Step moderate", "moderate", 1),
  item("b", "Step minor", "minor", 2),
  item("c", "Step coaching", "coaching", 3),
  item("d", "Step critical", "critical", 4),
]

const plan = {
  targetRole: { title: "Synthetic Role", blueprintId: null },
  targetRolePending: false,
  gapsPending: false,
  sequence: SEQUENCE,
  counts: { total: 4, behavioural: 4, skill: 0, critical: 1, coaching: 1 },
  effort: { statedHours: null, itemsWithStatedEffort: 0, itemsWithUnknownEffort: 4, complete: false, statement: "None stated." },
  cost: {
    knownTotal: null,
    currency: "USD",
    costableItems: 0,
    itemsWithKnownCost: 0,
    itemsWithUnknownCost: 0,
    itemsNotCostable: 4,
    complete: true,
    statement: "Nothing to buy.",
  },
  advisories: { overdone: [] },
  refusals: [],
  learningFormat: "reading",
  dominantQuadrant: "analytical",
  sequenceBasis: "Critical first.",
  note: "Deterministic.",
} as unknown as PlanResultPayload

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

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const Wrap = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
  return render(<PlanPage />, { wrapper: Wrap })
}

const row = (title: string) => screen.getByText(title).closest("li") as HTMLElement

beforeEach(() => {
  jest.clearAllMocks()
  mockUsePlan.mockReturnValue(jobState({ phase: "ready", result: plan }))
  mockUseRoi.mockReturnValue(jobState())
})

describe.each([
  ["OFF", false],
  ["ON", true],
])("severity labels, compact layout %s", (_name, on) => {
  test("moderate reads 'Steady build', minor 'Light touch', coaching and critical as before; no raw word", async () => {
    mockSwitch.mockResolvedValue(on)
    renderPage()
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    await screen.findByText("Step moderate")
    expect(row("Step moderate")).toHaveTextContent("Steady build")
    expect(row("Step minor")).toHaveTextContent("Light touch")
    expect(row("Step coaching")).toHaveTextContent("Steady build")
    expect(row("Step critical")).toHaveTextContent(/moves your fit most/i)
    expect(screen.queryByText(/^moderate$/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^minor$/)).not.toBeInTheDocument()
  })
})
