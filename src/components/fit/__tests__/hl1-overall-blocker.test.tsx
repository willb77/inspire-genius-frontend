/**
 * @jest-environment jsdom
 *
 * HL-1 — when Overall fit cannot be combined, the line says whether the ROLE or
 * the PERSON is the reason. Role-only blockers must not tell the person to add a
 * résumé; person-side (and unknown) blockers keep the long-standing text.
 */
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { overallBlocker } from "../components"
import { FitScoreHeadline } from "../FitScoreHeadline"
import { FitMatchRow } from "../FitMatchList"
import { FitComponentsCard } from "@/pages/job-fit/FitComponentsCard"
import type { JobComponents, JobOverall, OverallSignal, OverallSignalKey } from "@/types/job-fit/components"
import type { FitMatch } from "@/types/job-fit"

type Sigs = Partial<Record<OverallSignalKey, OverallSignal>>
const prism: OverallSignal = { status: "scored", score: 70 }

describe("overallBlocker", () => {
  test.each([
    ["role_unmapped"], ["role_unlevelled"], ["no_activities"],
  ])("%s alone is the role", (status) => {
    expect(overallBlocker({ prism, function: { status } })).toBe("role")
  })
  test.each([
    ["no_resume"], ["no_goals"], ["no_mapped_goal"], ["no_input"], ["unclassified"],
  ])("%s alone is the person", (status) => {
    expect(overallBlocker({ prism, skills: { status } })).toBe("person")
  })
  test("all role-side rows (the observed fresh draft) is the role", () => {
    expect(overallBlocker({
      prism, function: { status: "role_unmapped" }, seniority: { status: "role_unlevelled" },
      skills: { status: "no_activities" }, goal: { status: "role_unmapped" },
    })).toBe("role")
  })
  test("mixed role + person is the person", () => {
    expect(overallBlocker({
      prism, function: { status: "role_unmapped" }, goal: { status: "no_goals" },
    })).toBe("person")
  })
  test("empty, undefined, unknown or prism-only is the person (today's text)", () => {
    expect(overallBlocker({})).toBe("person")
    expect(overallBlocker(undefined)).toBe("person")
    expect(overallBlocker({ prism, function: { status: "something_new" } })).toBe("person")
    expect(overallBlocker({ prism })).toBe("person")
  })
  test("the prism signal is ignored, whatever its status", () => {
    const s: Sigs = { prism: { status: "no_resume" }, function: { status: "role_unmapped" } }
    expect(overallBlocker(s)).toBe("role")
    expect(overallBlocker({ prism: { status: "role_unmapped" } })).toBe("person")
  })
})

const overallOf = (signals: Sigs): JobOverall["overall"] => ({
  score: null, used: ["prism"], missing: ["function", "seniority", "skills", "goal"], signals,
})
const ROLE: Sigs = { prism, function: { status: "role_unmapped" }, skills: { status: "no_activities" } }
const PERSON: Sigs = { prism, function: { status: "scored", score: 100 }, skills: { status: "no_resume" } }
const ROLE_LONG = /This role needs more detail before it can be combined with your profile/
const PERSON_CARD = /Not enough about you to combine yet — add a résumé\. Your .*PRISM.* fit above is your read\./

describe("the three places that say Overall fit can't be combined", () => {
  const fit = { fitScore: 70, fitPercent: 70 } as never
  test("FitScoreHeadline (ds)", () => {
    const { container, rerender } = render(<FitScoreHeadline source={fit} variant="ds" overall={overallOf(ROLE)} />)
    const el = () => container.querySelector('[data-fit-figure="overall"]')!
    expect(el().textContent).toMatch(ROLE_LONG)
    expect(el().textContent).not.toMatch(/résumé/)
    rerender(<FitScoreHeadline source={fit} variant="ds" overall={overallOf(PERSON)} />)
    expect(el().textContent).toBe("Not enough about you to combine yet — add a résumé. Your PRISM fit above is your read.")
  })

  const match: FitMatch = {
    jobId: "j", roleTitle: "Role", department: null, tier: "strong-fit", baseTier: "strong-fit",
    fitBand: "strong", totalVariation: 14, behaviorVariation: 8, aptitudeVariation: 12,
    coreTraitVariation: 20, confidence: 0.8, fitScore: 70,
  }
  const comps = (signals: Sigs): JobComponents =>
    ({ status: "ok", goalAlignment: { status: "unmapped", family: null }, overall: overallOf(signals) }) as JobComponents

  // CF-5: the career card no longer carries the "why" (it moved to one page-level
  // note, covered in cf5-career-fit.test.tsx); the Direction Setting row still does.
  test("FitMatchRow (career card): says neither — the why is off the card", () => {
    const { container } = render(
      <MemoryRouter>
        <ul>
          <FitMatchRow variant="career" match={match} components={comps(ROLE)} />
        </ul>
      </MemoryRouter>,
    )
    expect(container.textContent).not.toContain("Role needs more detail")
    expect(container.textContent).not.toContain("add a résumé")
  })

  test.each(["ds"] as const)("FitMatchRow (%s)", (variant) => {
    const mk = (signals: Sigs) => (
      <MemoryRouter>
        <ul>
          <FitMatchRow variant={variant} match={match} selected={false} onSelect={() => {}} components={comps(signals)} />
        </ul>
      </MemoryRouter>
    )
    const { container, rerender } = render(mk(ROLE))
    expect(container.textContent).toContain("Role needs more detail to combine — PRISM fit only")
    expect(container.textContent).not.toContain("add a résumé")
    rerender(mk(PERSON))
    expect(container.textContent).toContain("Not enough about you to combine — add a résumé")
    expect(container.textContent).not.toContain("Role needs more detail")
  })

  test("OverallFitCard (via FitComponentsCard)", () => {
    const mk = (signals: Sigs) => (
      <FitComponentsCard
        fitPct={70}
        job={{ status: "ok", goalAlignment: { status: "unmapped", family: null }, overall: overallOf(signals) } as JobOverall}
        weights={{ prism: 30, function: 30, seniority: 15, skills: 15, goal: 10 }}
        isError={false}
      />
    )
    const { container, rerender } = render(mk(ROLE))
    expect(container.textContent).toMatch(ROLE_LONG)
    expect(screen.queryByText(/add a résumé/)).toBeNull()
    rerender(mk(PERSON))
    expect(container.textContent).toMatch(PERSON_CARD)
    expect(container.textContent).not.toMatch(ROLE_LONG)
  })
})
