import { render, screen, fireEvent } from "@testing-library/react"
import { FitEngineMatchPanel } from "../FitEngineMatchPanel"
import type { BehavioralProfile, MemberFitMatches } from "@/types/development"

// Recharts needs layout jsdom does not have; the chart's inputs are what matter here.
const chart = jest.fn()
jest.mock("@/components/job-blueprint/shared/RadarChart", () => ({
  BlueprintRadarChart: (props: unknown) => {
    chart(props)
    return <div data-testid="radar" />
  },
}))

const detail = jest.fn()
jest.mock("@/hooks/job-blueprint/useJobDna", () => ({
  useJobDnaDetail: (id: string) => detail(id),
}))

const OK: MemberFitMatches = {
  state: "ok",
  matches: [{ rank: 1, roleTitle: "Operations Analyst", jobId: "j1", fitScore: 81 }],
  asOf: "2026-10-01T12:00:00+00:00",
  ageDays: 5,
}

const dim = (id: number, name: string, pct: number) => ({
  dimensionId: id, dimensionName: name, category: "behavior", rankPosition: id, rankPercent: pct,
  rateValue: 5, finalBenchmarkPercent: pct, interpretation: "high",
})
const ROLE = {
  roleTitle: "Operations Analyst", department: "Ops", tier: "mid",
  behaviors: [dim(1, "Innovating", 40), dim(5, "Focusing", 80)],
  aptitudes: [{ ...dim(1, "Analytical", 70), category: "aptitude" }],
  coreTraits: [],
}
const prism = (id: number, label: string, score: number) => ({ id, label, score, quadrant: 1 })
const PROFILE = { prism: [prism(1, "Innovating", 55), prism(5, "Focusing", 62)] } as unknown as BehavioralProfile
const WITHHELD = { prism: [] } as unknown as BehavioralProfile

describe("FitEngineMatchPanel — practitioner role-vs-client overlay", () => {
  beforeEach(() => { chart.mockClear(); detail.mockReset() })

  it("tiles are plain cards (no button, no dialog) when no overlayProfile is passed — the manager mount", () => {
    render(<FitEngineMatchPanel memberName="Ada" result={OK} />)
    expect(screen.getByTestId("fit-match-item")).not.toHaveAttribute("role", "button")
    fireEvent.click(screen.getByTestId("fit-match-item"))
    expect(screen.queryByTestId("fit-overlay-dialog")).not.toBeInTheDocument()
    expect(detail).not.toHaveBeenCalledWith("j1")
  })

  it("clicking a tile draws the role and the client together", () => {
    detail.mockImplementation((id: string) => ({ data: id ? ROLE : undefined, isLoading: false, isError: false }))
    render(<FitEngineMatchPanel memberName="Ada" result={OK} overlayProfile={PROFILE} />)
    fireEvent.click(screen.getByRole("button", { name: /Operations Analyst/ }))
    expect(screen.getByTestId("fit-overlay-dialog")).toBeInTheDocument()
    const props = chart.mock.calls.at(-1)![0] as { data: Record<string, unknown>[]; datasets: { key: string }[] }
    expect(props.datasets.map((d) => d.key)).toEqual(["role", "client"])
    expect(props.data).toEqual([
      { dimension: "Innovating", role: 40, client: 55 },
      { dimension: "Focusing", role: 80, client: 62 },
    ])
  })

  it("a withheld client profile draws the role alone and says why — never a zero shape", () => {
    detail.mockImplementation((id: string) => ({ data: id ? ROLE : undefined, isLoading: false, isError: false }))
    render(<FitEngineMatchPanel memberName="Ada" result={OK} overlayProfile={WITHHELD} />)
    fireEvent.click(screen.getByRole("button", { name: /Operations Analyst/ }))
    expect(screen.getByTestId("fit-overlay-not-shared")).toBeInTheDocument()
    const props = chart.mock.calls.at(-1)![0] as { datasets: { key: string }[] }
    expect(props.datasets.map((d) => d.key)).toEqual(["role"])
  })

  it("a role from another organisation (404) is said, not drawn empty", () => {
    detail.mockImplementation(() => ({ data: undefined, isLoading: false, isError: true, error: { response: { status: 404 } } }))
    render(<FitEngineMatchPanel memberName="Ada" result={OK} overlayProfile={PROFILE} />)
    fireEvent.click(screen.getByRole("button", { name: /Operations Analyst/ }))
    expect(screen.getByTestId("fit-overlay-unavailable")).toHaveTextContent(/another organisation|fitOverlay\.notVisible/)
    expect(screen.queryByTestId("radar")).not.toBeInTheDocument()
  })
})
