/** @jest-environment jsdom */
/**
 * Fit thermometer on a career card. The server sends per-dimension rows to a
 * practitioner caller only, and only for a role the client opened; the card
 * draws the marker and coverage note from them, never band wording. A card
 * without rows renders exactly as before.
 */
import { render, screen, within } from "@testing-library/react"
import "@testing-library/jest-dom"
import { FitEngineMatchPanel } from "../FitEngineMatchPanel"
import { thermometerRowsFor } from "../fitThermometerRows"
import type { FitEngineMatchDimension, MemberFitMatches } from "@/types/development"

const dim = (
  dimensionId: number,
  category: string,
  candidateScore: number | null,
  benchmarkScore: number,
  measured = candidateScore !== null
): FitEngineMatchDimension => ({ dimensionId, category, candidateScore, benchmarkScore, measured })

const ROWS: FitEngineMatchDimension[] = [
  dim(1, "behavior", 60, 80),
  dim(2, "behavior", 70, 70),
  dim(3, "aptitude", 40, 60),
  dim(4, "core-trait", null, 50),
]

const BASE: MemberFitMatches = {
  state: "ok",
  matches: [
    { rank: 1, roleTitle: "Analyst", jobId: "j1", fitScore: 81, dimensions: ROWS },
    { rank: 2, roleTitle: "Lead", jobId: "j2", fitScore: 74 },
  ],
  asOf: "2026-10-07T12:00:00+00:00",
  ageDays: 0,
}

const BAND_WORDS = /Develop & Train|Stretch & Grow|Lead & Coach|onboarding support|growth hire|Blueprint hire|Decision:/i

describe("thermometerRowsFor", () => {
  it("is null for absent, null and empty rows", () => {
    expect(thermometerRowsFor(undefined)).toBeNull()
    expect(thermometerRowsFor(null)).toBeNull()
    expect(thermometerRowsFor([])).toBeNull()
  })

  it("maps rows onto the thermometer's shape and leaves unmeasured ones out of the person's side", () => {
    const rows = thermometerRowsFor(ROWS)!
    expect(rows).toHaveLength(4)
    expect(rows[0]).toEqual({
      category: "behavior", dimensionId: 1, dimensionName: "", candidateScore: 60,
      benchmarkScore: 80, gap: -20, coaching: "", measured: true,
    })
    expect(rows[3]).toMatchObject({ candidateScore: null, gap: null, measured: false })
  })

  it("treats a score without measured=true as unmeasured, never as a measurement", () => {
    const [r] = thermometerRowsFor([dim(1, "behavior", 0, 80, false)])!
    expect(r.candidateScore).toBeNull()
    expect(r.measured).toBe(false)
  })

  it("drops unknown categories and non-finite benchmarks, and is null when nothing is left", () => {
    expect(thermometerRowsFor([dim(1, "mystery", 1, 2), dim(2, "behavior", 1, Number.NaN)])).toBeNull()
  })
})

describe("FitEngineMatchPanel — fit thermometer", () => {
  it("draws one thermometer, only on the card that carries rows", () => {
    render(<FitEngineMatchPanel memberName="Ada" result={BASE} />)
    const cards = screen.getAllByTestId("fit-match-item")
    expect(within(cards[0]).getByTestId("fit-match-thermometer")).toBeInTheDocument()
    expect(within(cards[1]).queryByTestId("fit-match-thermometer")).toBeNull()
    expect(screen.getAllByTestId("fit-match-thermometer")).toHaveLength(1)
  })

  it("shows the marker and the coverage note and no band wording anywhere on the panel", () => {
    const { container } = render(<FitEngineMatchPanel memberName="Ada" result={BASE} />)
    expect(container.textContent).toMatch(/Person score/)
    expect(container.textContent).toMatch(/Partial coverage: measured on 3 of the role's 4 top dimensions/)
    expect(container.textContent).not.toMatch(BAND_WORDS)
  })

  it("score and rank still render as before on a card with rows", () => {
    render(<FitEngineMatchPanel memberName="Ada" result={BASE} />)
    const card = screen.getAllByTestId("fit-match-item")[0]
    expect(card).toHaveTextContent("#1")
    expect(card).toHaveTextContent("Analyst")
    expect(card).toHaveTextContent("81%")
  })

  it("a payload with no rows anywhere (every non-practitioner caller) draws no thermometer", () => {
    const plain: MemberFitMatches = {
      ...BASE,
      matches: BASE.matches.map((m) => {
        const copy = { ...m }
        delete copy.dimensions
        return copy
      }),
    }
    const { container } = render(<FitEngineMatchPanel memberName="Ada" result={plain} />)
    expect(screen.queryByTestId("fit-match-thermometer")).toBeNull()
    expect(container.querySelector("[data-fit-thermometer]")).toBeNull()
    expect(screen.getAllByTestId("fit-match-item")).toHaveLength(2)
  })

  it("a card whose rows are all unusable draws nothing rather than an empty scale", () => {
    const bad: MemberFitMatches = {
      ...BASE,
      matches: [{ rank: 1, roleTitle: "Analyst", jobId: "j1", fitScore: 81, dimensions: [dim(1, "mystery", 1, 2)] }],
    }
    render(<FitEngineMatchPanel memberName="Ada" result={bad} />)
    expect(screen.queryByTestId("fit-match-thermometer")).toBeNull()
  })
})
