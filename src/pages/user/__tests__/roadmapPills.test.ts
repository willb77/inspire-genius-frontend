/**
 * My Roadmap pills — the round trip from each pill to the verticals' own tool
 * definitions and on to the real route table.
 *
 * Each failure this guards renders as something plausible: a retyped label
 * that drifts from the vertical's menu, a pill whose route 404s or, worse,
 * resolves OUTSIDE the vertical's shell — a live-looking link that skips the
 * entitlement gate, Discovery's server switch and its age floor.
 */
import type { ReactElement } from "react"
import { matchRoutes } from "react-router-dom"
import { routes } from "@/routes"
import { ROUTES } from "@/constants/routes"
import {
  CAREER_DISCOVERY_TOOLS,
  JOB_FIT_BLUEPRINT_USER_DISABLED_REASON,
  jobFitToolsForRole,
} from "@/constants/vertical-subnav"
import {
  CAREERS_JOBS_PILL_ROUTES,
  DISCOVERY_PILL_ROUTES,
  careersJobsPills,
  discoveryPills,
  groupState,
} from "../roadmapPills"

/** Plan §9, label ↔ route, as the plan's table gives it. */
const PLAN_DISCOVERY: Array<[string, string]> = [
  ["Career areas", "/vertical/career-discovery/careers"],
  ["What it pays", "/vertical/career-discovery/pays"],
  ["Discovery goals", "/vertical/career-discovery/goals"],
  ["Goals vs wiring", "/vertical/career-discovery/alignment"],
  ["Education paths", "/vertical/career-discovery/education"],
  ["Degree plan", "/vertical/career-discovery/degree-plan"],
  ["Cost and payback", "/vertical/career-discovery/cost"],
  ["My plan", "/vertical/career-discovery/plan"],
]
const PLAN_CAREERS_JOBS: Array<[string, string]> = [
  ["Pathway", "/vertical/job-fit/pathway"],
  ["Blueprint a role", "/vertical/job-fit/blueprint"],
  ["Fit a JD", "/vertical/job-fit/target"],
]

describe("Discovery pills", () => {
  const pills = discoveryPills()

  it("are the plan's eight, in order, label and route", () => {
    expect(pills.map((p) => [p.label, p.to])).toEqual(PLAN_DISCOVERY)
  })

  it("take every entry but the two named departures from CAREER_DISCOVERY_TOOLS, unchanged", () => {
    for (const pill of pills) {
      const def = CAREER_DISCOVERY_TOOLS.find((t) => t.to === pill.to)
      if (pill.to === ROUTES.CAREER_DISCOVERY.DEGREE_PLAN) {
        // Departure 1: not in the tool list — built from the route constant, as HouseDiscoveryNav does.
        expect(def).toBeUndefined()
        continue
      }
      expect(def).toBeDefined()
      expect(pill.icon).toBe(def?.icon)
      if (pill.to === ROUTES.CAREER_DISCOVERY.GOALS) {
        // Departure 2 (plan Q6): relabelled so it does not clash with the Goals Studio entry.
        expect(def?.label).toBe("My goals")
        expect(pill.label).toBe("Discovery goals")
      } else {
        expect(pill.label).toBe(def?.label)
      }
    }
  })

  it("leave out the tool-list entries the plan does not name", () => {
    const left = CAREER_DISCOVERY_TOOLS.filter((t) => !DISCOVERY_PILL_ROUTES.includes(t.to)).map((t) => t.to)
    expect(left).toEqual([
      ROUTES.CAREER_DISCOVERY.JOURNEY,
      ROUTES.CAREER_DISCOVERY.ABOUT,
      ROUTES.CAREER_DISCOVERY.WHO,
    ])
  })
})

describe("Careers, Jobs & Salary pills", () => {
  it("are the plan's three, in order, taken from JOB_FIT_TOOLS for a manager", () => {
    const pills = careersJobsPills("manager")
    expect(pills.map((p) => [p.label, p.to])).toEqual(PLAN_CAREERS_JOBS)
    for (const pill of pills) {
      expect(jobFitToolsForRole("manager")).toContainEqual(pill)
      expect(pill.disabled).toBeFalsy()
    }
  })

  it("keep 'Blueprint a role' greyed for the user role, with Job Fit's own reason", () => {
    const pills = careersJobsPills("user")
    expect(pills.map((p) => [p.label, p.to])).toEqual(PLAN_CAREERS_JOBS)
    const blueprint = pills.find((p) => p.to === ROUTES.JOB_FIT.BLUEPRINT)
    expect(blueprint?.disabled).toBe(true)
    expect(blueprint?.disabledReason).toBe(JOB_FIT_BLUEPRINT_USER_DISABLED_REASON)
    expect(pills.filter((p) => p.disabled)).toHaveLength(1)
  })

  it("never include Coaching — it is the tile, not a pill", () => {
    expect(CAREERS_JOBS_PILL_ROUTES).not.toContain(ROUTES.JOB_FIT.COACH)
  })
})

/** The matched chain for a path in the real route table. */
function chain(path: string) {
  const match = matchRoutes(routes, path)
  expect(match).not.toBeNull()
  return match ?? []
}

function verticalOf(el: unknown): string | undefined {
  const props = (el as ReactElement<{ vertical?: string }> | undefined)?.props
  return props?.vertical
}

describe("every pill resolves inside its vertical's shell in the real route table", () => {
  it("covers all eleven pills (a walk over nothing proves nothing)", () => {
    expect(discoveryPills().length + careersJobsPills("user").length).toBe(11)
    expect(PLAN_DISCOVERY.length + PLAN_CAREERS_JOBS.length).toBe(11)
  })

  it.each(PLAN_DISCOVERY)("%s → %s goes through VerticalShell('career-discovery') and DiscoveryShell", (_label, to) => {
    const m = chain(to)
    const leaf = m[m.length - 1].route
    expect(`/vertical/career-discovery/${leaf.path}`).toBe(to)
    const parent = m.find((r) => r.route.path === "/vertical/career-discovery")
    expect(verticalOf(parent?.route.element)).toBe("career-discovery")
    // The leaf's parent is DiscoveryShell's pathless layout — the Gate holding
    // the server switch and the 13+ floor. "exercise" is the one sibling
    // outside it, and it is not a pill.
    const shell = m[m.length - 2].route
    expect(shell.path).toBeUndefined()
    expect(shell.children?.some((c) => c.path === "journey")).toBe(true)
  })

  it.each(PLAN_CAREERS_JOBS)("%s → %s goes through the Job Fit vertical layout", (_label, to) => {
    const m = chain(to)
    const leaf = m[m.length - 1].route
    expect(`/vertical/job-fit/${leaf.path}`).toBe(to)
    expect(m.some((r) => r.route.path === "/vertical/job-fit")).toBe(true)
  })

  it("the Coaching tile's full-page link resolves to the coach page in the vertical", () => {
    const m = chain(ROUTES.JOB_FIT.COACH)
    expect(m[m.length - 1].route.path).toBe("coach")
    expect(m.some((r) => r.route.path === "/vertical/job-fit")).toBe(true)
  })
})

describe("the page's own route", () => {
  it("is ROUTES.MY_ROADMAP, carries no role prefix and resolves in the table", () => {
    expect(ROUTES.MY_ROADMAP).toBe("/my/roadmap")
    const m = chain(ROUTES.MY_ROADMAP)
    expect(m[m.length - 1].route.path).toBe("/my/roadmap")
  })
})

describe("groupState", () => {
  it("is open on access, loading while unknown, locked only on a settled no", () => {
    expect(groupState({ hasAccess: true, isLoading: false })).toBe("open")
    expect(groupState({ hasAccess: true, isLoading: true })).toBe("open")
    expect(groupState({ hasAccess: false, isLoading: true })).toBe("loading")
    expect(groupState({ hasAccess: false, isLoading: false })).toBe("locked")
  })
})
