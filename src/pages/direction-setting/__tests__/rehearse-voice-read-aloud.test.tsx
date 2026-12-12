/**
 * Rehearse — reading questions and feedback aloud (rehearse-voice PR 2).
 *
 * Pins each read-aloud item of the CSA's "Verification after" list:
 *
 *  - default OFF, under its own key (`rehearse_read_aloud`, only "true" is on);
 *  - each item spoken once; toggling on reads the current item once;
 *  - feedback + next question go as ONE utterance (question only at the start,
 *    feedback only after the last answer), and say what the panel shows;
 *  - Nova's rewrite is shown but not re-spoken;
 *  - starting the mic stops speech; nothing is spoken while listening, and the
 *    item is consumed, not queued;
 *  - a session open at load is not read unprompted;
 *  - speech stops on toggle-off and on unmount.
 *
 * `useTTS` and `useSpeechDictation` are mocked; the rehearsal runs the real
 * `useRehearsal` over a stubbed service, so the items come from the same state
 * machine the page uses.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import type { ReactNode } from "react"

import type {
  RehearsalAnswerResult,
  RehearsalFeedback,
  RehearsalQuestion,
  RehearsalSession,
} from "@/types/direction-setting"

jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => jest.fn(),
}))

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { id: "cand-1", email: "someone@example.com" } }),
}))

jest.mock("@/hooks/direction-setting/useJourney", () => ({
  useAdvanceJourney: () => ({ mutate: jest.fn(), isPending: false }),
}))

jest.mock("@/services/direction-setting/rehearsal.service", () => ({
  getRehearsal: jest.fn(),
  startRehearsal: jest.fn(),
  answerRehearsalQuestion: jest.fn(),
  finishRehearsal: jest.fn(),
  setRehearsalSharing: jest.fn(),
  deleteRehearsal: jest.fn(),
  getRehearsalNarrationJob: jest.fn(),
}))

const dictState = { supported: true, listening: false }
const dictToggle = jest.fn()
jest.mock("@/hooks/interview/useSpeechDictation", () => ({
  useSpeechDictation: () => ({
    ...dictState,
    start: jest.fn(),
    stop: jest.fn(),
    toggle: dictToggle,
  }),
}))

const mockSpeak = jest.fn<Promise<void>, [string]>(() => Promise.resolve())
const mockStopSpeaking = jest.fn()
const ttsOpts: Array<{ voice?: string }> = []
jest.mock("@/hooks/useTTS", () => ({
  MERIDIAN_VOICE: "shimmer",
  useTTS: (opts: { voice?: string }) => {
    ttsOpts.push(opts)
    return { speak: mockSpeak, stop: mockStopSpeaking }
  },
}))

import {
  answerRehearsalQuestion,
  finishRehearsal,
  getRehearsal,
  getRehearsalNarrationJob,
  startRehearsal,
} from "@/services/direction-setting/rehearsal.service"
import RehearsePage from "../RehearsePage"

const mockGetRehearsal = getRehearsal as jest.MockedFunction<typeof getRehearsal>
const mockStart = startRehearsal as jest.MockedFunction<typeof startRehearsal>
const mockAnswer = answerRehearsalQuestion as jest.MockedFunction<typeof answerRehearsalQuestion>
const mockFinish = finishRehearsal as jest.MockedFunction<typeof finishRehearsal>
const mockNarrationJob = getRehearsalNarrationJob as jest.MockedFunction<
  typeof getRehearsalNarrationJob
>

// ── fixtures ────────────────────────────────────────────────────────────────

const KEY = "rehearse_read_aloud"
const okData = <T,>(data: T) => ({ status: true, data })

const Q0: RehearsalQuestion = {
  index: 0,
  prompt: "Walk me through your most significant accomplishment.",
  source: "warmup",
}
const Q1: RehearsalQuestion = {
  index: 1,
  prompt: "When has moving fast cost you something?",
  source: "counter-productive",
  note: "This one asks about a habit that can get in the way.",
}
const ADVOCACY = "You hold detail well under load — say so with an example."

/** The derived wording: noticed + tryThis, the person's own line under it. */
const FEEDBACK_0: RehearsalFeedback = {
  questionIndex: 0,
  noticed: "There is a real situation here and you say what you did in it.",
  tryThis: "Finish it. Say how it turned out.",
  youAlreadyHave: ADVOCACY,
  statement: "There is a real situation here… Finish it…",
  phrasing: "derived",
  branch: "no-outcome",
  note: "Practice, not assessment. Nothing here is kept as a judgement of you.",
}

const WARM =
  "You had a real situation there and you said what you did in it — try landing on " +
  "how it ended next time."

const makeSession = (over: Partial<RehearsalSession> = {}): RehearsalSession => ({
  rehearsalId: "reh-1",
  status: "not_started",
  questionIndex: 0,
  questionCount: 2,
  answered: 0,
  currentQuestion: Q0,
  questions: [Q0, Q1],
  turns: [],
  roleTitle: "Operations Coordinator",
  selfAdvocacy: [ADVOCACY],
  sharedWithCoach: false,
  expiresAt: "2026-10-28T00:00:00Z",
  retentionDays: 90,
  note: "Practice, not assessment.",
  ...over,
})

const midSession = (feedback: RehearsalFeedback = FEEDBACK_0) =>
  makeSession({
    status: "in_progress",
    questionIndex: 1,
    answered: 1,
    currentQuestion: Q1,
    turns: [
      { index: 0, question: Q0, answer: "first", feedback, answeredAt: "2026-07-30T10:00:00Z" },
    ],
  })

const doneSession = () =>
  makeSession({
    status: "complete",
    questionIndex: 2,
    answered: 2,
    currentQuestion: null,
    turns: [
      { index: 0, question: Q0, answer: "first", feedback: FEEDBACK_0, answeredAt: "2026-07-30T10:00:00Z" },
      {
        index: 1,
        question: Q1,
        answer: "second",
        feedback: { ...FEEDBACK_0, questionIndex: 1, noticed: "You named the cost plainly." },
        answeredAt: "2026-07-30T10:05:00Z",
      },
    ],
  })

const answerResult = (session: RehearsalSession): RehearsalAnswerResult => ({
  turn: session.turns[session.turns.length - 1],
  session,
  narrationJobId: "job-1",
})

const Providers = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
  >
    <MemoryRouter>{children}</MemoryRouter>
  </QueryClientProvider>
)

const renderPage = () =>
  render(
    <Providers>
      <RehearsePage />
    </Providers>
  )

const openSession = async (session: RehearsalSession = makeSession()) => {
  mockGetRehearsal.mockResolvedValue(okData({ session, result: null }))
  const view = renderPage()
  await screen.findByText(/This transcript is yours/)
  return view
}

const toggle = () => screen.getByRole("switch", { name: /Read questions and feedback aloud/ })

/** Answer the question on screen with a blank answer, landing on `next`. */
const answerWith = async (next: RehearsalSession) => {
  mockAnswer.mockResolvedValue(okData(answerResult(next)))
  fireEvent.click(screen.getByRole("button", { name: /Nothing came to mind|Try this answer/ }))
  await waitFor(() => expect(mockAnswer).toHaveBeenCalled())
}

/**
 * What the feedback panel shows as substance, read off the RENDERED panel:
 * every paragraph in it except the "one thing to try" heading and the
 * small-print note. The voice must say exactly this.
 */
const panelSubstance = (feedback: RehearsalFeedback): string[] => {
  const card = screen.getByText("On that answer").closest(".border-primary\\/30") as HTMLElement
  expect(card).not.toBeNull()
  return within(card)
    .getAllByText((_, el) => el?.tagName === "P")
    .map((p) => p.textContent ?? "")
    .filter((txt) => txt !== "One thing to try next time" && txt !== feedback.note)
}

const narrationNoop = () =>
  okData({
    jobId: "job-1",
    kind: "rehearsal",
    status: "complete" as const,
    result: { applied: false, reason: "no-op" },
  })

beforeEach(() => {
  jest.clearAllMocks()
  ttsOpts.length = 0
  dictState.supported = true
  dictState.listening = false
  try { localStorage.clear() } catch { /* jsdom always has it */ }
  mockNarrationJob.mockResolvedValue(narrationNoop())
})

// ── the switch ──────────────────────────────────────────────────────────────

describe("Rehearse read-aloud — the switch", () => {
  it("is OFF by default and speaks nothing through a whole turn", async () => {
    await openSession()
    expect(toggle()).toHaveAttribute("aria-checked", "false")
    await answerWith(midSession())
    await screen.findByText(Q1.prompt)
    expect(mockSpeak).not.toHaveBeenCalled()
  })

  it("treats any stored value other than exactly \"true\" as OFF", async () => {
    localStorage.setItem(KEY, "1")
    await openSession()
    expect(toggle()).toHaveAttribute("aria-checked", "false")
  })

  it("persists under its own key, not the chat page's meridian_voice", async () => {
    await openSession()
    fireEvent.click(toggle())
    expect(localStorage.getItem(KEY)).toBe("true")
    expect(localStorage.getItem("meridian_voice")).toBeNull()
    fireEvent.click(toggle())
    expect(localStorage.getItem(KEY)).toBe("false")
  })

  it("speaks in Meridian's voice", async () => {
    await openSession()
    expect(ttsOpts[ttsOpts.length - 1]).toEqual({ voice: "shimmer" })
  })

  it("still works when storage throws", async () => {
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    try {
      await openSession()
      expect(toggle()).toHaveAttribute("aria-checked", "false")
      fireEvent.click(toggle())
      expect(toggle()).toHaveAttribute("aria-checked", "true")
      expect(mockSpeak).toHaveBeenCalledWith(Q0.prompt)
    } finally {
      get.mockRestore()
      set.mockRestore()
    }
  })
})

// ── what is spoken, and when ────────────────────────────────────────────────

describe("Rehearse read-aloud — each item once", () => {
  it("turning it on reads the current question once — and only once", async () => {
    await openSession()
    fireEvent.click(toggle())
    expect(mockSpeak).toHaveBeenCalledTimes(1)
    expect(mockSpeak).toHaveBeenCalledWith(Q0.prompt)

    fireEvent.click(toggle()) // off
    expect(mockStopSpeaking).toHaveBeenCalled()
    fireEvent.click(toggle()) // on again: already heard, not repeated
    expect(mockSpeak).toHaveBeenCalledTimes(1)
  })

  it("speaks the question when a fresh rehearsal starts with the switch already on", async () => {
    localStorage.setItem(KEY, "true")
    mockGetRehearsal.mockResolvedValue(okData({ session: null, result: null }))
    mockStart.mockResolvedValue(
      okData({ canRehearse: true, resumed: false, session: makeSession(), note: null })
    )
    renderPage()
    fireEvent.click(await screen.findByRole("button", { name: /Start rehearsing/ }))
    await screen.findByText(Q0.prompt)
    await waitFor(() => expect(mockSpeak).toHaveBeenCalledWith(Q0.prompt))
    expect(mockSpeak).toHaveBeenCalledTimes(1)
  })

  it("does not read a session that was already open at load, even with the switch on", async () => {
    localStorage.setItem(KEY, "true")
    await openSession(midSession())
    expect(toggle()).toHaveAttribute("aria-checked", "true")
    expect(mockSpeak).not.toHaveBeenCalled()

    // …and is back to normal as soon as the person acts: the next item is read.
    mockGetRehearsal.mockResolvedValue(okData({ session: doneSession(), result: null }))
    await answerWith(doneSession())
    await screen.findByText(/That.s the practice done\./)
    await waitFor(() => expect(mockSpeak).toHaveBeenCalledTimes(1))
  })

  it("speaks the feedback and the next question as ONE utterance that says what the panel shows", async () => {
    await openSession()
    fireEvent.click(toggle()) // reads Q0
    mockSpeak.mockClear()

    await answerWith(midSession())
    await screen.findByText(Q1.prompt)
    await waitFor(() => expect(mockSpeak).toHaveBeenCalledTimes(1))

    const said = mockSpeak.mock.calls[0][0]
    const shown = panelSubstance(FEEDBACK_0)
    expect(shown).toEqual([FEEDBACK_0.noticed, FEEDBACK_0.tryThis, ADVOCACY])
    expect(said).toBe([...shown, Q1.prompt].join("\n\n"))
    // Not the small print, not the heading, not the question's framing note.
    expect(said).not.toContain(FEEDBACK_0.note as string)
    expect(said).not.toContain("One thing to try next time")
    expect(said).not.toContain(Q1.note as string)
  })

  it("says only the feedback after the last answer", async () => {
    await openSession(midSession())
    fireEvent.click(toggle()) // reads the open item
    mockSpeak.mockClear()

    mockGetRehearsal.mockResolvedValue(okData({ session: doneSession(), result: null }))
    await answerWith(doneSession())
    await screen.findByText(/That.s the practice done\./)
    await waitFor(() => expect(mockSpeak).toHaveBeenCalledTimes(1))

    const last = doneSession().turns[1].feedback as RehearsalFeedback
    expect(mockSpeak.mock.calls[0][0]).toBe(panelSubstance(last).join("\n\n"))
    expect(mockSpeak.mock.calls[0][0]).not.toContain(Q1.prompt)
  })

  it("speaks the warm wording, without repeating a line it already quotes", async () => {
    const warmQuoting: RehearsalFeedback = {
      ...FEEDBACK_0,
      phrasing: "specialist",
      statement: `${WARM} ${ADVOCACY}`,
    }
    await openSession(midSession(warmQuoting))
    fireEvent.click(toggle())

    const shown = panelSubstance(warmQuoting)
    expect(shown).toEqual([warmQuoting.statement])
    expect(mockSpeak).toHaveBeenCalledWith([...shown, Q1.prompt].join("\n\n"))
  })

  it("does not re-speak the feedback when Nova's rewrite lands", async () => {
    mockNarrationJob.mockResolvedValue(
      okData({
        jobId: "job-1",
        kind: "rehearsal",
        status: "complete" as const,
        result: {
          applied: true,
          turnIndex: 0,
          feedback: { ...FEEDBACK_0, statement: WARM, phrasing: "specialist" },
        },
      })
    )
    await openSession()
    fireEvent.click(toggle())
    mockSpeak.mockClear()

    await answerWith(midSession())
    expect(await screen.findByText(WARM)).toBeInTheDocument()
    // Spoken once, in the wording that was there first.
    expect(mockSpeak).toHaveBeenCalledTimes(1)
    expect(mockSpeak.mock.calls[0][0]).toContain(FEEDBACK_0.noticed)
    expect(mockSpeak.mock.calls[0][0]).not.toContain(WARM)
  })

  it("repeats nothing when the person stops without a new answer", async () => {
    await openSession(midSession())
    fireEvent.click(toggle())
    expect(mockSpeak).toHaveBeenCalledTimes(1)

    const stopped = { ...midSession(), status: "complete" as const }
    mockGetRehearsal.mockResolvedValue(okData({ session: stopped, result: null }))
    mockFinish.mockResolvedValue(okData(stopped))
    fireEvent.click(screen.getByRole("button", { name: /Stop here/ }))
    await screen.findByText(/That.s the practice done\./)
    expect(mockSpeak).toHaveBeenCalledTimes(1)
  })
})

// ── the microphone and the speaker ──────────────────────────────────────────

describe("Rehearse read-aloud — mic and speaker", () => {
  it("starting the mic stops any speech", async () => {
    await openSession()
    fireEvent.click(toggle())
    mockStopSpeaking.mockClear()
    fireEvent.click(screen.getByRole("button", { name: /Answer out loud/ }))
    expect(mockStopSpeaking).toHaveBeenCalled()
    expect(dictToggle).toHaveBeenCalled()
  })

  it("stopping the mic does not cut speech", async () => {
    dictState.listening = true
    await openSession()
    mockStopSpeaking.mockClear()
    fireEvent.click(screen.getByRole("button", { name: /Stop listening/ }))
    expect(mockStopSpeaking).not.toHaveBeenCalled()
  })

  it("speaks nothing while the mic is listening, and does not queue it for later", async () => {
    dictState.listening = true
    await openSession()
    fireEvent.click(toggle()) // on, but the person is speaking
    expect(mockSpeak).not.toHaveBeenCalled()

    // The mic closes. The item was consumed, not queued: nothing blurts out.
    dictState.listening = false
    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "x" } })
    expect(screen.getByRole("button", { name: /Answer out loud/ })).toBeInTheDocument()
    expect(mockSpeak).not.toHaveBeenCalled()

    // The next item is spoken normally.
    await answerWith(midSession())
    await waitFor(() => expect(mockSpeak).toHaveBeenCalledTimes(1))
  })

  it("stops speaking when the page goes away", async () => {
    const { unmount } = await openSession()
    mockStopSpeaking.mockClear()
    act(() => unmount())
    expect(mockStopSpeaking).toHaveBeenCalled()
  })
})
