/**
 * DS-2.salary — "What does that pay?", compacted behind the `goals_compact_layout` switch.
 *
 * Pinned here, each one mutation-tested:
 *  - the gate, over the REAL switch hook with a mocked service;
 *  - the point-estimate guard: a range is only ever drawn with its three bounds and its
 *    source and date, and the fold never shows a bare number;
 *  - nothing is hidden by the fold: the closed button says how many occupations there
 *    are and how many have wage data, and opened it is today's rows;
 *  - absence stays spoken (an area with no range keeps its gap in the open, never $0);
 *  - the stage-4 writer is called with stage "4" and the same value ON and OFF.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"

const mockNavigate = jest.fn()
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }))

const mockSwitch = jest.fn()
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}))

const mockRecord = jest.fn()
jest.mock("@/hooks/direction-setting/useJourney", () => ({
  useRecordStageComplete: (stage: string, produced: boolean) => mockRecord(stage, produced),
}))

jest.mock("@/services/direction-setting/market.service", () => ({
  getMarketSalaries: jest.fn(),
}))

import SalaryPage from "../SalaryPage"
import { getMarketSalaries } from "@/services/direction-setting/market.service"
import { ROUTES } from "@/constants/routes"
import type { MarketArea, MarketSalaries } from "@/types/direction-setting"

const mockGet = getMarketSalaries as jest.MockedFunction<typeof getMarketSalaries>
const ok = <T,>(data: T) => ({ status: true, data })

const SRC = "Curated static reference table (in-repo)"
const PROJ = "Curated static reference projections"

const AREA_PRICED: MarketArea = {
  family: "Analysis & Research",
  affinity: 78,
  pivotDifficulty: "moderate",
  range: { low: 52000, median: 83000, high: 121000, source: SRC, asOf: "2024-05" },
  occupations: [
    {
      code: "15-1252",
      title: "Software Developer",
      source: SRC,
      asOf: "2024-05",
      salary: { low: 74000, median: 132000, high: 208000, source: SRC, asOf: "2024-05" },
      outlook: { growthPct: 17.9, horizonYears: 10, source: PROJ, asOf: "2023-2033" },
    },
    {
      code: "43-3031",
      title: "Bookkeeping & Accounting Clerk",
      source: SRC,
      asOf: "2024-05",
      salary: { low: 36000, median: 47000, high: 65000, source: SRC, asOf: "2024-05" },
      outlook: { growthPct: -5, horizonYears: 10, source: PROJ, asOf: "2023-2033" },
    },
  ],
  note: null,
}

const AREA_UNPRICED: MarketArea = {
  family: "Creative & Design",
  affinity: 41,
  pivotDifficulty: "high",
  range: null,
  occupations: [
    { code: "27-1024", title: "Graphic Designer", source: SRC, asOf: "2024-05", salary: null, outlook: null },
  ],
  note: "No wage data on file for this career area yet.",
}

const AREA_NO_OCCUPATIONS: MarketArea = {
  family: "People & Care",
  affinity: 30,
  pivotDifficulty: "low",
  range: { low: 30000, median: 40000, high: 50000, source: SRC, asOf: "2024-05" },
  occupations: [],
  note: null,
}

const salaries = (over: Partial<MarketSalaries> = {}): MarketSalaries => ({
  areas: [AREA_PRICED],
  ranked: true,
  provider: "static-reference",
  asOf: "2024-05",
  note: "Wage figures are reference ranges, not offers.",
  ...over,
})

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const Wrap = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return render(<SalaryPage />, { wrapper: Wrap })
}

const OLD_CARD = "How we'll show it"
const OLD_SUB = /Step 4 of the journey/i
const NEW_SUB = "Reference pay ranges for your career areas, with source and date."
const SHARED_SENTENCE = /Some occupations fit more than one career area/i
const OLD_GAP = /a made-up one is worse than an empty space/i
const NEW_GAP = "A gap in our data, not a statement about pay."

async function settled(on: boolean) {
  if (on) await screen.findByTestId("salary-compact")
  else {
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    await screen.findByRole("heading", { level: 2, name: /career area/i })
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockSwitch.mockResolvedValue(false)
  mockGet.mockResolvedValue(ok(salaries()) as never)
})

describe("the gate", () => {
  it("OFF renders today's page: the card, the long sub, the occupation list open", async () => {
    renderPage()
    await settled(false)
    expect(screen.getByText(OLD_CARD)).toBeInTheDocument()
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument()
    expect(screen.getByText("Software Developer")).toBeVisible()
    expect(screen.queryByTestId("salary-compact")).toBeNull()
    expect(screen.queryByText(NEW_SUB)).toBeNull()
  })

  it("a 404 from an engine without the route reads as OFF", async () => {
    mockSwitch.mockRejectedValue({ isAxiosError: true, response: { status: 404 } })
    renderPage()
    await settled(false)
    expect(screen.getByText(OLD_CARD)).toBeInTheDocument()
    expect(screen.queryByTestId("salary-compact")).toBeNull()
  })

  it("while the switch is loading the page is today's page", async () => {
    mockSwitch.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(await screen.findByText(OLD_CARD)).toBeInTheDocument()
    expect(screen.queryByTestId("salary-compact")).toBeNull()
  })

  it("ON renders the compact page: one-line sub, no 'How we'll show it' card", async () => {
    mockSwitch.mockResolvedValue(true)
    renderPage()
    await settled(true)
    await screen.findByRole("heading", { level: 2, name: "Your career areas" })
    expect(screen.getByText(NEW_SUB)).toBeInTheDocument()
    expect(screen.queryByText(OLD_CARD)).toBeNull()
    expect(screen.queryByText(OLD_SUB)).toBeNull()
    expect(screen.getByRole("heading", { level: 1, name: "What does that pay?" })).toBeInTheDocument()
  })
})

describe("compact keeps the point-estimate guard", () => {
  beforeEach(() => mockSwitch.mockResolvedValue(true))

  it("each area range keeps three bounds, the labels, the source and the date, in the open", async () => {
    renderPage()
    await settled(true)
    await screen.findByRole("heading", { level: 2, name: "Your career areas" })
    const area = screen.getByRole("region", { name: "Analysis & Research" })
    for (const v of ["$52,000", "$83,000", "$121,000"]) expect(within(area).getByText(v)).toBeVisible()
    for (const l of ["Lower end", "Midpoint", "Upper end"]) expect(within(area).getByText(l)).toBeVisible()
    // the area's own source line is the one outside the (closed) occupation list
    const sources = within(area).getAllByText(/Source: Curated static reference table .* as of May 2024/)
    expect(sources.filter((el) => el.checkVisibility?.() ?? true).length).toBeGreaterThanOrEqual(1)
    expect(sources.some((el) => !el.closest("ul"))).toBe(true)
  })

  it("the closed disclosure shows no number from the occupations", async () => {
    renderPage()
    await settled(true)
    const btn = await screen.findByRole("button", { name: /Occupations in this area/ })
    expect(btn.textContent).not.toMatch(/\$/)
    expect(screen.getByText("Software Developer")).not.toBeVisible()
    const figures = screen.queryAllByText(/\$132,000/)
    expect(figures.length).toBeGreaterThan(0)
    for (const el of figures) expect(el).not.toBeVisible()
  })

  it("a range with a blank source prints no number, in the compact body too", async () => {
    mockGet.mockResolvedValue(
      ok(salaries({ areas: [{ ...AREA_PRICED, range: { ...AREA_PRICED.range!, source: "" } }] })) as never,
    )
    renderPage()
    await settled(true)
    await screen.findByRole("heading", { level: 2, name: "Your career areas" })
    const area = screen.getByRole("region", { name: "Analysis & Research" })
    expect(within(area).queryByText("$83,000")).toBeNull()
  })
})

describe("nothing is hidden by the fold", () => {
  beforeEach(() => mockSwitch.mockResolvedValue(true))

  it("closed by default; the button states the total and the wage-data count; opens to today's rows", async () => {
    mockGet.mockResolvedValue(ok(salaries({ areas: [AREA_PRICED, AREA_UNPRICED] })) as never)
    renderPage()
    await settled(true)
    const btns = await screen.findAllByRole("button", { name: /Occupations in this area/ })
    expect(btns[0]).toHaveTextContent("Occupations in this area (2) · 2 with wage data")
    expect(btns[1]).toHaveTextContent("Occupations in this area (1) · 0 with wage data")
    expect(btns[0]).toHaveAttribute("aria-expanded", "false")
    const panel = document.getElementById(btns[0].getAttribute("aria-controls") as string) as HTMLElement
    expect(panel).not.toBeVisible()
    fireEvent.click(btns[0])
    expect(btns[0]).toHaveAttribute("aria-expanded", "true")
    expect(panel).toBeVisible()
    expect(within(panel).getByText("Software Developer")).toBeVisible()
    expect(within(panel).getByText("$74,000 – $208,000")).toBeVisible()
    expect(within(panel).getByText(/projected to grow/)).toBeVisible()
    expect(within(panel).getByText("-5%")).toBeInTheDocument() // the minus survives
    expect(within(panel).getAllByText(/Source: /).length).toBeGreaterThanOrEqual(2)
  })

  it("an area with no range keeps its gap in the open, short, and never prints $0", async () => {
    mockGet.mockResolvedValue(ok(salaries({ areas: [AREA_UNPRICED] })) as never)
    renderPage()
    await settled(true)
    await screen.findByRole("heading", { level: 2, name: "Your career areas" })
    const area = screen.getByRole("region", { name: "Creative & Design" })
    expect(within(area).getByText(/No wage data on file for this career area yet\./)).toBeVisible()
    expect(within(area).getByText(new RegExp(NEW_GAP))).toBeVisible()
    expect(within(area).queryByText(OLD_GAP)).toBeNull()
    expect(document.body.textContent).not.toContain("$0")
    // and the gaps inside the occupation are spoken once opened
    fireEvent.click(within(area).getByRole("button", { name: /Occupations in this area/ }))
    expect(within(area).getByText(/No wage data on file for this occupation/)).toBeVisible()
    expect(within(area).getByText(/No employment projection on file/)).toBeVisible()
  })

  it("an area with no occupations has no disclosure button", async () => {
    mockGet.mockResolvedValue(ok(salaries({ areas: [AREA_NO_OCCUPATIONS] })) as never)
    renderPage()
    await settled(true)
    await screen.findByRole("heading", { level: 2, name: "Your career areas" })
    expect(screen.queryByRole("button", { name: /Occupations in this area/ })).toBeNull()
  })
})

describe("ranked and unranked, empty and failure", () => {
  it("OFF keeps the shared-occupations sentence; ON drops it but keeps the provenance counts and the marker", async () => {
    const dup: MarketArea = { ...AREA_UNPRICED, family: "Other area", occupations: [AREA_PRICED.occupations[0]], range: null }
    mockGet.mockResolvedValue(ok(salaries({ areas: [AREA_PRICED, dup] })) as never)
    mockSwitch.mockResolvedValue(false)
    const off = renderPage()
    await settled(false)
    expect(screen.getByText(SHARED_SENTENCE)).toBeInTheDocument()
    off.unmount()

    mockSwitch.mockResolvedValue(true)
    renderPage()
    await settled(true)
    await screen.findByRole("heading", { level: 2, name: "Your career areas" })
    expect(screen.queryByText(SHARED_SENTENCE)).toBeNull()
    expect(screen.getByText(/1 of 2 career areas have wage data on file\. Occupations listed: 2\./)).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole("button", { name: /Occupations in this area/ })[0])
    expect(screen.getAllByText(/Also listed under Other area/).length).toBeGreaterThan(0)
  })

  it("unranked keeps the standing caveat and the card whose button goes to Establish", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(
      ok(salaries({ ranked: false, areas: [{ ...AREA_PRICED, affinity: null, pivotDifficulty: null }] })) as never,
    )
    renderPage()
    await settled(true)
    expect(await screen.findByRole("heading", { level: 2, name: "Every career area" })).toBeInTheDocument()
    expect(screen.getByText(/not offers, and not a prediction/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /Start with who I am/ }))
    expect(mockNavigate).toHaveBeenCalledWith(ROUTES.DIRECTION_SETTING.ESTABLISH)
  })

  it("empty: OFF keeps paragraph 2, ON drops it; title, note and the button stay", async () => {
    mockGet.mockResolvedValue(ok(salaries({ areas: [], note: "Nothing to price right now." })) as never)
    mockSwitch.mockResolvedValue(false)
    const off = renderPage()
    await settled(false).catch(() => undefined)
    expect(await screen.findByText(/Picking your career areas is the step this one reads from/)).toBeInTheDocument()
    off.unmount()

    mockSwitch.mockResolvedValue(true)
    renderPage()
    await settled(true)
    expect(await screen.findByText("There's nothing to price yet")).toBeInTheDocument()
    expect(screen.getByText("Nothing to price right now.")).toBeInTheDocument()
    expect(screen.queryByText(/Picking your career areas is the step this one reads from/)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /Look at career areas/ }))
    expect(mockNavigate).toHaveBeenCalledWith(ROUTES.DIRECTION_SETTING.CAREERS)
  })

  for (const on of [false, true]) {
    it(`a failed read says so, with Try again, and never the empty text (switch ${on ? "ON" : "OFF"})`, async () => {
      mockSwitch.mockResolvedValue(on)
      mockGet.mockRejectedValue(new Error("boom"))
      renderPage()
      expect(await screen.findByText("We couldn't load the pay data")).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /Try again/ })).toBeInTheDocument()
      expect(screen.queryByText("There's nothing to price yet")).toBeNull()
    })
  }
})

describe("the stage-4 writer is untouched", () => {
  const STATES: { name: string; setup: () => void; produced: boolean }[] = [
    { name: "ranked and priced", setup: () => mockGet.mockResolvedValue(ok(salaries()) as never), produced: true },
    {
      name: "unranked but priced (today's behaviour, pinned)",
      setup: () =>
        mockGet.mockResolvedValue(
          ok(salaries({ ranked: false, areas: [{ ...AREA_PRICED, affinity: null, pivotDifficulty: null }] })) as never,
        ),
      produced: true,
    },
    { name: "nothing priced", setup: () => mockGet.mockResolvedValue(ok(salaries({ areas: [AREA_UNPRICED] })) as never), produced: false },
    { name: "empty areas", setup: () => mockGet.mockResolvedValue(ok(salaries({ areas: [] })) as never), produced: false },
    { name: "error", setup: () => mockGet.mockRejectedValue(new Error("boom")), produced: false },
  ]

  async function finalCall(on: boolean, setup: () => void, produced: boolean) {
    mockRecord.mockClear()
    mockSwitch.mockResolvedValue(on)
    setup()
    const view = renderPage()
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    // the data settles after the switch; wait for the writer's last value to be the settled one
    await waitFor(() => {
      const last = mockRecord.mock.calls[mockRecord.mock.calls.length - 1]
      expect(last).toEqual(["4", produced])
    })
    await new Promise((r) => setTimeout(r, 0))
    const calls = mockRecord.mock.calls.map((c) => [...c])
    view.unmount()
    return calls
  }

  for (const s of STATES) {
    it(`${s.name}: stage "4", produced=${s.produced}, settles to the same value ON and OFF`, async () => {
      const off = await finalCall(false, s.setup, s.produced)
      const on = await finalCall(true, s.setup, s.produced)
      for (const c of [...off, ...on]) expect(c[0]).toBe("4")
      expect(on[on.length - 1]).toEqual(off[off.length - 1])
    })
  }

  it("the compact page itself still calls the writer", async () => {
    mockSwitch.mockResolvedValue(true)
    renderPage()
    await screen.findByTestId("salary-compact")
    await waitFor(() => expect(mockRecord).toHaveBeenCalledWith("4", true))
  })
})
