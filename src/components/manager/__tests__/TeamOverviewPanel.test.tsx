/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, within, fireEvent } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import fs from "node:fs"
import path from "node:path"

import { TeamOverviewPanel } from "../TeamOverviewPanel"
import { readSummary } from "../teamOverviewSummary"
import { getManagerTeamPrismAssessments } from "@/services/manager/manager.service"

jest.mock("@/services/manager/manager.service", () => ({
  getManagerTeamPrismAssessments: jest.fn(),
}))

const mockGet = getManagerTeamPrismAssessments as jest.Mock

function summary(over: Record<string, unknown> = {}) {
  return {
    total: 5,
    assessed_count: 3,
    not_assessed_count: 2,
    distribution: { gold: 1, green: 2, blue: 0, orange: 0, none: 2 },
    ...over,
  }
}

function ok(data: unknown) {
  mockGet.mockResolvedValue({ data: { data } })
}

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <TeamOverviewPanel />
    </QueryClientProvider>,
  )
}

const num = (testId: string) => within(screen.getByTestId(testId)).getByText(/^\d+$/).textContent

beforeEach(() => mockGet.mockReset())

describe("states", () => {
  it("loading: shows a status, no numbers", () => {
    mockGet.mockReturnValue(new Promise(() => {}))
    renderPanel()
    expect(screen.getByRole("status")).toBeInTheDocument()
    expect(screen.queryByTestId("team-overview-size")).not.toBeInTheDocument()
  })

  it("error: renders an alert that says it is an error, with a retry that refetches", async () => {
    mockGet.mockRejectedValueOnce(new Error("boom"))
    renderPanel()
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("boom")
    expect(alert).toHaveTextContent(/error, not an empty team/i)
    expect(screen.queryByTestId("team-overview-size")).not.toBeInTheDocument()

    ok(summary())
    fireEvent.click(screen.getByRole("button", { name: /try again/i }))
    await waitFor(() => expect(screen.getByTestId("team-overview-size")).toBeInTheDocument())
    expect(mockGet).toHaveBeenCalledTimes(2)
  })

  it("a response with no body is an error, not an empty team", async () => {
    mockGet.mockResolvedValue({ data: {} })
    renderPanel()
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be read/i)
    expect(screen.queryByText(/nobody is assigned/i)).not.toBeInTheDocument()
  })

  it("empty team: says nobody is assigned, shows no counts", async () => {
    ok(summary({ total: 0, assessed_count: 0, not_assessed_count: 0, distribution: { gold: 0, green: 0, blue: 0, orange: 0, none: 0 } }))
    renderPanel()
    expect(await screen.findByText(/nobody is assigned to you yet/i)).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.queryByTestId("team-overview-size")).not.toBeInTheDocument()
  })

  it("all not assessed: shows the count and says there is no distribution, no zero bars", async () => {
    ok(summary({ total: 4, assessed_count: 0, not_assessed_count: 4, distribution: { gold: 0, green: 0, blue: 0, orange: 0, none: 4 } }))
    renderPanel()
    await screen.findByTestId("team-overview-size")
    expect(num("team-overview-notAssessed")).toBe("4")
    expect(num("team-overview-assessed")).toBe("0")
    expect(screen.getByText(/no distribution to show/i)).toBeInTheDocument()
    expect(screen.queryByTestId("team-overview-dist-gold")).not.toBeInTheDocument()
  })

  it("partial: counts and distribution, not-assessed kept out of the colours", async () => {
    ok(summary())
    renderPanel()
    await screen.findByTestId("team-overview-size")
    expect(num("team-overview-size")).toBe("5")
    expect(num("team-overview-assessed")).toBe("3")
    expect(num("team-overview-notAssessed")).toBe("2")
    expect(num("team-overview-dist-gold")).toBe("1")
    expect(num("team-overview-dist-green")).toBe("2")
    expect(num("team-overview-dist-blue")).toBe("0")
    expect(num("team-overview-dist-red")).toBe("0")
    expect(screen.queryByTestId("team-overview-dist-none")).not.toBeInTheDocument()
  })
})

describe("distribution mapping", () => {
  it("the stored orange bucket is shown as Red, and Orange is never rendered", async () => {
    ok(summary({ total: 3, assessed_count: 3, not_assessed_count: 0, distribution: { gold: 0, green: 0, blue: 0, orange: 3, none: 0 } }))
    renderPanel()
    await screen.findByTestId("team-overview-size")
    expect(num("team-overview-dist-red")).toBe("3")
    expect(within(screen.getByTestId("team-overview-dist-red")).getByText("Red")).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/orange/i)
  })

  it("renders no names, emails or per-person scores even if the response carries them", async () => {
    ok(
      summary({
        members: [{ user_id: "u1", name: "Pat Example", email: "pat@example.test", role: "user", assessment: { gold: 91.5, primary_color: "gold" } }],
      }),
    )
    renderPanel()
    await screen.findByTestId("team-overview-size")
    expect(document.body.textContent).not.toMatch(/Pat Example|pat@example|91\.5/)
  })
})

describe("readSummary refuses a self-contradicting response", () => {
  const good = summary()
  it("accepts a consistent one", () => expect(readSummary(good)).not.toBeNull())
  it.each([
    ["assessed + not assessed != total (only the total is wrong)", summary({ total: 9 })],
    ["not assessed disagrees with the none bucket", summary({ not_assessed_count: 1 })],
    ["colours do not sum to assessed", summary({ distribution: { gold: 1, green: 1, blue: 0, orange: 0, none: 2 } })],
    ["none bucket != not assessed", summary({ distribution: { gold: 1, green: 2, blue: 0, orange: 0, none: 1 } })],
    ["negative count", summary({ total: -1 })],
    ["non-integer", summary({ assessed_count: 1.5 })],
    ["missing distribution", { total: 1, assessed_count: 1, not_assessed_count: 0 }],
    ["null", null],
  ])("%s", (_n, v) => expect(readSummary(v)).toBeNull())
})

describe("not shared with you (distribution.withheld)", () => {
  // 6 people: 4 have a PRISM result, 1 of whom has not shared it with this
  // manager; 2 have none.
  const withheld = () =>
    summary({ total: 6, assessed_count: 4, not_assessed_count: 2, distribution: { gold: 1, green: 2, blue: 0, orange: 0, none: 2, withheld: 1 } })

  it("readSummary accepts gold + green + blue + orange + withheld = assessed", () => {
    expect(readSummary(withheld())).not.toBeNull()
  })

  it("readSummary treats an absent withheld as 0, so today's responses are checked exactly as before", () => {
    const today = summary()
    expect("withheld" in today.distribution).toBe(false)
    expect(readSummary(today)).not.toBeNull()
    // Without the field, a colour sum short of assessed is still a contradiction.
    expect(readSummary(summary({ assessed_count: 4, total: 6 }))).toBeNull()
  })

  it.each([
    ["withheld present but not part of assessed (colours alone sum to assessed)", summary({ distribution: { gold: 1, green: 2, blue: 0, orange: 0, none: 2, withheld: 1 } })],
    ["withheld negative", summary({ total: 6, assessed_count: 4, not_assessed_count: 2, distribution: { gold: 1, green: 2, blue: 0, orange: 2, none: 2, withheld: -1 } })],
    ["withheld non-integer", summary({ total: 6, assessed_count: 4, not_assessed_count: 2, distribution: { gold: 1, green: 2, blue: 0, orange: 0, none: 2, withheld: 1.5 } })],
    ["withheld null", summary({ total: 6, assessed_count: 4, not_assessed_count: 2, distribution: { gold: 1, green: 2, blue: 1, orange: 0, none: 2, withheld: null } })],
    ["withheld a string", summary({ total: 6, assessed_count: 4, not_assessed_count: 2, distribution: { gold: 1, green: 2, blue: 0, orange: 0, none: 2, withheld: "1" } })],
  ])("readSummary refuses: %s", (_n, v) => expect(readSummary(v)).toBeNull())

  it("shows a neutral Not shared with you count, kept out of every colour and out of Not assessed", async () => {
    ok(withheld())
    renderPanel()
    await screen.findByTestId("team-overview-size")
    expect(num("team-overview-assessed")).toBe("4")
    expect(num("team-overview-notAssessed")).toBe("2")
    expect(num("team-overview-dist-gold")).toBe("1")
    expect(num("team-overview-dist-green")).toBe("2")
    expect(num("team-overview-dist-blue")).toBe("0")
    expect(num("team-overview-dist-red")).toBe("0")
    const box = screen.getByTestId("team-overview-withheld")
    expect(box).toHaveTextContent("Not shared with you")
    expect(num("team-overview-withheld")).toBe("1")
    // No colour swatch: the box draws no bar.
    expect(box.querySelector("[style]")).toBeNull()
  })

  it("bars are proportioned over the results shared with this manager", async () => {
    ok(withheld())
    renderPanel()
    await screen.findByTestId("team-overview-size")
    const bar = (id: string) => (screen.getByTestId(id).querySelector("[style]") as HTMLElement).style.width
    expect(bar("team-overview-dist-gold")).toBe(`${(1 / 3) * 100}%`)
    expect(bar("team-overview-dist-green")).toBe(`${(2 / 3) * 100}%`)
  })

  it("when nobody with a result has shared it, says so instead of drawing zero bars", async () => {
    ok(summary({ total: 3, assessed_count: 2, not_assessed_count: 1, distribution: { gold: 0, green: 0, blue: 0, orange: 0, none: 1, withheld: 2 } }))
    renderPanel()
    await screen.findByTestId("team-overview-size")
    expect(screen.getByText(/have not shared it with you, so there is no distribution/i)).toBeInTheDocument()
    expect(screen.queryByTestId("team-overview-dist-gold")).not.toBeInTheDocument()
    expect(num("team-overview-withheld")).toBe("2")
    expect(num("team-overview-notAssessed")).toBe("1")
  })

  it("with the field absent (or 0) there is no Not shared element and the panel renders as before", async () => {
    ok(summary())
    const a = renderPanel()
    await screen.findByTestId("team-overview-size")
    expect(screen.queryByTestId("team-overview-withheld")).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/not shared/i)
    const before = a.container.innerHTML
    a.unmount()

    ok(summary({ distribution: { gold: 1, green: 2, blue: 0, orange: 0, none: 2, withheld: 0 } }))
    const b = renderPanel()
    await screen.findByTestId("team-overview-size")
    expect(b.container.innerHTML).toBe(before)
  })
})

describe("wiring", () => {
  it("the manager Workbench dashboard (the /manager/dashboard default) mounts the panel", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../../pages/manager/WorkbenchDashboard.tsx"), "utf8")
    expect(src).toMatch(/<WorkbenchHome \{\.\.\.config\}>\s*<TeamOverviewPanel \/>\s*<\/WorkbenchHome>/)
  })

  it("the service calls the existing endpoint and nothing else", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../../services/manager/manager.service.ts"), "utf8")
    expect(src).toContain('"/api/manager/team/prism-assessments"')
  })
})
