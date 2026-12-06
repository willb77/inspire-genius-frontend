/**
 * @jest-environment jsdom
 *
 * DS-FIX (Matches) — a dimension is listed once, with the right sign.
 *
 * The scoring package stores a critical gap as |candidate − benchmark| and also
 * lists every critical dimension among the coaching gaps, so Direction Setting's
 * Matches page drew the same shortfall twice: "+50" under "Worth putting first"
 * and "-50" under "Worth building over time". The fix is confined to the `ds`
 * variant; the `target` and `recorded` variants are pinned unchanged here (and
 * byte-for-byte by fit5-golden.test.tsx).
 *
 * Synthetic dimensions and scores only.
 */
import { render, screen, within } from "@testing-library/react"
import type { FitDetail } from "@/types/job-fit"
import { FitResult } from "../FitResult"
import { dsGapLists } from "../fit"

/** Shaped like a blueprint-service detail: critical gap stored unsigned. */
const DETAIL: FitDetail = {
  jobId: "j-dsfix",
  roleTitle: "Synthetic Role",
  tier: "moderate-fit",
  baseTier: "moderate-fit",
  totalVariation: 120,
  fitScore: 61,
  perDimension: [],
  criticalGaps: [
    { dimensionName: "Coordinating", category: "behavior", gap: 50, candidateScore: 20, benchmarkScore: 70 },
  ],
  coachingGaps: [
    { dimensionName: "Coordinating", category: "behavior", gap: -50, candidateScore: 20, benchmarkScore: 70 },
    { dimensionName: "Analysing", category: "behavior", gap: -30, candidateScore: 40, benchmarkScore: 70 },
  ],
  overdoneFlags: [],
  interviewSelfAdvocacy: [],
  methodologyNote: "",
}

const card = (title: string) => screen.getByText(title).closest('[data-slot="card"]') as HTMLElement

describe("dsGapLists", () => {
  test("drops a coaching gap already listed as critical (same category + name); the critical entry wins", () => {
    const out = dsGapLists(DETAIL.criticalGaps, DETAIL.coachingGaps)
    expect(out.critical.map((g) => g.dimensionName)).toEqual(["Coordinating"])
    expect(out.coaching.map((g) => g.dimensionName)).toEqual(["Analysing"])
  })

  test("the same name in a different category is a different dimension and stays", () => {
    const out = dsGapLists(
      [{ dimensionName: "Coordinating", category: "behavior", gap: -40 }],
      [{ dimensionName: "Coordinating", category: "aptitude", gap: -30 }]
    )
    expect(out.coaching).toHaveLength(1)
  })

  test("a critical gap's sign comes from candidate − benchmark when both are on the row", () => {
    expect(dsGapLists(DETAIL.criticalGaps, []).critical[0].gap).toBe(-50)
  })

  test("without both scores the critical gap is left as sent", () => {
    const sent = [
      { dimensionName: "A", category: "behavior", gap: 31 },
      { dimensionName: "B", category: "behavior", gap: 32, candidateScore: null, benchmarkScore: 80 },
    ]
    expect(dsGapLists(sent, []).critical.map((g) => g.gap)).toEqual([31, 32])
  })
})

describe("FitResult variant=ds", () => {
  test("a critical dimension appears once, under 'Worth putting first', as a shortfall", () => {
    render(<FitResult variant="ds" data={DETAIL} />)
    expect(screen.getAllByText("Coordinating")).toHaveLength(1)
    const first = card("Worth putting first")
    expect(within(first).getByText("Coordinating")).toBeInTheDocument()
    expect(within(first).getByText("-50")).toBeInTheDocument()
    expect(screen.queryByText("+50")).not.toBeInTheDocument()
    const building = card("Worth building over time")
    expect(within(building).queryByText("Coordinating")).not.toBeInTheDocument()
    expect(within(building).getByText("Analysing")).toBeInTheDocument()
  })

  test("when every coaching gap is critical, the 'building' card is not drawn at all", () => {
    render(<FitResult variant="ds" data={{ ...DETAIL, coachingGaps: [DETAIL.coachingGaps[0]] }} />)
    expect(screen.queryByText("Worth building over time")).not.toBeInTheDocument()
  })
})

describe("non-ds variants are unchanged", () => {
  test("target: the tiles still count the lists as sent (2 growth areas, 1 priority)", () => {
    render(<FitResult variant="target" data={DETAIL} breakdown={<div data-testid="bd" />} />)
    const tile = (label: string) => screen.getByText(label).parentElement?.parentElement as HTMLElement
    expect(within(tile("Growth areas")).getByText("2")).toBeInTheDocument()
    expect(within(tile("Priority focus")).getByText("1")).toBeInTheDocument()
    expect(screen.queryByText("Worth putting first")).not.toBeInTheDocument()
  })

  test("recorded: renders the passed breakdown and no ds gap cards", () => {
    render(<FitResult variant="recorded" data={DETAIL} breakdown={<div data-testid="bd" />} />)
    expect(screen.getByTestId("bd")).toBeInTheDocument()
    expect(screen.queryByText("Worth putting first")).not.toBeInTheDocument()
    expect(screen.queryByText("Worth building over time")).not.toBeInTheDocument()
  })
})
