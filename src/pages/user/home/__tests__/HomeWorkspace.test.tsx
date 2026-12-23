/**
 * HOME-5 — the Workspace Home, rendered for real against a recording API.
 *
 * Pinned:
 * - what is there: the five profile pills (with HOME-1's green states, moved
 *   here from the HomeV2 suite), the Studio pill row ABOVE the tabs, the
 *   Behavioral Profile from the Studio's own `BehavioralProfilePanel`, and the
 *   self-scoped Meridian tile as the rail;
 * - what is not: the About-you strip, the Welcome tile and its "last visit"
 *   list, and the Studio header's coach actions ("Open Goals and ask Meridian
 *   about this person", Back to roster, Share, Refresh);
 * - every growth-service request the three tabs make is a `/v1/growth/me/*`
 *   route (or the between-session-tasks switch read) — never `/members/…`.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

// ── A recording API in place of agentApi / getApi ──────────────────────────
const requests: string[] = []
const PRISM = {
  hasData: true,
  dimensions: [
    { key: "innovating", label: "Innovating", score: 70 },
    { key: "analysing", label: "Analysing", score: 55 },
  ],
}
let mockReadingLevel: unknown = null
function respond(url: string) {
  if (url.endsWith("/me/prism")) return PRISM
  if (url.endsWith("/me/reading-level")) return mockReadingLevel
  return null
}
const fakeApi = {
  get: jest.fn((url: string) => {
    requests.push(`GET ${url}`)
    return Promise.resolve({ data: { data: respond(url) } })
  }),
  post: jest.fn((url: string) => {
    requests.push(`POST ${url}`)
    return Promise.resolve({ data: { data: null } })
  }),
  patch: jest.fn((url: string) => {
    requests.push(`PATCH ${url}`)
    return Promise.resolve({ data: { data: null } })
  }),
}
jest.mock("@/lib/agentApi", () => ({
  getApi: () => fakeApi,
  agentApi: fakeApi,
  useAgentEngine: () => true,
}))

jest.mock("@/layouts/UserLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { fullName: "Ada Lovelace", role: "user", token: "tok" } }),
}))

// ── ProfilePills' reads (as the HOME-1 suite stubbed them) ─────────────────
let mockLatestPrism: { file_name: string; has_scores: boolean } | undefined = {
  file_name: "prism.csv",
  has_scores: true,
}
jest.mock("@/hooks/documents/useLatestPrism", () => ({
  useLatestPrism: () => ({
    data: mockLatestPrism,
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  }),
}))
jest.mock("@/hooks/profile/useProfile", () => ({
  useMyProfile: () => ({ data: { personal_docs: ["resume"] }, isLoading: false, isError: false, refetch: jest.fn() }),
  profileKeys: { me: () => ["profile", "me"] },
}))
jest.mock("@/hooks/prism/usePrismReportDownload", () => ({
  useMyPrismReport: () => ({ data: undefined }),
  useMyPrismReportDownloadUrl: () => ({ mutateAsync: jest.fn() }),
}))
jest.mock("@/hooks/documents/useProfileMaterial", () => ({
  useProfileMaterial: () => ({ data: [], isLoading: false }),
}))
jest.mock("@/components/prism/ReplacePrismDataButton", () => ({ ReplacePrismDataDialog: () => null }))

// ── The tile's transport and gates ─────────────────────────────────────────
jest.mock("@/hooks/agents/useMeridianChat", () => ({
  useMeridianChat: () => ({ send: jest.fn(), clearError: jest.fn(), isProcessing: false, partial: "", error: null }),
}))
jest.mock("@/hooks/agents/useAgentConversation", () => ({
  useAgentConversation: () => ({ data: undefined, isLoading: false, isError: false }),
}))
jest.mock("@/components/user/chat/AssistantMarkdown", () => ({
  __esModule: true,
  default: ({ text }: { text: string }) => <div>{text}</div>,
}))
jest.mock("@/hooks/useMinorConsent", () => ({ useMinorConsentStatus: () => ({ data: undefined }) }))
jest.mock("@/verticals/core", () => ({
  useVerticalAccess: () => ({ hasAccess: true, isLoading: false }),
  useEnabledVerticals: () => ({ data: ["lumen"], isLoading: false }),
  getVertical: () => undefined,
}))
jest.mock("@/components/layout/useVerticalLauncher", () => ({
  isVerticalForceDisabled: () => false,
  useWorkspaceVerticalItems: () => [],
}))

import HomeWorkspace from "@/pages/user/home/HomeWorkspace"

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <HomeWorkspace />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockLatestPrism = { file_name: "prism.csv", has_scores: true }
  mockReadingLevel = null
  requests.length = 0
  jest.clearAllMocks()
})

describe("HomeWorkspace — what is on the page", () => {
  it("header → pills → [Studio pills above the tabs | Meridian rail]", async () => {
    renderPage()
    const header = screen.getByTestId("home-workspace-header")
    const pills = screen.getByTestId("profile-pills")
    const studios = screen.getByTestId("home-studio-pills")
    const tabs = screen.getByRole("tablist")
    const rail = screen.getByTestId("meridian-rail")
    const follows = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(header, pills)).toBe(true)
    expect(follows(pills, studios)).toBe(true)
    expect(follows(studios, tabs)).toBe(true)
    expect(within(rail).getByTestId("home-meridian-tile")).toBeInTheDocument()
    expect(header).toHaveTextContent("Welcome Ada")
    // Videos survive the Welcome tile's removal.
    expect(within(header).getByTestId("home-workspace-videos")).toBeInTheDocument()
    await screen.findByTestId("self-behavioral-profile")
  })

  it("the profile pills keep HOME-1's green states, from the same reads", async () => {
    renderPage()
    expect(screen.getByTestId("profile-pill-report")).toHaveAttribute("data-state", "present")
    expect(screen.getByTestId("profile-pill-scores")).toHaveAttribute("data-state", "present")
    expect(screen.getByTestId("profile-pill-resume")).toHaveAttribute("data-state", "present")
    expect(screen.getByTestId("profile-pill-bio")).toHaveAttribute("data-state", "absent")
    await screen.findByTestId("self-behavioral-profile")
  })

  it("the Behavioral Profile is the Studio's BehavioralProfilePanel, drawn from /me/prism", async () => {
    renderPage()
    const panel = await screen.findByTestId("self-behavioral-profile")
    expect(within(panel).getByTestId("prism-radar")).toBeInTheDocument()
    expect(requests).toContain("GET /v1/growth/me/prism")
  })

  it("has no About-you strip, no Welcome tile, and none of the Studio's coach actions", async () => {
    renderPage()
    await screen.findByTestId("self-behavioral-profile")
    expect(screen.queryByTestId("home-about-you-panel")).toBeNull()
    expect(screen.queryByText("Here's what's in your profile")).toBeNull()
    expect(screen.queryByText("Here's your last visit work")).toBeNull()
    expect(screen.queryByTestId("homev2-last-actions")).toBeNull()
    expect(screen.queryByTestId("homev2-quick-actions")).toBeNull()
    expect(screen.queryByText("Open Goals and ask Meridian about this person")).toBeNull()
    expect(screen.queryByText("Back to roster")).toBeNull()
    expect(screen.queryByRole("button", { name: /share/i })).toBeNull()
    expect(screen.queryByRole("button", { name: /refresh/i })).toBeNull()
  })

  it("offers exactly the three self groups", () => {
    renderPage()
    const names = within(screen.getByRole("tablist"))
      .getAllByRole("tab")
      .map((t) => t.textContent)
    expect(names).toEqual(["Profile", "Goals & Roadmap", "Gaps & Learning"])
  })
})

describe("HomeWorkspace — D-15 reading level beside the Behavioral Profile heading", () => {
  it("switch off: the heading row holds only the heading", async () => {
    mockReadingLevel = { level: 2, enabled: false }
    renderPage()
    await screen.findByTestId("self-behavioral-profile")
    await waitFor(() => expect(requests).toContain("GET /v1/agents/me/reading-level"))
    await act(async () => {})
    expect(screen.queryByTestId("reading-level-inline")).toBeNull()
    expect(screen.queryByRole("slider")).toBeNull()
  })

  it("switch on: the slider shares the heading's row, on the profile tab only", async () => {
    mockReadingLevel = { level: 2, enabled: true }
    renderPage()
    const inline = await screen.findByTestId("reading-level-inline")
    const heading = screen.getByRole("heading", { name: "Behavioral Profile" })
    expect(inline.parentElement).toBe(heading.parentElement)
    expect(within(inline).getByTestId("reading-level-current")).toHaveTextContent("Grade 9")

    fireEvent.mouseDown(screen.getByTestId("home-workspace-tab-gaps-learning"))
    fireEvent.click(screen.getByTestId("home-workspace-tab-gaps-learning"))
    await waitFor(() => expect(screen.queryByTestId("reading-level-inline")).toBeNull())
  })
})

describe("HomeWorkspace — every tab reads /me/* only", () => {
  it("opening each group requests nothing member-scoped", async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByTestId("self-behavioral-profile")
    await user.click(screen.getByTestId("home-workspace-tab-goals-roadmap"))
    await screen.findByTestId("home-workspace-group-goals-roadmap")
    await act(async () => {
      await Promise.resolve()
    })
    await user.click(screen.getByTestId("home-workspace-tab-gaps-learning"))
    await screen.findByTestId("home-workspace-group-gaps-learning")
    await act(async () => {
      await Promise.resolve()
    })

    const growth = requests.filter((r) => r.includes("/v1/growth/"))
    // Positive control: each group's own reads actually happened.
    for (const want of [
      "GET /v1/growth/me/prism",
      "GET /v1/growth/me/profile",
      "GET /v1/growth/me/milestones",
      "GET /v1/growth/me/goal-reviews",
      "GET /v1/growth/me/gaps",
      "GET /v1/growth/me/learning-items",
    ]) {
      expect(growth).toContain(want)
    }
    const offenders = growth.filter(
      (r) => !/ \/v1\/growth\/me\//.test(r) && !r.endsWith("/v1/growth/switches/between-session-tasks"),
    )
    expect(offenders).toEqual([])
    expect(requests.some((r) => r.includes("/members/") || r.includes("/dossier"))).toBe(false)
  })

  it("a tab switch does not unmount the rail or the pills", async () => {
    renderPage()
    await screen.findByTestId("self-behavioral-profile")
    fireEvent.mouseDown(screen.getByTestId("home-workspace-tab-gaps-learning"))
    expect(screen.getByTestId("home-meridian-tile")).toBeInTheDocument()
    expect(screen.getByTestId("profile-pills")).toBeInTheDocument()
    expect(screen.getByTestId("home-studio-pills")).toBeInTheDocument()
  })
})

describe("HomeWorkspace — HS-1 one greeting tile", () => {
  it("greeting, PRISM + profile pills and the Studio feature row share ONE tile", async () => {
    renderPage()
    const tile = screen.getByTestId("home-workspace-header")
    expect(tile).toHaveTextContent("Welcome Ada")
    expect(within(tile).getByTestId("profile-pills")).toBeInTheDocument()
    expect(within(tile).getByTestId("home-studio-pills")).toHaveAttribute("data-variant", "row")
    for (const id of ["survey", "report", "scores", "resume", "bio"]) {
      expect(within(tile).getByTestId(`profile-pill-${id}`)).toBeInTheDocument()
    }
    // The tabs and the tile row stay outside the greeting tile.
    expect(tile.contains(screen.getByRole("tablist"))).toBe(false)
    expect(tile.contains(screen.getByTestId("home-workspace-tile-row"))).toBe(false)
    await screen.findByTestId("self-behavioral-profile")
  })

  it("with a PRISM report: report and scores pills are done and scores carry the menu", async () => {
    renderPage()
    const tile = screen.getByTestId("home-workspace-header")
    expect(within(tile).getByTestId("profile-pill-report")).toHaveAttribute("data-state", "present")
    expect(within(tile).getByTestId("profile-pill-scores-menu")).toBeInTheDocument()
    await screen.findByTestId("self-behavioral-profile")
  })

  it("without a PRISM report: report and scores pills are todo and have no menu", async () => {
    mockLatestPrism = undefined
    renderPage()
    const tile = screen.getByTestId("home-workspace-header")
    expect(within(tile).getByTestId("profile-pill-report")).toHaveAttribute("data-state", "absent")
    expect(within(tile).getByTestId("profile-pill-scores")).toHaveAttribute("data-state", "absent")
    expect(within(tile).queryByTestId("profile-pill-report-menu")).toBeNull()
    expect(within(tile).queryByTestId("profile-pill-scores-menu")).toBeNull()
    await screen.findByTestId("self-behavioral-profile")
  })
})

describe("HomeWorkspace — HOME-8 layout", () => {
  const follows = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  beforeEach(() => {
    window.localStorage.clear()
  })

  it("Studio pills are one full-width row outside the tile row, before the tabs", async () => {
    renderPage()
    const studios = screen.getByTestId("home-studio-pills")
    const row = screen.getByTestId("home-workspace-tile-row")
    expect(studios).toHaveAttribute("data-variant", "row")
    // HOME-8b: the row's labels must not size the page (contain + scroll), and
    // no pill may shrink or truncate below its full label.
    expect(studios.className).toContain("lg:[contain:inline-size]")
    expect(studios.className).toContain("lg:overflow-x-auto")
    for (const pill of within(studios).getAllByTestId(/^home-studio-pill-/)) {
      expect(pill.className).not.toMatch(/min-w-0|truncate/)
      expect(pill.innerHTML).not.toContain("truncate")
    }
    expect(row.contains(studios)).toBe(false)
    expect(screen.getByTestId("home-workspace-left-tile").contains(studios)).toBe(false)
    expect(follows(screen.getByTestId("profile-pills"), studios)).toBe(true)
    expect(follows(studios, screen.getByRole("tablist"))).toBe(true)
    expect(follows(studios, row)).toBe(true)
    await screen.findByTestId("self-behavioral-profile")
  })

  it("tabs and the Behavioral Profile heading sit above the row; both tiles share the row", async () => {
    renderPage()
    const row = screen.getByTestId("home-workspace-tile-row")
    const tablist = screen.getByRole("tablist")
    const heading = screen.getByRole("heading", { name: "Behavioral Profile" })
    expect(row.contains(tablist)).toBe(false)
    expect(row.contains(heading)).toBe(false)
    expect(follows(tablist, row)).toBe(true)
    expect(follows(heading, row)).toBe(true)
    const left = screen.getByTestId("home-workspace-left-tile")
    const rail = screen.getByTestId("meridian-rail")
    expect(left.parentElement).toBe(row)
    expect(rail.parentElement).toBe(row)
    const panel = await screen.findByTestId("self-behavioral-profile")
    expect(left.contains(panel)).toBe(true)
    // The section stays labelled by the heading that moved out of it.
    expect(screen.getByTestId("home-workspace-behavioral")).toHaveAttribute(
      "aria-labelledby",
      heading.getAttribute("id"),
    )
  })

  it("other tabs render into the same left tile", async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByTestId("self-behavioral-profile")
    await user.click(screen.getByTestId("home-workspace-tab-gaps-learning"))
    const group = await screen.findByTestId("home-workspace-group-gaps-learning")
    expect(screen.getByTestId("home-workspace-left-tile").contains(group)).toBe(true)
    expect(screen.queryByRole("heading", { name: "Behavioral Profile" })).toBeNull()
  })

  it("the separators carry their aria and resize within bounds from the keyboard", async () => {
    renderPage()
    await screen.findByTestId("self-behavioral-profile")
    const width = screen.getByRole("separator", { name: "Resize the profile and Meridian panels" })
    const height = screen.getByRole("separator", { name: "Resize the panels' height" })
    expect(width).toHaveAttribute("aria-orientation", "vertical")
    expect(height).toHaveAttribute("aria-orientation", "horizontal")
    expect(width).toHaveAttribute("tabindex", "0")
    expect(width).toHaveAttribute("aria-valuemin", "30")
    expect(width).toHaveAttribute("aria-valuemax", "70")
    expect(width).toHaveAttribute("aria-valuenow", "45")
    expect(height).toHaveAttribute("aria-valuemin", "420")
    expect(height).toHaveAttribute("aria-valuemax", "1100")
    expect(height).toHaveAttribute("aria-valuenow", "620")

    const now = (el: Element) => Number(el.getAttribute("aria-valuenow"))
    fireEvent.keyDown(width, { key: "ArrowRight" })
    expect(now(width)).toBe(47)
    fireEvent.keyDown(width, { key: "ArrowLeft" })
    fireEvent.keyDown(width, { key: "ArrowLeft" })
    expect(now(width)).toBe(43)
    fireEvent.keyDown(width, { key: "ArrowUp" })
    expect(now(width)).toBe(41)
    fireEvent.keyDown(width, { key: "ArrowDown" })
    expect(now(width)).toBe(43)
    fireEvent.keyDown(width, { key: "End" })
    expect(now(width)).toBe(70)
    fireEvent.keyDown(width, { key: "ArrowRight" })
    expect(now(width)).toBe(70) // clamped at max
    fireEvent.keyDown(width, { key: "Home" })
    expect(now(width)).toBe(30)
    fireEvent.keyDown(width, { key: "ArrowLeft" })
    expect(now(width)).toBe(30) // clamped at min
    fireEvent.keyDown(width, { key: "Enter" })
    expect(now(width)).toBe(45)

    fireEvent.keyDown(height, { key: "ArrowDown" })
    expect(now(height)).toBe(640)
    fireEvent.keyDown(height, { key: "ArrowUp" })
    fireEvent.keyDown(height, { key: "ArrowUp" })
    expect(now(height)).toBe(600)
    fireEvent.keyDown(height, { key: "End" })
    expect(now(height)).toBe(1100)
    fireEvent.keyDown(height, { key: "Home" })
    expect(now(height)).toBe(420)
    fireEvent.keyDown(height, { key: "ArrowUp" })
    expect(now(height)).toBe(420)
    fireEvent.doubleClick(height)
    expect(now(height)).toBe(620)

    // The sizes drive the row's CSS variables.
    fireEvent.keyDown(width, { key: "End" })
    const row = screen.getByTestId("home-workspace-tile-row")
    expect(row.style.getPropertyValue("--home-left")).toBe("70%")
    expect(row.style.getPropertyValue("--home-tile-h")).toBe("620px")
  })

  it("remembers the sizes per viewer and restores them", async () => {
    const first = renderPage()
    await screen.findByTestId("self-behavioral-profile")
    fireEvent.keyDown(screen.getByTestId("home-workspace-resize-width"), { key: "End" })
    fireEvent.keyDown(screen.getByTestId("home-workspace-resize-height"), { key: "Home" })
    first.unmount()
    renderPage()
    await screen.findByTestId("self-behavioral-profile")
    expect(screen.getByTestId("home-workspace-resize-width")).toHaveAttribute("aria-valuenow", "70")
    expect(screen.getByTestId("home-workspace-resize-height")).toHaveAttribute("aria-valuenow", "420")
  })

  it("throwing storage falls back to the defaults and still resizes", async () => {
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    try {
      renderPage()
      await screen.findByTestId("self-behavioral-profile")
      const width = screen.getByTestId("home-workspace-resize-width")
      expect(width).toHaveAttribute("aria-valuenow", "45")
      fireEvent.keyDown(width, { key: "ArrowRight" })
      expect(width).toHaveAttribute("aria-valuenow", "47")
    } finally {
      get.mockRestore()
      set.mockRestore()
    }
  })
})
