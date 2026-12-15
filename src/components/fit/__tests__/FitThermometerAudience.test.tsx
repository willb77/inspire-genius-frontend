/**
 * @jest-environment jsdom
 *
 * The thermometer and its "Decision:" labels are for someone assessing ANOTHER
 * person. FitBreakdown shows them only when the caller positively passes
 * `assessorView` AND the localStorage flag is on. Default = hidden. This is a
 * UI visibility gate, not authorization.
 */
import { render } from "@testing-library/react"
import type { FitDetail, PerDimensionFit } from "@/types/job-fit"

jest.mock("@/components/job-blueprint/job-dna/BenchmarkRadarChart", () => ({
  BenchmarkRadarChart: () => <div data-testid="radar" />,
}))

import { FitBreakdown } from "@/pages/job-fit/FitBreakdown"

const r = (category: PerDimensionFit["category"], id: number): PerDimensionFit => ({
  category,
  dimensionId: id,
  dimensionName: `d${id}`,
  benchmarkScore: 80,
  candidateScore: 50,
  gap: -30,
  coaching: "",
  measured: true,
})

const data = {
  jobId: "j1",
  roleTitle: "Analyst",
  tier: "strong-fit",
  baseTier: "strong-fit",
  totalVariation: 40,
  fitScore: 80,
  perDimension: [r("behavior", 1), r("aptitude", 2), r("core-trait", 3)],
  criticalGaps: [],
  coachingGaps: [],
  overdoneFlags: [],
  interviewSelfAdvocacy: [],
  methodologyNote: "",
} as unknown as FitDetail

const shown = (c: HTMLElement) => c.querySelector("[data-fit-thermometer]") !== null
const decisions = (c: HTMLElement) => /Decision:/.test(c.textContent ?? "")

afterEach(() => localStorage.clear())

describe("FitBreakdown audience gate", () => {
  it("hides the thermometer for a self view even with the flag on", () => {
    localStorage.setItem("fit_thermometer", "true")
    const { container } = render(<FitBreakdown data={data} />)
    expect(shown(container)).toBe(false)
    expect(decisions(container)).toBe(false)
  })

  it("hides it when assessorView is explicitly false", () => {
    localStorage.setItem("fit_thermometer", "true")
    const { container } = render(<FitBreakdown data={data} assessorView={false} />)
    expect(shown(container)).toBe(false)
  })

  it("shows it for an assessor view with the flag on", () => {
    localStorage.setItem("fit_thermometer", "true")
    const { container } = render(<FitBreakdown data={data} assessorView />)
    expect(shown(container)).toBe(true)
    expect(decisions(container)).toBe(true)
  })

  it("hides it for an assessor view with the flag off", () => {
    const { container } = render(<FitBreakdown data={data} assessorView />)
    expect(shown(container)).toBe(false)
    expect(decisions(container)).toBe(false)
  })
})
