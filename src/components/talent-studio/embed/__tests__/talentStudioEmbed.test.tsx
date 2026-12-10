/**
 * @jest-environment jsdom
 *
 * FE-TALENT — Role Blueprints creation and Careers, Jobs & Salary embedded in Talent Studio.
 *
 * Pinned: (1) the rebase table, including that an address with no embedded form
 * is NOT rewritten; (2) the boundary really rebases Link hrefs, link clicks and
 * navigate(); (3) the gates (job_fit_v2 and the vertical entitlement) and the
 * honest states; (4) the tabs; (5) the vertical routes still resolve.
 */
import { act, fireEvent, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Link, MemoryRouter, Route, Routes, matchRoutes, useLocation, useNavigate } from "react-router-dom"
import type { ReactNode } from "react"
import { ROUTES } from "@/constants/routes"

type Mode = "loading" | "error" | "false" | "true"
let mockMode: Mode = "true"
jest.mock("@/services/job-fit/savedJobs.service", () => ({
  getSavedJobsEnabled: () => {
    if (mockMode === "loading") return new Promise<boolean>(() => {})
    if (mockMode === "error") return Promise.reject(new Error("status unreadable"))
    return Promise.resolve(mockMode === "true")
  },
  getSavedJobs: () => Promise.resolve([]),
  saveJob: jest.fn(),
  removeSavedJob: jest.fn(),
}))
let mockEntitled: string[] | undefined = ["job-blueprint", "job-fit"]
jest.mock("@/verticals/core/useEnabledVerticals", () => ({
  useEnabledVerticals: () => ({ data: mockEntitled, isLoading: mockEntitled === undefined }),
}))
jest.mock("@/layouts/WorkspaceLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div data-testid="workspace-chrome">{children}</div>,
}))
jest.mock("@/layouts/SuperAdminLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div data-testid="admin-chrome">{children}</div>,
}))

import { EMBED_REBASE_RULES, rebasePathname, rebaseTo } from "../embedRebase"
import TalentStudioEmbedBoundary from "../TalentStudioEmbedBoundary"
import TalentStudioEmbedTabs from "../TalentStudioEmbedTabs"
import TalentStudioEmbedPage from "@/pages/talent-studio/TalentStudioEmbedPage"
import { routes } from "@/routes"

const BASE = "/manager/talent-studio"

async function renderAt(ui: ReactNode, path: string, mode: Mode = "true") {
  mockMode = mode
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (mode !== "loading") {
    const { getSavedJobsEnabled } = jest.requireMock("@/services/job-fit/savedJobs.service")
    await client.prefetchQuery({ queryKey: ["saved-jobs", "enabled"], queryFn: getSavedJobsEnabled }).catch(() => {})
  }
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
  await act(async () => {})
  return view
}

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
const where = () => screen.getByTestId("where").textContent

beforeEach(() => {
  mockMode = "true"
  mockEntitled = ["job-blueprint", "job-fit"]
})

describe("rebase table", () => {
  it.each([
    ["/vertical/job-blueprint/authoring", `${BASE}/job-blueprint`],
    ["/vertical/job-blueprint/dna/abc", `${BASE}/job-blueprint/dna/abc`],
    ["/vertical/job-fit/home", `${BASE}/careers-jobs`],
    ["/vertical/job-fit/matches", `${BASE}/careers-jobs`],
    ["/vertical/job-fit/gaps", `${BASE}/careers-jobs`],
    ["/vertical/job-fit/fit/j1", `${BASE}/careers-jobs/fit/j1`],
    ["/vertical/job-fit/pathway", `${BASE}/careers-jobs/pathway`],
  ])("%s stays in Talent Studio", (from, to) => {
    expect(rebasePathname(from, BASE)).toBe(to)
  })

  it("keeps search and hash, for a string and for a path object", () => {
    expect(rebaseTo("/vertical/job-fit/pathway?from=j1#x", BASE)).toBe(`${BASE}/careers-jobs/pathway?from=j1#x`)
    expect(rebaseTo({ pathname: "/vertical/job-fit/pathway", search: "?from=j1" }, BASE)).toEqual({
      pathname: `${BASE}/careers-jobs/pathway`,
      search: "?from=j1",
    })
  })

  it.each([
    ROUTES.JOB_DNA.DASHBOARD,
    ROUTES.JOB_DNA.CANDIDATES,
    ROUTES.CAREER_DISCOVERY.JOURNEY,
    ROUTES.CAREER_DISCOVERY.EDUCATION,
    ROUTES.JOB_FIT.PROFILE,
    "/manager/job-blueprint",
    "/home",
  ])("%s has no embedded form and is left alone", (p) => {
    expect(rebasePathname(p, BASE)).toBe(p)
  })

  it("declares exactly the destinations the embed routes serve", () => {
    // FE-TS-CJ-SUB: +3 (Blueprint a role, Fit a JD, Coaching).
    expect(EMBED_REBASE_RULES).toHaveLength(8)
  })
})

describe("TalentStudioEmbedBoundary", () => {
  function Probe() {
    const navigate = useNavigate()
    return (
      <>
        <Link to={ROUTES.JOB_FIT.detail("j9")}>fit</Link>
        <Link to={ROUTES.CAREER_DISCOVERY.JOURNEY}>journey</Link>
        <button onClick={() => navigate(ROUTES.JOB_DNA.dnaDetail("new1"))}>created</button>
      </>
    )
  }
  const ui = (
    <TalentStudioEmbedBoundary base={BASE}>
      <Probe />
      <Where />
    </TalentStudioEmbedBoundary>
  )

  it("rebases the href, the click and navigate(); leaves an unembeddable link to leave", async () => {
    await renderAt(ui, `${BASE}/careers-jobs`)
    expect(screen.getByRole("link", { name: "fit" }).getAttribute("href")).toBe(`${BASE}/careers-jobs/fit/j9`)
    expect(screen.getByRole("link", { name: "journey" }).getAttribute("href")).toBe(ROUTES.CAREER_DISCOVERY.JOURNEY)
    fireEvent.click(screen.getByRole("link", { name: "fit" }))
    expect(where()).toBe(`${BASE}/careers-jobs/fit/j9`)
    fireEvent.click(screen.getByRole("button", { name: "created" }))
    expect(where()).toBe(`${BASE}/job-blueprint/dna/new1`)
  })

  it("outside the boundary the same links go to the vertical (control)", async () => {
    await renderAt(<><Probe /><Where /></>, `${BASE}/careers-jobs`)
    expect(screen.getByRole("link", { name: "fit" }).getAttribute("href")).toBe("/vertical/job-fit/fit/j9")
  })
})

describe("TalentStudioEmbedPage gates", () => {
  const page = (role: "manager" | "practitioner" | "super-admin", panel: "blueprint" | "careers") => (
    <Routes>
      <Route
        path={`/${role}/talent-studio/${panel === "blueprint" ? "job-blueprint" : "careers-jobs"}`}
        element={
          <TalentStudioEmbedPage role={role} panel={panel}>
            <div>hosted page</div>
          </TalentStudioEmbedPage>
        }
      />
      <Route path="*" element={<Where />} />
    </Routes>
  )

  it.each(["manager", "practitioner", "super-admin"] as const)("%s, entitled, switch on: hosted page and tabs under talent-studio", async (role) => {
    await renderAt(page(role, "careers"), `/${role}/talent-studio/careers-jobs`)
    expect(screen.getByText("hosted page")).toBeTruthy()
    expect(screen.getByTestId(role === "super-admin" ? "admin-chrome" : "workspace-chrome")).toBeTruthy()
    const nav = screen.getByRole("navigation", { name: "Talent Studio panels" })
    const hrefs = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"))
    expect(hrefs).toEqual([
      `/${role}/talent-studio`,
      `/${role}/talent-studio/job-blueprint`,
      `/${role}/talent-studio/careers-jobs`,
    ])
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("Careers, Jobs & Salary")
  })

  it("job_fit_v2 off or unreadable: nothing hosted, sent to the Overview", async () => {
    for (const mode of ["false", "error"] as const) {
      const { unmount } = await renderAt(page("manager", "blueprint"), `/manager/talent-studio/job-blueprint`, mode)
      await screen.findByTestId("where") // an errored read settles a tick after mount
      expect(screen.queryByText("hosted page")).toBeNull()
      expect(where()).toBe("/manager/talent-studio")
      unmount()
    }
  })

  it("job_fit_v2 still loading: not the hosted page, and not a redirect either", async () => {
    await renderAt(page("manager", "blueprint"), `/manager/talent-studio/job-blueprint`, "loading")
    expect(screen.queryByText("hosted page")).toBeNull()
    expect(screen.queryByTestId("where")).toBeNull()
  })

  it("not entitled to the vertical the panel needs: same redirect as the vertical shell (/home)", async () => {
    mockEntitled = ["job-blueprint"]
    await renderAt(page("manager", "careers"), `/manager/talent-studio/careers-jobs`)
    expect(screen.queryByText("hosted page")).toBeNull()
    expect(where()).toBe("/home")
  })

  it("entitled to one vertical only: that panel works, the other tab is absent", async () => {
    mockEntitled = ["job-blueprint"]
    await renderAt(page("manager", "blueprint"), `/manager/talent-studio/job-blueprint`)
    expect(screen.getByText("hosted page")).toBeTruthy()
    const names = Array.from(screen.getByRole("navigation", { name: "Talent Studio panels" }).querySelectorAll("a")).map((a) => a.textContent)
    expect(names).toEqual(["Overview", "Role Blueprints"])
  })
})

describe("TalentStudioEmbedTabs on the Overview", () => {
  // FE-TS-MENU (Bill, 2026-12-01: "Remove the Career and Jobs link from the Overview page"):
  // Careers, Jobs & Salary is reached from the menu, so the Overview's strip carries
  // Overview and Role Blueprints only. Mutation: drop the `active !== undefined`
  // filter in TalentStudioEmbedTabs and this goes red.
  it("shows Overview and Role Blueprints, none open, and NO Careers, Jobs & Salary link, for an entitled viewer with the switch on", async () => {
    await renderAt(<TalentStudioEmbedTabs role="practitioner" />, "/practitioner/talent-studio")
    const nav = screen.getByRole("navigation", { name: "Talent Studio panels" })
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("Overview")
    const links = Array.from(nav.querySelectorAll("a")).map((a) => [a.textContent, a.getAttribute("href")])
    expect(links).toEqual([
      ["Overview", "/practitioner/talent-studio"],
      ["Role Blueprints", "/practitioner/talent-studio/job-blueprint"],
    ])
    expect(nav.querySelector('a[href$="/careers-jobs"]')).toBeNull()
  })

  it("entitled to job-fit only: the Overview has no strip at all (its one extra tab is the removed link)", async () => {
    mockEntitled = ["job-fit"]
    await renderAt(<TalentStudioEmbedTabs role="manager" />, "/manager/talent-studio")
    expect(screen.queryByRole("navigation")).toBeNull()
  })

  it.each(["false", "error", "loading"] as const)("renders nothing when the switch reads %s", async (mode) => {
    await renderAt(<TalentStudioEmbedTabs role="manager" />, "/manager/talent-studio", mode)
    expect(screen.queryByRole("navigation")).toBeNull()
  })

  it("renders nothing when entitled to neither vertical", async () => {
    mockEntitled = []
    await renderAt(<TalentStudioEmbedTabs role="manager" />, "/manager/talent-studio")
    expect(screen.queryByRole("navigation")).toBeNull()
  })
})

describe("routes", () => {
  it.each([
    "/vertical/job-blueprint",
    "/vertical/job-blueprint/authoring",
    "/vertical/job-blueprint/dna/x",
    "/vertical/job-fit",
    "/vertical/job-fit/home",
    "/vertical/job-fit/fit/x",
    "/vertical/job-fit/pathway",
    "/manager/job-blueprint",
    "/practitioner/job-blueprint",
    "/manager/talent-studio",
    "/practitioner/talent-studio",
    "/super-admin/talent-studio",
  ])("existing route %s still resolves", (p) => {
    expect(matchRoutes(routes, p)).not.toBeNull()
  })

  it.each(["super-admin", "manager", "practitioner"])("%s has all five embedded routes", (role) => {
    for (const tail of ["job-blueprint", "job-blueprint/dna/x", "careers-jobs", "careers-jobs/fit/x", "careers-jobs/pathway"]) {
      expect(matchRoutes(routes, `/${role}/talent-studio/${tail}`)).not.toBeNull()
    }
  })
})
