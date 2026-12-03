/** @jest-environment jsdom */
/**
 * CliftonStrengths, DISC and Aura reconciliation tiles were removed from the
 * Behavioral Profile tab (Bill, 2026-12-03). This pins that none of the three
 * can come back in ANY state, including the states that used to render them:
 * results on file and shared, on file and withheld, and not on file.
 */
import { render, screen } from "@testing-library/react"
import "@testing-library/jest-dom"

import { BehavioralProfilePanel } from "../BehavioralProfilePanel"
import type { BehavioralProfile, PrismDimension } from "@/types/development"

const prism: PrismDimension[] = [
  { id: 1, label: "Innovating", score: 80, quadrant: 1 },
  { id: 2, label: "Initiating", score: 65, quadrant: 1 },
]
const recon = {
  headline: "Structured innovator",
  throughLine: "Combines ideation with follow-through.",
  discrepancies: ["DISC reads lower on steadiness"],
  confidence: "high" as const,
  actionableInsights: ["Give autonomy on the how."],
}
const clifton = [{ name: "Achiever", rank: 1, domain: "executing" as const }]
const disc = { d: 70, i: 55, s: 40, c: 65, primaryStyle: "D" }

function profile(over: Partial<BehavioralProfile>): BehavioralProfile {
  return {
    prism,
    clifton: null,
    disc: null,
    reconciliation: recon,
    coverage: { prism: true, clifton: false, disc: false },
    ...over,
  } as BehavioralProfile
}

const STATES: Array<[string, BehavioralProfile, { notShared?: boolean }]> = [
  ["results shared", profile({ clifton, disc, coverage: { prism: true, clifton: true, disc: true } }), {}],
  ["results on file but withheld", profile({ coverage: { prism: true, clifton: true, disc: true } }), {}],
  ["not on file", profile({}), {}],
  ["PRISM withheld, overlays shared", profile({ prism: [], clifton, disc, coverage: { prism: true, clifton: true, disc: true } }), { notShared: true }],
  ["PRISM withheld, overlays on file", profile({ prism: [], coverage: { prism: true, clifton: true, disc: false } }), { notShared: true }],
  ["PRISM withheld, nothing on file", profile({ prism: [] }), { notShared: true }],
]

describe("BehavioralProfilePanel — no overlay or reconciliation tiles", () => {
  it.each(STATES)("%s", (_label, p, extra) => {
    render(<BehavioralProfilePanel profile={p} memberName="Sam" onInvite={jest.fn()} {...extra} />)
    expect(screen.queryByText("CliftonStrengths")).toBeNull()
    expect(screen.queryByText("DISC")).toBeNull()
    expect(screen.queryByText("Aura reconciliation")).toBeNull()
    expect(screen.queryByText("Achiever")).toBeNull()
    expect(screen.queryByText("Structured innovator")).toBeNull()
    expect(screen.queryByText(/Invite to add (CliftonStrengths|DISC)/)).toBeNull()
    expect(screen.queryByText(/(CliftonStrengths|DISC) not on file/)).toBeNull()
    expect(screen.queryByTestId("overlay-not-shared-clifton")).toBeNull()
    expect(screen.queryByTestId("overlay-not-shared-disc")).toBeNull()
  })

  it("the PRISM radar still renders", () => {
    render(<BehavioralProfilePanel profile={STATES[0][1]} />)
    expect(screen.getByTestId("prism-radar")).toBeInTheDocument()
  })

  it("the PRISM withheld state still renders", () => {
    render(<BehavioralProfilePanel profile={STATES[3][1]} notShared memberName="Sam" />)
    expect(screen.getByTestId("prism-state-not-shared")).toBeInTheDocument()
  })
})
