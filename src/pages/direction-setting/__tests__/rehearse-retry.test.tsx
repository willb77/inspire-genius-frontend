/**
 * Rehearse — "Try that one again" and "A strong answer here covers".
 *
 * Pins the frontend half of rehearse-retry:
 *
 *  - the retry button is an ALLOWLIST gate: shown only when the session says
 *    `canRetry: true`, hidden when the flag is false or absent (an engine that
 *    predates retries does not send it);
 *  - a retry shows the LAST question answered, marked as another go, in the same
 *    answer box, and sends `retry: true`; a normal answer sends no retry field;
 *  - cancel returns to the current question with its draft intact;
 *  - the retry's feedback, and Nova's rewrite of it, land on the retry — not on
 *    the first answer to the same question — and read-aloud speaks it once;
 *  - `covers` renders only when present;
 *  - the transcript groups attempts under one question with unique keys, and a
 *    legacy turn with no `attempt` renders as it always has.
 *
 * The service is stubbed, not the hook: these drive the real `useRehearsal`.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import type { ReactNode } from "react"

import type {
  RehearsalAnswerResult,
  RehearsalFeedback,
  RehearsalQuestion,
  RehearsalSession,
  RehearsalTurn,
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

jest.mock("@/hooks/interview/useSpeechDictation", () => ({
  useSpeechDictation: () => ({
    supported: true,
    listening: false,
    start: jest.fn(),
    stop: jest.fn(),
    toggle: jest.fn(),
  }),
}))

const mockSpeak = jest.fn<Promise<void>, [string]>(() => Promise.resolve())
jest.mock("@/hooks/useTTS", () => ({
  MERIDIAN_VOICE: "shimmer",
  useTTS: () => ({ speak: mockSpeak, stop: jest.fn() }),
}))

import {
  answerRehearsalQuestion,
  getRehearsal,
  getRehearsalNarrationJob,
} from "@/services/direction-setting/rehearsal.service"
import RehearsePage from "../RehearsePage"

const mockGetRehearsal = getRehearsal as jest.MockedFunction<typeof getRehearsal>
const mockAnswer = answerRehearsalQuestion as jest.MockedFunction<typeof answerRehearsalQuestion>
const mockNarrationJob = getRehearsalNarrationJob as jest.MockedFunction<
  typeof getRehearsalNarrationJob
>

// ── fixtures ────────────────────────────────────────────────────────────────

const okData = <T,>(data: T) => ({ status: true, data })

const esc = (txt: string) => txt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/**
 * The new strings ship through `t(key, englishDefault)` and are NOT yet in
 * `public/locales/en` — adding English alone would fail the i18n parity gate,
 * so all seven locales land together in a follow-up. The jest i18n mock returns
 * the bare key for a key it cannot find, so match either; these tests keep
 * passing unchanged once the locale PR lands.
 */
const copy = (key: string, en: string) => new RegExp(`^(?:${esc(en)}|rehearse\\.${key})$`)
const TRY_AGAIN = copy("tryThatOneAgain", "Try that one again")
const ANOTHER_GO = copy("anotherGo", "Another go at this one")
const BACK_TO_CURRENT = copy("backToCurrentQuestion", "Back to the current question")
const NEVER_MIND = copy("neverMind", "Never mind")
const COVERS_HEADING = copy("strongAnswerCovers", "A strong answer here covers")
const ATTEMPT = /^(?:Attempt \d+|rehearse\.attemptN)$/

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

const feedback = (over: Partial<RehearsalFeedback> = {}): RehearsalFeedback => ({
  questionIndex: 0,
  noticed: "There is a real situation here.",
  tryThis: "Finish it. Say how it turned out.",
  youAlreadyHave: null,
  statement: "There is a real situation here. Finish it.",
  phrasing: "derived",
  ...over,
})

const FIRST = feedback()
const RETRY_FB = feedback({
  noticed: "This time you said how it ended.",
  tryThis: "Keep the ending — it is the part they remember.",
})
const COVERS = [
  "When and where it happened, what you did, and how it ended.",
  "Keep it under two minutes.",
]

const turn = (over: Partial<RehearsalTurn> = {}): RehearsalTurn => ({
  index: 0,
  question: Q0,
  answer: "first",
  feedback: FIRST,
  answeredAt: "2026-07-30T10:00:00Z",
  ...over,
})

const session = (over: Partial<RehearsalSession> = {}): RehearsalSession => ({
  rehearsalId: "reh-1",
  status: "in_progress",
  questionIndex: 1,
  questionCount: 2,
  answered: 1,
  currentQuestion: Q1,
  questions: [Q0, Q1],
  turns: [turn()],
  roleTitle: null,
  selfAdvocacy: [],
  sharedWithCoach: false,
  expiresAt: null,
  retentionDays: 90,
  note: "Practice, not assessment.",
  ...over,
})

const retriedTurn = turn({ answer: "second go", feedback: RETRY_FB, attempt: 2 })

const afterRetry = (over: Partial<RehearsalSession> = {}) =>
  session({ canRetry: true, turns: [turn({ attempt: 1 }), retriedTurn], ...over })

const answerResult = (s: RehearsalSession, jobId = "job-1"): RehearsalAnswerResult => ({
  turn: s.turns[s.turns.length - 1],
  session: s,
  narrationJobId: jobId,
})

const Providers = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
  >
    <MemoryRouter>{children}</MemoryRouter>
  </QueryClientProvider>
)

const openSession = async (s: RehearsalSession) => {
  mockGetRehearsal.mockResolvedValue(okData({ session: s, result: null }))
  const view = render(
    <Providers>
      <RehearsePage />
    </Providers>
  )
  await screen.findByText(/This transcript is yours/)
  return view
}

const retryButton = () => screen.queryByRole("button", { name: TRY_AGAIN })

beforeEach(() => {
  jest.clearAllMocks()
  try { localStorage.clear() } catch { /* jsdom always has it */ }
  mockNarrationJob.mockResolvedValue(
    okData({
      jobId: "job-1",
      kind: "rehearsal",
      status: "complete" as const,
      result: { applied: false, reason: "no-op" },
    })
  )
})

// ── the gate ────────────────────────────────────────────────────────────────

describe("Try that one again — the canRetry allowlist", () => {
  it("is hidden when the session carries no canRetry (an engine that predates it)", async () => {
    await openSession(session())
    expect(screen.getByText("On that answer")).toBeInTheDocument()
    expect(retryButton()).toBeNull()
  })

  it("is hidden when canRetry is false", async () => {
    await openSession(session({ canRetry: false }))
    expect(retryButton()).toBeNull()
  })

  it("is shown under 'On that answer' when canRetry is true", async () => {
    await openSession(session({ canRetry: true }))
    const card = screen.getByText("On that answer").closest(".border-primary\\/30") as HTMLElement
    expect(within(card).getByRole("button", { name: TRY_AGAIN })).toBeInTheDocument()
  })

  it("is offered on the complete screen too when canRetry is true", async () => {
    await openSession(
      session({ status: "complete", questionIndex: 2, currentQuestion: null, canRetry: true })
    )
    expect(screen.getByText(/That.s the practice done\./)).toBeInTheDocument()
    expect(retryButton()).toBeInTheDocument()
  })

  it("is not offered on a complete screen whose canRetry is absent", async () => {
    await openSession(session({ status: "complete", questionIndex: 2, currentQuestion: null }))
    expect(retryButton()).toBeNull()
  })
})

// ── retrying ────────────────────────────────────────────────────────────────

describe("Try that one again — the retry", () => {
  it("shows the previous question as another go, focuses the box, and sends retry: true", async () => {
    await openSession(session({ canRetry: true }))
    fireEvent.click(retryButton() as HTMLElement)

    const box = screen.getByTestId("rehearse-retry")
    expect(within(box).getByText(ANOTHER_GO)).toBeInTheDocument()
    expect(within(box).getByText(Q0.prompt)).toBeInTheDocument()
    expect(screen.queryByText(Q1.prompt)).toBeNull()
    const input = within(box).getByLabelText("Your answer")
    expect(input).toHaveFocus()
    // The mic and review-then-send are the same answer box.
    expect(within(box).getByRole("button", { name: /Answer out loud/ })).toBeInTheDocument()
    // No second offer while already retrying.
    expect(retryButton()).toBeNull()

    mockAnswer.mockResolvedValue(okData(answerResult(afterRetry())))
    fireEvent.change(input, { target: { value: "second go" } })
    fireEvent.click(within(box).getByRole("button", { name: "Try this answer" }))
    await waitFor(() =>
      expect(mockAnswer).toHaveBeenCalledWith("reh-1", "second go", { retry: true })
    )

    // The retry's feedback shows like any other, and the page is back on the
    // current question.
    expect(await screen.findByText(RETRY_FB.noticed)).toBeInTheDocument()
    expect(await screen.findByText(Q1.prompt)).toBeInTheDocument()
    expect(screen.queryByTestId("rehearse-retry")).toBeNull()
    expect(screen.getByLabelText("Your answer")).toHaveValue("")
  })

  it("a normal answer sends no retry field", async () => {
    await openSession(session({ canRetry: true }))
    mockAnswer.mockResolvedValue(
      okData(answerResult(session({ status: "complete", currentQuestion: null, questionIndex: 2 })))
    )
    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "plain" } })
    fireEvent.click(screen.getByRole("button", { name: "Try this answer" }))
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledWith("reh-1", "plain"))
    expect(mockAnswer.mock.calls[0]).toHaveLength(2)
  })

  it("cancel returns to the current question with its draft intact", async () => {
    await openSession(session({ canRetry: true }))
    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "half typed" } })
    fireEvent.click(retryButton() as HTMLElement)
    expect(screen.getByLabelText("Your answer")).toHaveValue("")

    fireEvent.click(screen.getByRole("button", { name: BACK_TO_CURRENT }))
    expect(screen.queryByTestId("rehearse-retry")).toBeNull()
    expect(screen.getByText(Q1.prompt)).toBeInTheDocument()
    expect(screen.getByLabelText("Your answer")).toHaveValue("half typed")
    expect(mockAnswer).not.toHaveBeenCalled()
  })

  it("retries from the complete screen, which stays complete", async () => {
    const done = session({ status: "complete", questionIndex: 2, currentQuestion: null, canRetry: true })
    await openSession(done)
    fireEvent.click(retryButton() as HTMLElement)
    const box = screen.getByTestId("rehearse-retry")
    expect(within(box).getByText(Q0.prompt)).toBeInTheDocument()
    expect(within(box).getByRole("button", { name: NEVER_MIND })).toBeInTheDocument()

    const doneAfter = afterRetry({ status: "complete", questionIndex: 2, currentQuestion: null })
    mockGetRehearsal.mockResolvedValue(okData({ session: doneAfter, result: null }))
    mockAnswer.mockResolvedValue(okData(answerResult(doneAfter)))
    fireEvent.click(within(box).getByRole("button", { name: "Nothing came to mind" }))
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledWith("reh-1", "", { retry: true }))
    expect(await screen.findByText(RETRY_FB.noticed)).toBeInTheDocument()
    expect(screen.getByText(/That.s the practice done\./)).toBeInTheDocument()
  })

  it("a refused retry (409) says so and the offer goes once the session is re-read", async () => {
    await openSession(session({ canRetry: true }))
    fireEvent.click(retryButton() as HTMLElement)
    mockGetRehearsal.mockResolvedValue(okData({ session: session({ canRetry: false }), result: null }))
    mockAnswer.mockRejectedValue({ response: { status: 409 } })
    fireEvent.click(screen.getByRole("button", { name: "Nothing came to mind" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("That one can't be tried again here.")
    await waitFor(() => expect(screen.queryByTestId("rehearse-retry")).toBeNull())
    expect(retryButton()).toBeNull()
    expect(screen.getByText(Q1.prompt)).toBeInTheDocument()
  })
})

// ── the rewrite and read-aloud on a retry ───────────────────────────────────

describe("Try that one again — Nova's rewrite and read-aloud", () => {
  const WARM_RETRY = "That landed — you finished on how it turned out."

  it("lands the retry's rewrite on the retry, and speaks the retry once with the current question", async () => {
    mockNarrationJob.mockResolvedValue(
      okData({
        jobId: "job-2",
        kind: "rehearsal",
        status: "complete" as const,
        // No `attempt` from the engine: the hook falls back to the attempt the
        // job was started for.
        result: {
          applied: true,
          turnIndex: 0,
          feedback: { ...RETRY_FB, statement: WARM_RETRY, phrasing: "specialist" },
        },
      })
    )
    localStorage.setItem("rehearse_read_aloud", "true")
    await openSession(session({ canRetry: true }))
    fireEvent.click(retryButton() as HTMLElement)
    expect(mockSpeak).not.toHaveBeenCalled()

    mockAnswer.mockResolvedValue(okData(answerResult(afterRetry(), "job-2")))
    fireEvent.click(screen.getByRole("button", { name: "Nothing came to mind" }))

    expect(await screen.findByText(WARM_RETRY)).toBeInTheDocument()
    expect(mockSpeak).toHaveBeenCalledTimes(1)
    const said = mockSpeak.mock.calls[0][0]
    expect(said).toBe([RETRY_FB.noticed, RETRY_FB.tryThis, Q1.prompt].join("\n\n"))
    expect(said).not.toContain(Q0.prompt)
    expect(said).not.toContain(WARM_RETRY)
  })

  it("an attempt-1 rewrite does not shadow the retry's own feedback", async () => {
    mockNarrationJob.mockResolvedValue(
      okData({
        jobId: "job-1",
        kind: "rehearsal",
        status: "complete" as const,
        result: {
          applied: true,
          turnIndex: 0,
          attempt: 1,
          feedback: { ...FIRST, statement: "Warm words about the FIRST go.", phrasing: "specialist" },
        },
      })
    )
    await openSession(session({ canRetry: true }))
    // Answer → narration for attempt 1 would land; now retry.
    fireEvent.click(retryButton() as HTMLElement)
    mockAnswer.mockResolvedValue(okData(answerResult(afterRetry(), "job-1")))
    fireEvent.click(screen.getByRole("button", { name: "Nothing came to mind" }))
    expect(await screen.findByText(RETRY_FB.noticed)).toBeInTheDocument()
    await waitFor(() => expect(mockNarrationJob).toHaveBeenCalled())
    expect(screen.queryByText("Warm words about the FIRST go.")).toBeNull()
  })
})

// ── covers ──────────────────────────────────────────────────────────────────

describe("A strong answer here covers", () => {
  it("renders the lines under the feedback when covers is present", async () => {
    await openSession(session({ turns: [turn({ feedback: feedback({ covers: COVERS }) })] }))
    const list = screen.getByTestId("rehearse-covers")
    expect(within(list).getByText(COVERS_HEADING)).toBeInTheDocument()
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual(COVERS)
  })

  it("renders nothing extra when covers is absent", async () => {
    await openSession(session())
    expect(screen.queryByText(COVERS_HEADING)).toBeNull()
    expect(screen.queryByTestId("rehearse-covers")).toBeNull()
  })

  it("renders nothing extra when covers is empty", async () => {
    await openSession(session({ turns: [turn({ feedback: feedback({ covers: [] }) })] }))
    expect(screen.queryByTestId("rehearse-covers")).toBeNull()
  })

  it("keeps the covers lines when Nova's rewrite lands without them", async () => {
    mockNarrationJob.mockResolvedValue(
      okData({
        jobId: "job-1",
        kind: "rehearsal",
        status: "complete" as const,
        result: {
          applied: true,
          turnIndex: 1,
          feedback: feedback({ questionIndex: 1, statement: "Warmer.", phrasing: "specialist" }),
        },
      })
    )
    await openSession(session())
    const next = session({
      status: "complete",
      questionIndex: 2,
      currentQuestion: null,
      turns: [turn(), turn({ index: 1, question: Q1, feedback: feedback({ questionIndex: 1, covers: COVERS }) })],
    })
    mockGetRehearsal.mockResolvedValue(okData({ session: next, result: null }))
    mockAnswer.mockResolvedValue(okData(answerResult(next)))
    fireEvent.click(screen.getByRole("button", { name: "Nothing came to mind" }))
    expect(await screen.findByText("Warmer.")).toBeInTheDocument()
    expect(screen.getByTestId("rehearse-covers")).toBeInTheDocument()
  })
})

// ── transcript ──────────────────────────────────────────────────────────────

describe("Transcript — attempts grouped per question", () => {
  const complete = (turns: RehearsalTurn[]) =>
    session({ status: "complete", questionIndex: 2, currentQuestion: null, answered: 2, turns })

  it("groups two attempts on index 0 under one question, with no duplicate keys", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {})
    try {
      await openSession(
        complete([
          turn({ attempt: 1 }),
          retriedTurn,
          turn({ index: 1, question: Q1, answer: "third", attempt: 1 }),
        ])
      )
      const rows = screen.getAllByTestId("rehearse-transcript-question")
      expect(rows).toHaveLength(2)
      expect(within(rows[0]).getByText(Q0.prompt)).toBeInTheDocument()
      // Both goes sit under the one question, each labelled, in the order given.
      const order = within(rows[0])
        .getAllByText((_, el) => el?.tagName === "P")
        .map((p) => (ATTEMPT.test(p.textContent ?? "") ? "label" : p.textContent))
      expect(order).toEqual([
        Q0.prompt,
        "label", "first", FIRST.tryThis,
        "label", "second go", RETRY_FB.tryThis,
      ])
      // A single answer is not labelled.
      expect(within(rows[1]).queryByText(ATTEMPT)).toBeNull()
      // The counter is the server's, per question — not the turn count.
      expect(screen.getByText("You answered 2 of the 2 questions.")).toBeInTheDocument()
      const keyWarnings = errors.mock.calls.filter((c) =>
        c.some((a) => typeof a === "string" && a.includes("same key"))
      )
      expect(keyWarnings).toEqual([])
    } finally {
      errors.mockRestore()
    }
  })

  it("renders a legacy transcript (no attempt field) as before: one row per question, no labels", async () => {
    await openSession(
      complete([turn(), turn({ index: 1, question: Q1, answer: "", feedback: feedback({ questionIndex: 1 }) })])
    )
    const rows = screen.getAllByTestId("rehearse-transcript-question")
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText(Q0.prompt)).toBeInTheDocument()
    expect(within(rows[0]).getByText("first")).toBeInTheDocument()
    expect(within(rows[1]).getByText("You left this one blank.")).toBeInTheDocument()
    expect(screen.queryByText(ATTEMPT)).toBeNull()
  })
})
