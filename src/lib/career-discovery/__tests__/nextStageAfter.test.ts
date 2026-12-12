/**
 * "Next:" names the step AFTER the page you are on.
 * CSA: docs/analysis/2026-12-09-careers-jobs-next-banner-csa.md (monorepo).
 *
 * Tries to disprove:
 *  1. a finished or skipped step is offered;
 *  2. the card names the page it sits on, or a step before it, while a later one is open;
 *  3. an unavailable stage (not switched on) is offered;
 *  4. Degree plan (a page, not a stage) is not treated as Education paths;
 *  5. with Who I am folded into the profile section, Who or a stage before the page is named;
 *  6. the card goes quiet while work remains (no fallback), or appears when the server says nothing is next;
 *  7. the journey page (no current stage) stops naming the server's first unfinished step.
 */
import type { DiscoveryJourney, DiscoveryStage, DiscoveryStageState } from "@/types/career-discovery"
import { nextStageAfter, nextStageOf, nextStageRoute, stageIdForPath } from "../nextStage"

const IDS = ["land", "about", "who", "careers", "pays", "goals", "alignment", "education", "cost", "plan"]

type Opts = {
  states?: Record<string, DiscoveryStageState>
  unavailable?: string[]
  merged?: boolean
  /** Override the server's first unfinished step; default is computed like the server does. */
  nextId?: string | null
}

function journeyWith(opts: Opts = {}): DiscoveryJourney {
  const { states = {}, unavailable = [], merged = false } = opts
  const stages: DiscoveryStage[] = IDS.map((id) => {
    const s: DiscoveryStage = {
      id,
      name: `Name ${id}`,
      question: `Question ${id}?`,
      outcome: "",
      available: !unavailable.includes(id),
      state: states[id] ?? "not_started",
    }
    if (merged && id === "who") return { ...s, mergedInto: "about" }
    if (merged && id === "about") return { ...s, includes: ["who"] }
    return s
  })
  const firstOpen = stages.find((s) => s.available && s.state !== "complete" && s.state !== "skipped")
  const nextId = opts.nextId === undefined ? (firstOpen?.id ?? null) : opts.nextId
  const target = stages.find((s) => s.id === nextId) ?? stages[0]
  return {
    ageBand: "18_plus",
    ageFloor: 13,
    mayProceed: true,
    schoolLevel: null,
    interests: [],
    stageStatus: {},
    stages,
    nextAction: { ...target, id: nextId as string },
    artefactKeys: [],
    createdAt: null,
    updatedAt: null,
  }
}

const idAfter = (j: DiscoveryJourney, current: string | null) => nextStageAfter(j, current)?.id ?? null

describe("the step after the page", () => {
  test.each([
    ["about", "who"],
    ["who", "careers"],
    ["careers", "pays"],
    ["pays", "goals"],
    ["goals", "alignment"],
    ["alignment", "education"],
    ["education", "cost"],
    ["cost", "plan"],
  ])("with nothing done, %s is followed by %s", (page, next) => {
    expect(idAfter(journeyWith({ states: { land: "complete" } }), page)).toBe(next)
  })

  test("guard 1: finished and skipped steps are passed over", () => {
    const j = journeyWith({ states: { land: "complete", who: "complete", careers: "complete", pays: "skipped", goals: "complete" } })
    expect(idAfter(j, "about")).toBe("alignment")
  })

  test("the two walk examples: with What it pays still open, Education paths is followed by Cost, not What it pays", () => {
    const j = journeyWith({ states: { land: "complete", about: "complete", who: "complete", careers: "complete", goals: "complete", alignment: "complete" } })
    expect(nextStageOf(j)?.id).toBe("pays") // the server's first unfinished step, unchanged
    expect(idAfter(j, "education")).toBe("cost")
  })

  test("guard 3: a stage that is not switched on is not offered", () => {
    const j = journeyWith({ unavailable: ["education", "cost"] })
    expect(idAfter(j, "alignment")).toBe("plan")
  })

  test("guard 4: Degree plan is followed by what follows Education paths", () => {
    expect(stageIdForPath("/vertical/career-discovery/degree-plan")).toBe("education")
    expect(idAfter(journeyWith(), "education")).toBe("cost")
  })
})

describe("the fallback and the quiet cases", () => {
  test("guard 6: nothing later is open, so it falls back to the server's first unfinished step", () => {
    const j = journeyWith({ states: { land: "complete", plan: "complete", cost: "complete" } })
    expect(nextStageOf(j)?.id).toBe("about")
    expect(idAfter(j, "education")).toBe("about")
  })

  test("guard 6: the server saying nothing is next draws no card, whatever the list holds", () => {
    expect(idAfter(journeyWith({ nextId: null }), "about")).toBeNull()
  })

  test("guard 7: with no current stage (the journey page) it is the server's first unfinished step", () => {
    const j = journeyWith({ states: { land: "complete", about: "complete" } })
    expect(idAfter(j, null)).toBe(nextStageOf(j)?.id)
    expect(nextStageOf(j)?.id).toBe("who")
  })

  test("a current stage that is not in the list falls back to the server's step", () => {
    expect(idAfter(journeyWith(), "not-a-stage")).toBe("land")
  })

  test("a payload with no stage list does not crash", () => {
    const j = { ...journeyWith(), stages: undefined } as unknown as DiscoveryJourney
    expect(() => nextStageAfter(j, "about")).not.toThrow()
  })
})

describe("the profile section folded in (JF-11)", () => {
  const states: Record<string, DiscoveryStageState> = { land: "complete" }

  test("guard 5: the About page is followed by Career areas, never by Who", () => {
    expect(idAfter(journeyWith({ merged: true, states }), "about")).toBe("careers")
  })

  test("guard 5: the Who route (folded) is the About page", () => {
    expect(idAfter(journeyWith({ merged: true, states }), "who")).toBe("careers")
  })

  test("guard 5: a later page never names Who", () => {
    expect(idAfter(journeyWith({ merged: true, states }), "careers")).toBe("pays")
  })

  test("guard 5: the fallback names the section, as the journey page does", () => {
    const j = journeyWith({ merged: true, states: { land: "complete", about: "complete", careers: "complete", pays: "complete", goals: "complete", alignment: "complete", education: "complete", cost: "complete", plan: "complete" } })
    // only Who I am is open, and it is folded into About
    expect(nextStageOf(j)?.id).toBe("about")
    expect(idAfter(j, "plan")).toBe("about")
  })

  test("without the fold, Who I am is a step of its own and follows About", () => {
    expect(idAfter(journeyWith({ states }), "about")).toBe("who")
  })
})

describe("routes", () => {
  test("the card's route is the next stage's page, and null when there is no card", () => {
    const j = journeyWith({ states: { land: "complete" } })
    expect(nextStageRoute(j, "careers")).toBe("/vertical/career-discovery/pays")
    expect(nextStageRoute(journeyWith({ nextId: null }), "careers")).toBeNull()
  })

  test("stageIdForPath: stages, the trailing slash, Degree plan and everything else", () => {
    expect(stageIdForPath("/vertical/career-discovery/pays")).toBe("pays")
    expect(stageIdForPath("/vertical/career-discovery/pays/")).toBe("pays")
    expect(stageIdForPath("/vertical/career-discovery/journey")).toBe("land")
    expect(stageIdForPath("/vertical/career-discovery/exercise")).toBeNull()
    expect(stageIdForPath("/somewhere/else")).toBeNull()
  })
})
