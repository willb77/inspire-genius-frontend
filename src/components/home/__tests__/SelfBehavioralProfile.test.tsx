/**
 * HOME-5 — the self Behavioral Profile: the Studio's panel on `/me/prism`.
 *
 * Pinned: the adapter carries the layers and only claims coverage when there
 * are dimensions; loading, a FAILED read and "no PRISM yet" stay three
 * different things; and the coach-voiced empty state of the panel never shows.
 */
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import type { SelfPrismResponse } from "@/types/development"

let prismState: { data?: SelfPrismResponse; isLoading: boolean; isError: boolean } = {
  data: undefined,
  isLoading: false,
  isError: false,
}
jest.mock("@/hooks/prism/useMyPrism", () => ({ useMyPrism: () => prismState }))

import { SelfBehavioralProfile } from "../SelfBehavioralProfile"
import { toSelfBehavioralProfile } from "../toSelfBehavioralProfile"

const DIMS = [
  { key: "innovating", label: "Innovating", score: 70 },
  { key: "analysing", label: "Analysing", score: 55 },
] as unknown as SelfPrismResponse["dimensions"]

function renderIt() {
  return render(
    <MemoryRouter>
      <SelfBehavioralProfile name="Ada" />
    </MemoryRouter>,
  )
}

describe("toSelfBehavioralProfile", () => {
  it("maps the layers and claims PRISM coverage only with dimensions", () => {
    const p = toSelfBehavioralProfile({ hasData: true, dimensions: DIMS, adapted: DIMS, assessedAt: "2026-01-02" })
    expect(p.prism).toBe(DIMS)
    expect(p.prismAdapted).toBe(DIMS)
    expect(p.prismConsistent).toBeUndefined()
    expect(p.coverage).toEqual({ prism: true, clifton: false, disc: false, prismAssessedAt: "2026-01-02" })
    expect(toSelfBehavioralProfile({ hasData: true, dimensions: [] }).coverage.prism).toBe(false)
    expect(toSelfBehavioralProfile({ hasData: false, dimensions: DIMS }).coverage.prism).toBe(false)
  })
})

describe("SelfBehavioralProfile — states", () => {
  it("loading", () => {
    prismState = { isLoading: true, isError: false }
    renderIt()
    expect(screen.getByTestId("self-behavioral-loading")).toBeInTheDocument()
  })

  it("a failed read says it failed — not 'no PRISM'", () => {
    prismState = { isLoading: false, isError: true }
    renderIt()
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load your behavioral map")
    expect(screen.queryByTestId("self-behavioral-none")).toBeNull()
  })

  it("no PRISM yet: a self-voiced invitation to the survey, not the coach's empty card", () => {
    prismState = { data: { hasData: false, dimensions: [] }, isLoading: false, isError: false }
    renderIt()
    expect(screen.getByTestId("self-behavioral-request")).toHaveAttribute("href", "/prism-assessment")
    expect(screen.queryByText(/reconciliation confidence/)).toBeNull()
    expect(screen.queryByText(/Invite to add/)).toBeNull()
  })

  it("with PRISM: the Studio's panel draws the radar", () => {
    prismState = { data: { hasData: true, dimensions: DIMS }, isLoading: false, isError: false }
    renderIt()
    expect(screen.getByTestId("prism-radar")).toBeInTheDocument()
  })
})
