/**
 * DS-2.careers — Career areas, compacted behind the `goals_compact_layout` switch.
 *
 * Pinned here, each one mutation-tested:
 *  - the gate, over the REAL switch hook with a mocked service: OFF / loading /
 *    404 render today's page, ON renders the compact one;
 *  - nothing is lost: every row keeps its rank, family, pivot band and score, and
 *    the scoring numbers and the ladder are one click away;
 *  - the ladder only ever appears inside the row of a family that was ranked;
 *  - the no-PRISM card keeps the CC-1 note and its way out, and is never the
 *    failure text;
 *  - **the stage-3 writer** is called with stage "3" and the same value ON and
 *    OFF, in every state (populated, empty, error, loading).
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"

const mockSwitch = jest.fn()
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}))

jest.mock("@/hooks/direction-setting/useJourney", () => ({
  useCareerAreas: jest.fn(),
  useRecordStageComplete: jest.fn(),
}))

import CareersPage from "../CareersPage"
import { useCareerAreas, useRecordStageComplete } from "@/hooks/direction-setting/useJourney"
import type { CareerAreas } from "@/types/direction-setting"

const mockCareers = useCareerAreas as jest.MockedFunction<typeof useCareerAreas>
const mockRecord = useRecordStageComplete as jest.MockedFunction<typeof useRecordStageComplete>

const FULL: CareerAreas = {
  families: [
    { family: "Operations", affinity: 82, pivotDifficulty: "low", distance: 0.18, dimensionsConsidered: 8 },
    { family: "Sales", affinity: 61, pivotDifficulty: "moderate", distance: 0.39, dimensionsConsidered: 8 },
  ],
  topFamilies: ["Operations"],
  skillLadders: [{ family: "Operations", steps: ["Coordinator", "Operations lead", "Head of ops"] }],
  dimensionsEvaluated: 8,
}
const EMPTY: CareerAreas = { families: [], note: "Add or complete your PRISM assessment to see ranked career areas." }

function setCareers(data: CareerAreas | undefined, extra: Record<string, unknown> = {}) {
  mockCareers.mockReturnValue({ data, isLoading: false, isError: false, ...extra } as ReturnType<typeof useCareerAreas>)
}

function renderPage(ui: ReactElement = <CareersPage />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

const OLD_SUB = /Families of roles, ordered by how closely each one matches/i
const NEW_SUB = "A shortlist to explore, not a ceiling."
const OLD_FOOTER = /This ranking is deterministic/i
const NEW_FOOTER = "Same profile, same order — no model, no randomness."
const SECOND_PARA = /This stage works by comparing how you prefer to work/i
const DIMS_EVALUATED = /8 dimensions evaluated/i

async function settled(on: boolean) {
  if (on) await screen.findByTestId("careers-compact")
  else {
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockSwitch.mockResolvedValue(false)
  setCareers(FULL)
})

describe("the gate", () => {
  it("OFF renders today's page: long sub, dimension count, separate ladder section, long footer, visible detail", async () => {
    renderPage()
    await settled(false)
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument()
    expect(screen.queryByText(NEW_SUB)).toBeNull()
    expect(screen.getByText(DIMS_EVALUATED)).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 2, name: /how you.d actually get there/i })).toBeInTheDocument()
    expect(screen.getByText(OLD_FOOTER)).toBeInTheDocument()
    expect(screen.getByText(/distance of 0\.18/)).toBeVisible()
    expect(screen.queryByTestId("careers-compact")).toBeNull()
    expect(screen.queryByRole("button", { name: /how this was scored/i })).toBeNull()
  })

  it("a 404 from an engine without the route reads as OFF", async () => {
    mockSwitch.mockRejectedValue({ isAxiosError: true, response: { status: 404 } })
    renderPage()
    await settled(false)
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument()
    expect(screen.queryByTestId("careers-compact")).toBeNull()
  })

  it("while the switch is loading the page is today's page", async () => {
    mockSwitch.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(await screen.findByText(OLD_SUB)).toBeInTheDocument()
    expect(screen.queryByTestId("careers-compact")).toBeNull()
  })

  it("ON renders the compact page: one-line sub and footer, no dimension count, no separate ladder section", async () => {
    mockSwitch.mockResolvedValue(true)
    renderPage()
    await settled(true)
    expect(screen.getByText(NEW_SUB)).toBeInTheDocument()
    expect(screen.getByText(NEW_FOOTER)).toBeInTheDocument()
    expect(screen.queryByText(OLD_SUB)).toBeNull()
    expect(screen.queryByText(OLD_FOOTER)).toBeNull()
    expect(screen.queryByText(DIMS_EVALUATED)).toBeNull()
    expect(screen.queryByRole("heading", { level: 2, name: /how you.d actually get there/i })).toBeNull()
    expect(screen.getByRole("heading", { level: 1, name: "What kind of work suits you" })).toBeInTheDocument()
  })
})

describe("compact rows lose nothing", () => {
  beforeEach(() => mockSwitch.mockResolvedValue(true))

  it("each row keeps its rank, family, pivot band and score; the family name appears once", async () => {
    renderPage()
    await settled(true)
    expect(screen.getAllByText("Operations")).toHaveLength(1) // the ladder is inside the row, not a second card
    expect(screen.getByText("Sales")).toBeInTheDocument()
    expect(screen.getByText("low pivot")).toBeInTheDocument()
    expect(screen.getByText("moderate pivot")).toBeInTheDocument()
    expect(screen.getByText("82 / 100")).toBeInTheDocument()
    expect(screen.getByText("61 / 100")).toBeInTheDocument()
    expect(screen.getByRole("progressbar", { name: /operations affinity/i })).toBeInTheDocument()
  })

  it("the scoring detail is collapsed by default and opens to the same numbers", async () => {
    renderPage()
    await settled(true)
    const sales = screen.getByRole("button", { name: /^how this was scored$/i })
    expect(sales).toHaveAttribute("aria-expanded", "false")
    const panel = document.getElementById(sales.getAttribute("aria-controls") as string) as HTMLElement
    expect(panel).not.toBeVisible()
    fireEvent.click(sales)
    expect(sales).toHaveAttribute("aria-expanded", "true")
    expect(within(panel).getByText(/8 of your behavioural dimensions/)).toBeVisible()
    expect(within(panel).getByText(/distance of 0\.39/)).toBeVisible()
    expect(within(panel).queryByTestId("career-ladder")).toBeNull() // Sales has no ladder
  })

  it("a family with a ladder says so on its button and shows the steps inside its own disclosure", async () => {
    renderPage()
    await settled(true)
    const ops = screen.getByRole("button", { name: /how this was scored, and how you.d get there/i })
    const panel = document.getElementById(ops.getAttribute("aria-controls") as string) as HTMLElement
    expect(within(panel).getByText("Head of ops")).not.toBeVisible()
    fireEvent.click(ops)
    expect(within(panel).getByText("Coordinator")).toBeVisible()
    expect(within(panel).getByText("Head of ops")).toBeVisible()
    expect(within(panel).getByText(/distance of 0\.18/)).toBeVisible()
    expect(screen.getAllByTestId("career-ladder")).toHaveLength(1)
  })

  it("a ladder for a family that was not ranked is never rendered", async () => {
    setCareers({ ...FULL, skillLadders: [...(FULL.skillLadders ?? []), { family: "Ghost family", steps: ["Phantom step"] }] })
    renderPage()
    await settled(true)
    expect(screen.queryByText(/Ghost family/)).toBeNull()
    expect(screen.queryByText(/Phantom step/)).toBeNull()
  })
})

describe("no PRISM on file", () => {
  it("OFF keeps both paragraphs", async () => {
    setCareers(EMPTY)
    renderPage()
    await settled(false)
    expect(screen.getByText("Nothing to rank yet")).toBeInTheDocument()
    expect(screen.getByText(SECOND_PARA)).toBeInTheDocument()
  })

  it("ON keeps the title, the CC-1 note and the way out, and drops the second paragraph", async () => {
    mockSwitch.mockResolvedValue(true)
    setCareers(EMPTY)
    renderPage()
    await settled(true)
    expect(screen.getByText("Nothing to rank yet")).toBeInTheDocument()
    expect(document.body.textContent).toContain("Add or complete your PRISM assessment and your career areas will appear here.")
    expect(screen.queryByText("Add or complete your PRISM assessment to see ranked career areas.")).toBeNull() // the server's English note is not shown
    expect(screen.getByRole("link", { name: /Add your PRISM/ })).toHaveAttribute("href", "/vertical/direction-setting/establish")
    expect(screen.queryByText(SECOND_PARA)).toBeNull()
    expect(screen.queryByText(/couldn't work out your career areas/)).toBeNull() // empty is never the failure text
  })
})

describe("loading and failure", () => {
  for (const on of [false, true]) {
    it(`a real failure is surfaced as a failure (switch ${on ? "ON" : "OFF"})`, async () => {
      mockSwitch.mockResolvedValue(on)
      setCareers(undefined, { isError: true })
      renderPage()
      expect(await screen.findByText(/couldn't work out your career areas/)).toBeInTheDocument()
    })

    it(`shows it is working while loading (switch ${on ? "ON" : "OFF"})`, async () => {
      mockSwitch.mockResolvedValue(on)
      setCareers(undefined, { isLoading: true })
      renderPage()
      expect(await screen.findByText("Working out which kinds of work suit you…")).toBeInTheDocument()
    })
  }
})

describe("the stage-3 writer is untouched", () => {
  const STATES: { name: string; setup: () => void; produced: boolean }[] = [
    { name: "populated", setup: () => setCareers(FULL), produced: true },
    { name: "empty (no PRISM)", setup: () => setCareers(EMPTY), produced: false },
    { name: "error", setup: () => setCareers(undefined, { isError: true }), produced: false },
    { name: "loading", setup: () => setCareers(undefined, { isLoading: true }), produced: false },
  ]

  async function callsFor(on: boolean, setup: () => void) {
    mockRecord.mockClear()
    mockSwitch.mockResolvedValue(on)
    setup()
    const view = renderPage()
    if (on && mockCareers.mock.results[0]?.value.data?.families?.length !== undefined) {
      // wait until the compact branch (or the loading/error page) has rendered
      await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
      await new Promise((r) => setTimeout(r, 0))
    } else {
      await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
      await new Promise((r) => setTimeout(r, 0))
    }
    const calls = mockRecord.mock.calls.map((c) => [...c])
    view.unmount()
    return calls
  }

  for (const s of STATES) {
    it(`${s.name}: stage "3", produced=${s.produced}, identical ON and OFF`, async () => {
      const off = await callsFor(false, s.setup)
      const on = await callsFor(true, s.setup)
      expect(off.length).toBeGreaterThan(0)
      for (const c of [...off, ...on]) expect(c).toEqual(["3", s.produced])
      expect(on).toEqual(off)
    })
  }

  it("the compact page itself still calls the writer (not just the shell around it)", async () => {
    mockSwitch.mockResolvedValue(true)
    setCareers(FULL)
    renderPage()
    await screen.findByTestId("careers-compact")
    expect(mockRecord).toHaveBeenCalledWith("3", true)
  })
})
