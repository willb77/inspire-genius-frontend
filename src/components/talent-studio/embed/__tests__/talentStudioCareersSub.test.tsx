/**
 * @jest-environment jsdom
 *
 * FE-TS-CJ-SUB — Pathway, Blueprint a role, Fit a JD and Coaching, embedded IN
 * Talent Studio under Careers, Jobs & Salary.
 *
 * The three new routes are taken from the REAL route table (`routes`), so a
 * route that is removed, mis-pathed or hosting the wrong component fails here.
 * Only the page bodies are stubbed (each stub has its own text and one link and
 * one navigate() to the vertical address, the way the real page does).
 *
 * Pinned: (a) each route renders its own page inside the Talent Studio chrome and
 * strip, for every role; (b) a link/click/navigate() inside each page lands on
 * the talent-studio prefix, never /vertical/job-fit/...; the three pages reach
 * each other and Pathway in place; (c) the gates (switch off / no entitlement).
 */
import { act, fireEvent, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Link, MemoryRouter, Routes, Route, matchRoutes, useLocation, useNavigate } from "react-router-dom"
import type { ReactNode } from "react"
import { ROUTES } from "@/constants/routes"

let mockOn = true
jest.mock("@/services/job-fit/savedJobs.service", () => ({
  getSavedJobsEnabled: () => Promise.resolve(mockOn),
  getSavedJobs: () => Promise.resolve([]),
  saveJob: jest.fn(),
  removeSavedJob: jest.fn(),
}))
let mockEntitled: string[] = ["job-blueprint", "job-fit"]
jest.mock("@/verticals/core/useEnabledVerticals", () => ({
  useEnabledVerticals: () => ({ data: mockEntitled, isLoading: false }),
}))
jest.mock("@/layouts/WorkspaceLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div data-testid="workspace-chrome">{children}</div>,
}))
jest.mock("@/layouts/SuperAdminLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div data-testid="admin-chrome">{children}</div>,
}))

function Loc() {
  return <span data-testid="loc">{useLocation().pathname}</span>
}
jest.mock("@/pages/job-fit/BlueprintStudioPage", () => ({
  __esModule: true,
  default: function BlueprintStub() {
    const navigate = useNavigate()
    return (
      <div>
        <h1>STUB Blueprint a role page</h1>
        <Loc />
        <Link to={ROUTES.JOB_FIT.PATHWAY}>to pathway</Link>
        <button onClick={() => navigate(ROUTES.JOB_FIT.MATCHES)}>to matches</button>
        <button onClick={() => navigate(ROUTES.JOB_FIT.GAPS)}>to gaps</button>
      </div>
    )
  },
}))
jest.mock("@/pages/job-fit/TargetPreviewPage", () => ({
  __esModule: true,
  default: function TargetStub() {
    return (
      <div>
        <h1>STUB Fit a JD page</h1>
        <Loc />
        <Link to={ROUTES.JOB_FIT.COACH}>to coaching</Link>
        <Link to={ROUTES.JOB_FIT.detail("j7")}>to a fit</Link>
      </div>
    )
  },
}))
jest.mock("@/pages/job-fit/CoachPage", () => ({
  __esModule: true,
  default: function CoachStub() {
    const navigate = useNavigate()
    return (
      <div>
        <h1>STUB Coaching page</h1>
        <Loc />
        <Link to={ROUTES.JOB_FIT.BLUEPRINT}>to blueprint</Link>
        <Link to={ROUTES.JOB_FIT.TARGET}>to target</Link>
        <button onClick={() => navigate(ROUTES.JOB_FIT.MATCHES)}>to matches</button>
        <Link to={ROUTES.MERIDIAN_CHAT}>to chat</Link>
      </div>
    )
  },
}))

import { rebasePathname, CAREERS_SUB_SEGMENT } from "../embedRebase"
import { routes } from "@/routes"

const ROLES = ["manager", "practitioner", "super-admin"] as const
const PAGES = [
  ["blueprint", "STUB Blueprint a role page"],
  ["target", "STUB Fit a JD page"],
  ["coach", "STUB Coaching page"],
] as const

/** Render the element of the REAL route that matches `path`. */
async function renderRoute(path: string) {
  const match = matchRoutes(routes, path)
  if (!match) throw new Error(`no route for ${path}`)
  const leaf = match[match.length - 1].route
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { getSavedJobsEnabled } = jest.requireMock("@/services/job-fit/savedJobs.service")
  await client.prefetchQuery({ queryKey: ["saved-jobs", "enabled"], queryFn: getSavedJobsEnabled })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={leaf.path} element={leaf.element} />
          <Route path="*" element={<Loc />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await act(async () => {})
  return view
}
const loc = () => screen.getByTestId("loc").textContent

beforeEach(() => {
  mockOn = true
  mockEntitled = ["job-blueprint", "job-fit"]
})

describe("FE-TS-CJ-SUB routes: each page renders inside Talent Studio", () => {
  it.each(ROLES.flatMap((r) => PAGES.map(([seg, text]) => [r, seg, text] as const)))(
    "%s: /careers-jobs/%s renders its own page inside the Talent Studio chrome and strip",
    async (role, seg, text) => {
      await renderRoute(`/${role}/talent-studio/careers-jobs/${seg}`)
      expect(await screen.findByText(text)).toBeTruthy()
      // The other two stubs are NOT shown: the route hosts the right component.
      for (const [, other] of PAGES) if (other !== text) expect(screen.queryByText(other)).toBeNull()
      expect(screen.getByTestId(role === "super-admin" ? "admin-chrome" : "workspace-chrome")).toBeTruthy()
      const nav = screen.getByRole("navigation", { name: "Talent Studio panels" })
      const hrefs = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"))
      expect(hrefs).toEqual([
        `/${role}/talent-studio`,
        `/${role}/talent-studio/job-blueprint`,
        `/${role}/talent-studio/careers-jobs`,
      ])
      // Same strip as the Careers, Jobs & Salary page, with that tab open.
      expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("Careers, Jobs & Salary")
      expect(loc()).toBe(`/${role}/talent-studio/careers-jobs/${seg}`)
    },
  )

  it("the segments are the ones the menu rows and rebase rules use", () => {
    expect(CAREERS_SUB_SEGMENT).toEqual({ pathway: "pathway", blueprint: "blueprint", target: "target", coach: "coach" })
  })

  it("the vertical's own routes are unchanged (control)", () => {
    for (const p of [ROUTES.JOB_FIT.BLUEPRINT, ROUTES.JOB_FIT.TARGET, ROUTES.JOB_FIT.COACH, ROUTES.JOB_FIT.PATHWAY]) {
      expect(matchRoutes(routes, p)).not.toBeNull()
    }
  })
})

describe("FE-TS-CJ-SUB rebase keeps clicks in place", () => {
  it.each(ROLES)("%s: the three vertical addresses rebase onto the role's talent-studio prefix", (role) => {
    const base = `/${role}/talent-studio`
    expect(rebasePathname(ROUTES.JOB_FIT.BLUEPRINT, base)).toBe(`${base}/careers-jobs/blueprint`)
    expect(rebasePathname(ROUTES.JOB_FIT.TARGET, base)).toBe(`${base}/careers-jobs/target`)
    expect(rebasePathname(ROUTES.JOB_FIT.COACH, base)).toBe(`${base}/careers-jobs/coach`)
    expect(rebasePathname(`${ROUTES.JOB_FIT.COACH}/`, base)).toBe(`${base}/careers-jobs/coach`)
    // Not swallowed by a broader rule, and a lookalike is left alone.
    expect(rebasePathname("/vertical/job-fit/coachX", base)).toBe("/vertical/job-fit/coachX")
    expect(rebasePathname("/vertical/job-fit/target/extra", base)).toBe("/vertical/job-fit/target/extra")
  })

  it("Blueprint a role: a link and navigate() land under talent-studio, not /vertical/job-fit", async () => {
    await renderRoute("/manager/talent-studio/careers-jobs/blueprint")
    expect(screen.getByRole("link", { name: "to pathway" }).getAttribute("href")).toBe(
      "/manager/talent-studio/careers-jobs/pathway",
    )
    fireEvent.click(screen.getByRole("button", { name: "to matches" }))
    expect(loc()).toBe("/manager/talent-studio/careers-jobs")
  })

  it("Blueprint a role: Growth areas also stays in Talent Studio", async () => {
    await renderRoute("/practitioner/talent-studio/careers-jobs/blueprint")
    fireEvent.click(screen.getByRole("button", { name: "to gaps" }))
    expect(loc()).toBe("/practitioner/talent-studio/careers-jobs")
  })

  it("Fit a JD: links to Coaching and to a fit stay in place", async () => {
    await renderRoute("/super-admin/talent-studio/careers-jobs/target")
    expect(screen.getByRole("link", { name: "to coaching" }).getAttribute("href")).toBe(
      "/super-admin/talent-studio/careers-jobs/coach",
    )
    expect(screen.getByRole("link", { name: "to a fit" }).getAttribute("href")).toBe(
      "/super-admin/talent-studio/careers-jobs/fit/j7",
    )
    fireEvent.click(screen.getByRole("link", { name: "to coaching" }))
    // (this harness mounts one route, so assert the location, not the next page)
    expect(loc()).toBe("/super-admin/talent-studio/careers-jobs/coach")
  })

  it("Coaching: links to Blueprint a role and Fit a JD and navigate() stay in place; the chat link still leaves (intended)", async () => {
    await renderRoute("/manager/talent-studio/careers-jobs/coach")
    expect(screen.getByRole("link", { name: "to blueprint" }).getAttribute("href")).toBe(
      "/manager/talent-studio/careers-jobs/blueprint",
    )
    expect(screen.getByRole("link", { name: "to target" }).getAttribute("href")).toBe(
      "/manager/talent-studio/careers-jobs/target",
    )
    fireEvent.click(screen.getByRole("button", { name: "to matches" }))
    expect(loc()).toBe("/manager/talent-studio/careers-jobs")
    // Meridian chat has no embedded form, so it leaves exactly as it does today.
    await renderRoute("/manager/talent-studio/careers-jobs/coach")
    expect(screen.getAllByRole("link", { name: "to chat" })[0].getAttribute("href")).toBe(ROUTES.MERIDIAN_CHAT)
  })
})

describe("FE-TS-CJ-SUB gates", () => {
  it.each(ROLES)("%s: switch off sends the three pages to the Talent Studio Overview, nothing hosted", async (role) => {
    mockOn = false
    for (const [seg, text] of PAGES) {
      const { unmount } = await renderRoute(`/${role}/talent-studio/careers-jobs/${seg}`)
      expect(screen.queryByText(text)).toBeNull()
      expect(loc()).toBe(`/${role}/talent-studio`)
      unmount()
    }
  })

  it.each(ROLES)("%s: no job-fit entitlement sends the three pages to /home, nothing hosted", async (role) => {
    mockEntitled = ["job-blueprint"]
    for (const [seg, text] of PAGES) {
      const { unmount } = await renderRoute(`/${role}/talent-studio/careers-jobs/${seg}`)
      expect(screen.queryByText(text)).toBeNull()
      expect(loc()).toBe("/home")
      unmount()
    }
  })
})
