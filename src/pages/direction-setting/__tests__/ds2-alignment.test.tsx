/**
 * DS-2.alignment — "Do my goals and my wiring agree?", compacted behind the
 * `goals_compact_layout` switch.
 *
 * Pinned here, each one mutation-tested:
 *  - the gate, over the REAL switch hook with a mocked service;
 *  - the run controls: each exists once, calls the job start once per click, is
 *    disabled while the 202 is in flight, and nothing starts a compute on mount
 *    or when the switch settles;
 *  - state parity: loading, idle, idle-with-storedFailed, waiting, failed (last
 *    report kept), lost and ready each keep their own card and actions;
 *  - no goal lost, and the tone rules: a cost never without its "what helps",
 *    every score sentence one click away, both numbers of a driver kept;
 *  - the no-goals report no longer says "None found. That's a real result".
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"

const mockNavigate = jest.fn()
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }))

const mockSwitch = jest.fn()
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}))

jest.mock("@/services/direction-setting/alignment.service", () => ({
  getAlignment: jest.fn(),
  startAlignmentJob: jest.fn(),
  getAlignmentJob: jest.fn(),
}))

import AlignmentPage from "../AlignmentPage"
import {
  getAlignment,
  getAlignmentJob,
  startAlignmentJob,
} from "@/services/direction-setting/alignment.service"
import type { AlignmentResultPayload } from "@/types/direction-setting"

const mockGet = getAlignment as jest.MockedFunction<typeof getAlignment>
const mockJob = getAlignmentJob as jest.MockedFunction<typeof getAlignmentJob>
const mockStart = startAlignmentJob as jest.MockedFunction<typeof startAlignmentJob>
const ok = <T,>(data: T) => ({ status: true, data })

const base = (over: Partial<AlignmentResultPayload> = {}): AlignmentResultPayload =>
  ({ goals: [], conflicts: [], unmapped: [], summary: { total: 0 }, ...over }) as AlignmentResultPayload

/** One of each verdict the page can render, including one unscored goal. */
const FULL = base({
  goals: [
    {
      title: "Finish the data certificate",
      family: "Research & Analysis",
      score: 78,
      verdict: "supported",
      conflict: false,
      statement: "…",
      drivers: { supporting: [{ dimension: "Investigative & Analytical", yourScore: 84, roleNeeds: 90 }], opposing: [] },
    },
    {
      title: "Move into enterprise sales",
      family: "Sales & Business Development",
      score: 41,
      verdict: "at-tension",
      conflict: true,
      statement: "…",
      drivers: {
        supporting: [{ dimension: "Structured & Methodical", yourScore: 71, roleNeeds: 70 }],
        opposing: [{ dimension: "Outgoing & Persuasive", yourScore: 34, roleNeeds: 90 }],
      },
    },
    {
      title: "Run a small team",
      family: "Leadership & Management",
      score: 57,
      verdict: "mixed",
      conflict: false,
      statement: "…",
      drivers: { supporting: [], opposing: [{ dimension: "Directive & Decisive", yourScore: 48, roleNeeds: 78 }] },
    },
    {
      title: "Learn pottery",
      family: "Creative & Design",
      score: null,
      verdict: "unscored",
      conflict: false,
      statement: "Cannot be scored: no behavioural assessment on file.",
    },
  ],
  unmapped: [{ title: "Be happier at work", statement: "We could not place this against any of the nine role families." }],
  summary: { total: 5 },
  note: "Deterministic: no model call. Decision support only.",
})

const IMPUTED = base({
  goals: [
    {
      title: "Lead a launch",
      family: "Leadership & Management",
      score: 40,
      verdict: "at-tension",
      conflict: false,
      statement: "…",
      drivers: { supporting: [], opposing: [{ dimension: "Directive & Decisive", yourScore: null, roleNeeds: 78 }] },
    },
  ],
  summary: { total: 1 },
})

const NO_GOALS = base({ note: "No goals are on file yet." })
const GOALS_NO_TENSION = base({
  goals: [FULL.goals[0]],
  summary: { total: 1 },
})

const complete = (result: AlignmentResultPayload) =>
  ok({ result, job: { jobId: "j1", kind: "alignment", status: "complete" } }) as never

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const Wrap = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return render(<AlignmentPage />, { wrapper: Wrap })
}

const OLD_CARD = "What this step does"
const NEW_SUB = "A tension is information about a trade-off, not a judgement about you."
const OLD_IDLE_2 = /You can run it now whatever state those two steps are in/i
const OLD_AGAIN = /Nothing else about this reads differently/i
const OLD_UNPLACED = /our matcher just couldn't tell which kind of work they point at/i
const NEW_UNPLACED = "Yours, and they still count — a limit of our matcher, not a judgement on the goal."
const NONE_FOUND = "None found. That's a real result, not a blank."

async function settled(on: boolean) {
  await waitFor(() => expect(mockSwitch).toHaveBeenCalled())
  if (on) await screen.findByTestId("alignment-compact")
  else await new Promise((r) => setTimeout(r, 0))
}

beforeEach(() => {
  jest.clearAllMocks()
  mockSwitch.mockResolvedValue(false)
  mockGet.mockResolvedValue(ok({ result: null, job: null }) as never)
  mockStart.mockResolvedValue(ok({ jobId: "j9", kind: "alignment", status: "queued" }) as never)
  mockJob.mockResolvedValue(ok({ jobId: "j9", kind: "alignment", status: "queued", result: null }) as never)
})

describe("the gate", () => {
  it("OFF renders today's page: the 'What this step does' card, both idle paragraphs", async () => {
    renderPage()
    await settled(false)
    expect(await screen.findByText(/nothing has been run yet/i)).toBeInTheDocument()
    expect(screen.getByText(OLD_CARD)).toBeInTheDocument()
    expect(screen.getByText(OLD_IDLE_2)).toBeInTheDocument()
    expect(screen.queryByTestId("alignment-compact")).toBeNull()
  })

  it("a 404 from an engine without the route reads as OFF", async () => {
    mockSwitch.mockRejectedValue({ isAxiosError: true, response: { status: 404 } })
    renderPage()
    await settled(false)
    expect(await screen.findByText(OLD_CARD)).toBeInTheDocument()
    expect(screen.queryByTestId("alignment-compact")).toBeNull()
  })

  it("while the switch is loading the page is today's page", async () => {
    mockSwitch.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(await screen.findByText(OLD_CARD)).toBeInTheDocument()
    expect(screen.queryByTestId("alignment-compact")).toBeNull()
  })

  it("ON renders the compact page: one-line sub, no card, one merged idle line", async () => {
    mockSwitch.mockResolvedValue(true)
    renderPage()
    await settled(true)
    expect(await screen.findByText(/nothing has been run yet/i)).toBeInTheDocument()
    expect(screen.getByText(NEW_SUB)).toBeInTheDocument()
    expect(screen.queryByText(OLD_CARD)).toBeNull()
    expect(screen.queryByText(/Step 6 of the journey/)).toBeNull()
    expect(screen.queryByText(OLD_IDLE_2)).toBeNull()
    expect(screen.getByText(/Computed on request: it reads your goals and your profile/)).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1, name: /do my goals and my wiring agree/i })).toBeInTheDocument()
  })
})

describe("the run controls", () => {
  for (const on of [false, true]) {
    const mode = on ? "ON" : "OFF"

    it(`nothing starts a compute on mount (switch ${mode})`, async () => {
      mockSwitch.mockResolvedValue(on)
      renderPage()
      await settled(on)
      await screen.findByText(/nothing has been run yet/i)
      expect(mockStart).not.toHaveBeenCalled()
    })

    it(`"Run the alignment" starts the job once and cannot be clicked again while it is in flight (switch ${mode})`, async () => {
      mockSwitch.mockResolvedValue(on)
      mockStart.mockReturnValue(new Promise(() => undefined) as never)
      renderPage()
      await settled(on)
      const btn = await screen.findByRole("button", { name: /run the alignment/i })
      expect(screen.getAllByRole("button", { name: /run the alignment/i })).toHaveLength(1)
      fireEvent.click(btn)
      // while the 202 is in flight the page is "waiting": the idle card (and its
      // run button) is replaced by the waiting card, so a second click is impossible
      expect(await screen.findByText(/reading your goals against your profile/i)).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /run the alignment/i })).toBeNull()
      fireEvent.click(btn)
      expect(mockStart).toHaveBeenCalledTimes(1)
    })

    it(`"Run it again" exists once on a ready report and starts the job once (switch ${mode})`, async () => {
      mockSwitch.mockResolvedValue(on)
      mockGet.mockResolvedValue(complete(FULL))
      renderPage()
      await settled(on)
      const again = await screen.findByRole("button", { name: /run it again/i })
      expect(screen.getAllByRole("button", { name: /run it again/i })).toHaveLength(1)
      fireEvent.click(again)
      await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1))
    })
  }

  it("the footer sentence is shortened under ON only", async () => {
    mockGet.mockResolvedValue(complete(FULL))
    const off = renderPage()
    await settled(false)
    expect(await screen.findByText(OLD_AGAIN)).toBeInTheDocument()
    off.unmount()
    mockSwitch.mockResolvedValue(true)
    renderPage()
    await settled(true)
    expect(await screen.findByText("Worth doing after you change your goals or take a new assessment.")).toBeInTheDocument()
    expect(screen.queryByText(OLD_AGAIN)).toBeNull()
  })

  it("the idle card's navigation buttons keep their targets under ON", async () => {
    mockSwitch.mockResolvedValue(true)
    renderPage()
    await settled(true)
    fireEvent.click(await screen.findByRole("button", { name: /set my goals/i }))
    expect(mockNavigate).toHaveBeenCalledWith("/vertical/direction-setting/goals")
    fireEvent.click(screen.getByRole("button", { name: /see who i am/i }))
    expect(mockNavigate).toHaveBeenCalledWith("/vertical/direction-setting/portrait")
  })
})

describe("state parity under ON", () => {
  beforeEach(() => mockSwitch.mockResolvedValue(true))

  it("loading says it is checking", async () => {
    mockGet.mockReturnValue(new Promise(() => undefined) as never)
    renderPage()
    await settled(true)
    expect(screen.getByText("Checking what we already have…")).toBeInTheDocument()
    expect(screen.queryByText(/nothing has been run yet/i)).toBeNull()
  })

  it("a failed stored read is idle with the storedFailed line, not an empty-looking idle", async () => {
    mockGet.mockRejectedValue(new Error("boom"))
    renderPage()
    await settled(true)
    expect(await screen.findByText(/nothing has been run yet/i)).toBeInTheDocument()
    expect(screen.getByText(/We couldn't check whether you've already run this/)).toBeInTheDocument()
  })

  it("waiting keeps the waiting card and orders no second compute", async () => {
    mockGet.mockResolvedValue(ok({ result: null, job: { jobId: "j1", kind: "alignment", status: "running" } }) as never)
    mockJob.mockResolvedValue(ok({ jobId: "j1", kind: "alignment", status: "running", result: null }) as never)
    renderPage()
    await settled(true)
    expect(await screen.findByText(/reading your goals against your profile/i)).toBeInTheDocument()
    expect(screen.queryByText(/nothing has been run yet/i)).toBeNull()
    expect(mockStart).not.toHaveBeenCalled()
  })

  it("failed says so, shows the backend message, keeps the last report and offers Try again", async () => {
    mockGet.mockResolvedValue(
      ok({ result: FULL, job: { jobId: "j2", kind: "alignment", status: "error", error: "goal store unreachable" } }) as never,
    )
    renderPage()
    await settled(true)
    expect(await screen.findByText(/that run didn't finish/i)).toBeInTheDocument()
    expect(screen.getByText(/goal store unreachable/)).toBeInTheDocument()
    expect(screen.getByText(/your most recent completed run/i)).toBeInTheDocument()
    expect(screen.getByText("Finish the data certificate")).toBeInTheDocument()
    expect(screen.queryByText(/nothing has been run yet/i)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /try again/i }))
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1))
  })

  it("lost is a dead end with Start a new one, not a spinner and not idle", async () => {
    mockGet.mockResolvedValue(ok({ result: null, job: { jobId: "gone", kind: "alignment", status: "running" } }) as never)
    mockJob.mockRejectedValue(Object.assign(new Error("404"), { isAxiosError: true, response: { status: 404 } }))
    renderPage()
    await settled(true)
    expect(await screen.findByText(/we've lost track of that run/i)).toBeInTheDocument()
    expect(screen.queryByText(/reading your goals against your profile/i)).toBeNull()
    expect(screen.queryByText(/nothing has been run yet/i)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /start a new one/i }))
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1))
  })
})

describe("no goal is lost, and the tone rules hold", () => {
  beforeEach(() => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(complete(FULL))
  })

  it("every goal of every verdict is on screen, with the server's note once", async () => {
    renderPage()
    await settled(true)
    await screen.findByRole("heading", { name: /goals your wiring is behind/i })
    for (const title of [
      "Finish the data certificate",
      "Move into enterprise sales",
      "Run a small team",
      "Be happier at work",
      "Learn pottery",
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument()
    }
    expect(screen.getAllByText("Deterministic: no model call. Decision support only.")).toHaveLength(1)
    // unplaced keeps the server's statement and gets the one-line explainer
    expect(screen.getByText(/We could not place this against any of the nine role families/)).toBeInTheDocument()
    expect(screen.getByText(NEW_UNPLACED)).toBeInTheDocument()
    expect(screen.queryByText(OLD_UNPLACED)).toBeNull()
    // unscored is named as unmeasured, never scored low
    expect(screen.getByText(/nothing below is a low score/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /take the prism assessment/i }))
    expect(mockNavigate).toHaveBeenCalledWith("/vertical/direction-setting/establish")
  })

  it("a tension row keeps Runs against, What helps and the price line visible; the cost is one click away", async () => {
    renderPage()
    await settled(true)
    const row = (await screen.findByText("Move into enterprise sales")).closest("li") as HTMLElement
    expect(within(row).getByText("Runs against:")).toBeVisible()
    expect(within(row).getByText("What helps:")).toBeVisible()
    expect(within(row).getByText(/this doesn't mean don't\. it means go in knowing the price/i)).toBeVisible()
    const cost = within(row).getByText("What that costs:")
    expect(cost).not.toBeVisible()
    const btn = within(row).getByRole("button", { name: /how this was worked out/i })
    expect(btn).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(btn)
    expect(btn).toHaveAttribute("aria-expanded", "true")
    expect(cost).toBeVisible()
    expect(within(row).getByText(/You score 41 out of 100/)).toBeVisible()
  })

  it("supported and mixed rows keep their score sentence reachable, closed by default", async () => {
    renderPage()
    await settled(true)
    const sup = (await screen.findByText("Finish the data certificate")).closest("li") as HTMLElement
    expect(within(sup).getByText(/Supported by:/)).toBeVisible()
    expect(within(sup).getByText(/You score 78 out of 100/)).not.toBeVisible()
    fireEvent.click(within(sup).getByRole("button", { name: /how this was worked out/i }))
    expect(within(sup).getByText(/You score 78 out of 100/)).toBeVisible()

    const mix = screen.getByText("Run a small team").closest("li") as HTMLElement
    expect(within(mix).getByText(/How it reads:/)).toBeVisible()
    expect(within(mix).getByText(/Where the effort goes/)).not.toBeVisible()
    fireEvent.click(within(mix).getByRole("button", { name: /how this was worked out/i }))
    expect(within(mix).getByText(/Where the effort goes/)).toBeVisible()
  })

  it("both numbers of a driving dimension are kept; an imputed one says nothing on file, never a number", async () => {
    const view = renderPage()
    await settled(true)
    expect(await screen.findByText(/you 34, this kind of work usually asks 90/)).toBeInTheDocument()
    view.unmount()
    mockGet.mockResolvedValue(complete(IMPUTED))
    renderPage()
    await settled(true)
    const row = (await screen.findByText("Lead a launch")).closest("li") as HTMLElement
    expect(within(row).getByText(/nothing on file for this one yet/)).toBeVisible()
    expect(within(row).queryByText(/you null|you 0\b/)).toBeNull()
  })

  it("never uses verdict language about the person", async () => {
    renderPage()
    await settled(true)
    await screen.findByText("Move into enterprise sales")
    expect(document.body.textContent).not.toMatch(/weakness|mismatch/i)
  })
})

describe("empty and no-goals reports", () => {
  it("OFF: a no-goals report still says 'None found' (today's text)", async () => {
    mockGet.mockResolvedValue(complete(NO_GOALS))
    renderPage()
    await settled(false)
    expect(await screen.findByText(NONE_FOUND)).toBeInTheDocument()
  })

  it("ON: a no-goals report shows the note and no 'None found' line", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(complete(NO_GOALS))
    renderPage()
    await settled(true)
    expect(await screen.findByText("No goals are on file yet.")).toBeInTheDocument()
    expect(screen.queryByText(NONE_FOUND)).toBeNull()
    expect(screen.queryByText(/that run didn't finish/i)).toBeNull() // empty is never the failure text
  })

  it("ON: an unscored-only report (no PRISM) shows the notice and does not claim 'None found'", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(
      complete(base({ goals: [FULL.goals[3]], summary: { total: 1 }, scored: false, prismNeeded: true } as never)),
    )
    renderPage()
    await settled(true)
    expect(await screen.findByRole("heading", { name: /not scored yet/i })).toBeInTheDocument()
    expect(screen.getByText("Learn pottery")).toBeInTheDocument()
    expect(screen.queryByText(NONE_FOUND)).toBeNull()
  })

  it("ON: an unplaced-only report does not claim 'None found' either (nothing was scored)", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(
      complete(base({ unmapped: [{ title: "Be happier at work", statement: "Could not place this." }], summary: { total: 1 } })),
    )
    renderPage()
    await settled(true)
    expect(await screen.findByText("Be happier at work")).toBeInTheDocument()
    expect(screen.queryByText(NONE_FOUND)).toBeNull()
  })

  it("ON: a scored report with goals and no tensions still says 'None found'", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(complete(GOALS_NO_TENSION))
    renderPage()
    await settled(true)
    expect(await screen.findByText(NONE_FOUND)).toBeInTheDocument()
  })

  // The owner's report on stable (2026-12-06): five goals, none placed against a role
  // family, and the page showed "Goals that will cost you something" with nothing under
  // it and "Nothing here yet — the goals and the profile haven't both been done".
  const WIRING = /goals your wiring is behind/i
  const COST = /goals that will cost you something/i
  const NOTHING_YET = /nothing here yet/i
  const NONE_SCORED = "None of your goals could be scored yet. They are listed below, and they still count."
  const UNPLACED_ONLY = () =>
    complete(
      base({
        unmapped: [
          { title: "Build a credible foundation for a career in financial markets", statement: "We could not place this." },
          { title: "Address background disclosure requirements proactively", statement: "We could not place this." },
        ],
        summary: { total: 2 },
      }),
    )

  it("ON: when no goal could be placed, one plain line replaces the two empty headings, and every goal is still listed", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(UNPLACED_ONLY())
    renderPage()
    await settled(true)
    expect(await screen.findByText(NONE_SCORED)).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: WIRING })).toBeNull()
    expect(screen.queryByRole("heading", { name: COST })).toBeNull()
    expect(screen.queryByText(NOTHING_YET)).toBeNull() // "the goals and profile haven't both been done" is not true here
    expect(screen.queryByText(NONE_FOUND)).toBeNull()
    expect(screen.getByRole("heading", { name: /goals we couldn.t place/i })).toBeInTheDocument()
    expect(screen.getByText("Build a credible foundation for a career in financial markets")).toBeInTheDocument()
    expect(screen.getByText("Address background disclosure requirements proactively")).toBeInTheDocument()
  })

  it("OFF: the same report is today's page, headings and all", async () => {
    mockGet.mockResolvedValue(UNPLACED_ONLY())
    renderPage()
    await settled(false)
    expect(await screen.findByRole("heading", { name: WIRING })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: COST })).toBeInTheDocument()
    expect(screen.queryByText(NONE_SCORED)).toBeNull()
  })

  it("ON: a no-goals report keeps its explanation but no longer leaves a bare tensions heading", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(complete(NO_GOALS))
    renderPage()
    await settled(true)
    expect(await screen.findByRole("heading", { name: WIRING })).toBeInTheDocument()
    expect(screen.getByText(NOTHING_YET)).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: COST })).toBeNull()
    expect(screen.queryByText(NONE_SCORED)).toBeNull()
  })

  it("ON: a no-PRISM report keeps its notice and no longer leaves a bare tensions heading", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(
      complete(base({ goals: [FULL.goals[3]], summary: { total: 1 }, scored: false, prismNeeded: true } as never)),
    )
    renderPage()
    await settled(true)
    expect(await screen.findByRole("heading", { name: /not scored yet/i })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: COST })).toBeNull()
    expect(screen.queryByText(NONE_SCORED)).toBeNull() // the profile is the reason here, and the notice says so
  })

  it("ON: a scored report keeps both headings, with 'None found' when there is no tension", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(complete(GOALS_NO_TENSION))
    renderPage()
    await settled(true)
    expect(await screen.findByRole("heading", { name: WIRING })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: COST })).toBeInTheDocument()
    expect(screen.getByText(NONE_FOUND)).toBeInTheDocument()
    expect(screen.queryByText(NONE_SCORED)).toBeNull()
  })

  it("ON: a goal scored and another unplaced: both headings, the scored goal, the unplaced one, and no 'none scored' line", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(
      complete(base({ goals: [FULL.goals[0]], unmapped: [{ title: "Be happier at work", statement: "x" }], summary: { total: 2 } })),
    )
    renderPage()
    await settled(true)
    expect(await screen.findByRole("heading", { name: WIRING })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: COST })).toBeInTheDocument()
    expect(screen.getByText("Be happier at work")).toBeInTheDocument()
    expect(screen.queryByText(NONE_SCORED)).toBeNull()
    expect(screen.queryByText(NOTHING_YET)).toBeNull() // something WAS scored
  })

  it("ON: no PRISM and an unplaced goal: the profile is the reason, so no 'none scored' line and the usual explanation stays", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(
      complete(
        base({
          goals: [FULL.goals[3]],
          unmapped: [{ title: "Be happier at work", statement: "x" }],
          summary: { total: 2 },
          scored: false,
          prismNeeded: true,
        } as never),
      ),
    )
    renderPage()
    await settled(true)
    expect(await screen.findByRole("heading", { name: /not scored yet/i })).toBeInTheDocument()
    expect(screen.queryByText(NONE_SCORED)).toBeNull()
    expect(screen.getByRole("heading", { name: WIRING })).toBeInTheDocument()
    expect(screen.getByText(NOTHING_YET)).toBeInTheDocument()
    expect(screen.getByText("Be happier at work")).toBeInTheDocument()
  })

  it("ON: a report with every kind of goal (scored, unscored, unplaced) shows both headings and no 'none scored' line", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(complete(FULL))
    renderPage()
    await settled(true)
    expect(await screen.findByRole("heading", { name: WIRING })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: COST })).toBeInTheDocument()
    expect(screen.queryByText(NONE_SCORED)).toBeNull()
  })

  it("ON: a failed read never shows the empty-report text", async () => {
    mockSwitch.mockResolvedValue(true)
    mockGet.mockResolvedValue(
      ok({ result: null, job: { jobId: "j2", kind: "alignment", status: "error", error: "x" } }) as never,
    )
    renderPage()
    await settled(true)
    expect(await screen.findByText(/that run didn't finish/i)).toBeInTheDocument()
    expect(screen.queryByText(NONE_FOUND)).toBeNull()
  })
})

describe("the switch settling mid-run", () => {
  it("a running job keeps its waiting card, orders no compute and re-reads nothing when the switch flips on", async () => {
    let flip: (v: boolean) => void = () => undefined
    mockSwitch.mockReturnValue(new Promise<boolean>((r) => (flip = r)))
    mockGet.mockResolvedValue(ok({ result: null, job: { jobId: "j1", kind: "alignment", status: "running" } }) as never)
    mockJob.mockResolvedValue(ok({ jobId: "j1", kind: "alignment", status: "running", result: null }) as never)
    renderPage()
    expect(await screen.findByText(/reading your goals against your profile/i)).toBeInTheDocument()
    const reads = mockGet.mock.calls.length
    const polls = mockJob.mock.calls.length
    flip(true)
    await screen.findByTestId("alignment-compact")
    expect(screen.getByText(/reading your goals against your profile/i)).toBeInTheDocument()
    expect(screen.queryByText(/nothing has been run yet/i)).toBeNull()
    expect(mockStart).not.toHaveBeenCalled()
    expect(mockGet.mock.calls.length).toBe(reads)
    expect(mockJob.mock.calls.length).toBe(polls)
  })
})
