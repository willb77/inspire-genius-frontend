/**
 * Rehearse — answering out loud (rehearse-voice PR 1).
 *
 * The microphone follows the home tile's R6-3 wiring: review-then-send. These
 * tests pin each mic item of the CSA's "Verification after" list:
 *
 *  - a final chunk lands in the box and is NEVER sent on its own;
 *  - the mic stops on send (and when the answer box goes away);
 *  - a fatal error shows the "microphone blocked" message;
 *  - an unsupported browser gets a DISABLED button, with the reason;
 *  - a supported one shows the disclosure line permanently.
 *
 * `useSpeechDictation` is mocked (jsdom has no Web Speech API); the rehearsal
 * itself runs the real `useRehearsal` over a stubbed service, like the main
 * Rehearse suite, so the send path is the one the page really uses.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import type { ReactNode } from "react"

import type {
  RehearsalAnswerResult,
  RehearsalFeedback,
  RehearsalQuestion,
  RehearsalSession,
} from "@/types/direction-setting"

const mockNavigate = jest.fn()
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => mockNavigate,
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

type DictOpts = { lang?: string; onFinal?: (c: string) => void; onError?: (c: string) => void }
const dictState = { supported: true, listening: false }
const dictStop = jest.fn()
const dictToggle = jest.fn()
const dictCalls: DictOpts[] = []
jest.mock("@/hooks/interview/useSpeechDictation", () => ({
  useSpeechDictation: (opts: DictOpts) => {
    dictCalls.push(opts)
    return { ...dictState, start: jest.fn(), stop: dictStop, toggle: dictToggle }
  },
}))

import {
  answerRehearsalQuestion,
  finishRehearsal,
  getRehearsal,
  getRehearsalNarrationJob,
} from "@/services/direction-setting/rehearsal.service"
import RehearsePage, { AnswerInput } from "../RehearsePage"

const mockGetRehearsal = getRehearsal as jest.MockedFunction<typeof getRehearsal>
const mockAnswer = answerRehearsalQuestion as jest.MockedFunction<typeof answerRehearsalQuestion>
const mockFinish = finishRehearsal as jest.MockedFunction<typeof finishRehearsal>
const mockNarrationJob = getRehearsalNarrationJob as jest.MockedFunction<
  typeof getRehearsalNarrationJob
>

// ── fixtures ────────────────────────────────────────────────────────────────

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
}

const FEEDBACK_0: RehearsalFeedback = {
  questionIndex: 0,
  noticed: "There is a real situation here and you say what you did in it.",
  tryThis: "Finish it. Say how it turned out.",
  youAlreadyHave: "You hold detail well under load.",
  statement: "There is a real situation here…",
  phrasing: "derived",
  branch: "no-outcome",
  note: "Practice, not assessment.",
}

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
  selfAdvocacy: [],
  sharedWithCoach: false,
  expiresAt: "2026-10-28T00:00:00Z",
  retentionDays: 90,
  note: "Practice, not assessment.",
  ...over,
})

const afterFirst = (answer: string) =>
  makeSession({
    status: "in_progress",
    questionIndex: 1,
    answered: 1,
    currentQuestion: Q1,
    turns: [
      { index: 0, question: Q0, answer, feedback: FEEDBACK_0, answeredAt: "2026-07-30T10:00:00Z" },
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

const openSession = async (session: RehearsalSession = makeSession()) => {
  mockGetRehearsal.mockResolvedValue(okData({ session, result: null }))
  const view = render(
    <Providers>
      <RehearsePage />
    </Providers>
  )
  await screen.findByText(/This transcript is yours/)
  return view
}

/** What the hook was last handed — the page's callbacks as of the latest render. */
const latestDict = () => dictCalls[dictCalls.length - 1]

const box = () => screen.getByLabelText("Your answer")

beforeEach(() => {
  jest.clearAllMocks()
  dictCalls.length = 0
  dictState.supported = true
  dictState.listening = false
  mockNarrationJob.mockResolvedValue(
    okData({
      jobId: "job-1",
      kind: "rehearsal",
      status: "complete" as const,
      result: { applied: false, reason: "no-op" },
    })
  )
})

// ── review-then-send ────────────────────────────────────────────────────────

describe("Rehearse mic — review-then-send", () => {
  it("is a live button that toggles dictation when the browser supports it", async () => {
    await openSession()
    const mic = screen.getByRole("button", { name: /Answer out loud/ })
    expect(mic).toBeEnabled()
    expect(mic).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(mic)
    expect(dictToggle).toHaveBeenCalledTimes(1)
  })

  it("appends each final chunk to the box and never sends it on its own", async () => {
    await openSession()
    fireEvent.change(box(), { target: { value: "We shipped it" } })

    act(() => latestDict().onFinal?.("last spring"))
    expect(box()).toHaveValue("We shipped it last spring")
    act(() => latestDict().onFinal?.("and it held."))
    expect(box()).toHaveValue("We shipped it last spring and it held.")

    // Nothing reached the server: a heard phrase is a draft, not an answer.
    expect(mockAnswer).not.toHaveBeenCalled()
  })

  it("starts an empty box with the chunk itself, not a leading space", async () => {
    await openSession()
    act(() => latestDict().onFinal?.("Hello"))
    expect(box()).toHaveValue("Hello")
  })

  it("sends what the person reviewed when they press the button, and stops the mic", async () => {
    await openSession()
    act(() => latestDict().onFinal?.("We shipped the migration"))
    fireEvent.change(box(), { target: { value: "We shipped the migration last spring." } })

    dictStop.mockClear()
    mockAnswer.mockResolvedValue(okData(answerResult(afterFirst("We shipped the migration last spring."))))
    fireEvent.click(screen.getByRole("button", { name: /Try this answer/ }))

    expect(dictStop).toHaveBeenCalled()
    await waitFor(() =>
      expect(mockAnswer).toHaveBeenCalledWith("reh-1", "We shipped the migration last spring.")
    )
    expect(await screen.findByText(Q1.prompt)).toBeInTheDocument()
    expect(box()).toHaveValue("")
  })

  it("stops the mic on a blank send too", async () => {
    await openSession()
    dictStop.mockClear()
    mockAnswer.mockResolvedValue(okData(answerResult(afterFirst(""))))
    fireEvent.click(screen.getByRole("button", { name: /Nothing came to mind/ }))
    expect(dictStop).toHaveBeenCalled()
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledWith("reh-1", ""))
  })

  it("stops the mic when the answer box goes away (stopping the rehearsal)", async () => {
    await openSession(afterFirst("first"))
    dictStop.mockClear()
    const stopped = afterFirst("first")
    stopped.status = "complete"
    mockGetRehearsal.mockResolvedValue(okData({ session: stopped, result: null }))
    mockFinish.mockResolvedValue(okData(stopped))
    fireEvent.click(screen.getByRole("button", { name: /Stop here/ }))

    expect(await screen.findByText(/That.s the practice done\./)).toBeInTheDocument()
    await waitFor(() => expect(dictStop).toHaveBeenCalled())
  })

  it("says it is listening while the mic is open", async () => {
    dictState.listening = true
    await openSession()
    const mic = screen.getByRole("button", { name: /Stop listening/ })
    expect(mic).toHaveAttribute("aria-pressed", "true")
    expect(box()).toHaveAttribute("placeholder", "Listening…")
    expect(screen.getByRole("status")).toHaveTextContent("Listening…")
  })
})

// ── blocked, unsupported, disclosure ────────────────────────────────────────

describe("Rehearse mic — blocked, unsupported and the disclosure line", () => {
  it("shows the blocked message on a fatal error, and clears it on the next try", async () => {
    await openSession()
    expect(screen.queryByTestId("rehearse-mic-blocked")).not.toBeInTheDocument()

    act(() => latestDict().onError?.("not-allowed"))
    expect(screen.getByTestId("rehearse-mic-blocked")).toHaveTextContent(
      "Microphone blocked — allow it in your browser settings."
    )
    // A status, not an alert: the typed path still works and nothing failed.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /Answer out loud/ }))
    expect(screen.queryByTestId("rehearse-mic-blocked")).not.toBeInTheDocument()
    expect(dictToggle).toHaveBeenCalledTimes(1)
  })

  it("shows the disclosure line permanently when voice typing is available", async () => {
    await openSession()
    expect(screen.getByTestId("rehearse-mic-note")).toHaveTextContent(
      "Voice typing uses your browser's speech service."
    )
    expect(screen.queryByTestId("rehearse-mic-unsupported")).not.toBeInTheDocument()
  })

  it("disables the button with a reason in a browser without speech recognition", async () => {
    dictState.supported = false
    await openSession()
    const mic = screen.getByRole("button", { name: /Answer out loud/ })
    expect(mic).toBeDisabled()
    const reason = screen.getByTestId("rehearse-mic-unsupported")
    expect(reason).toHaveTextContent(
      "Voice input isn't supported in this browser — please type your answer."
    )
    expect(mic).toHaveAttribute("aria-describedby", reason.id)
    // No claim about a speech service that is not being used.
    expect(screen.queryByTestId("rehearse-mic-note")).not.toBeInTheDocument()
    fireEvent.click(mic)
    expect(dictToggle).not.toHaveBeenCalled()
  })

  it("dictates in the UI language", async () => {
    window.localStorage.setItem("i18nextLng", "es")
    try {
      await openSession()
      expect(latestDict().lang).toBe("es")
    } finally {
      window.localStorage.removeItem("i18nextLng")
    }
  })
})

// ── the exported component without a microphone ─────────────────────────────

describe("AnswerInput without a voice prop", () => {
  it("renders no microphone button at all", () => {
    render(<AnswerInput value="" onChange={jest.fn()} onSubmit={jest.fn()} />)
    expect(screen.queryByRole("button", { name: /Answer out loud/ })).not.toBeInTheDocument()
    expect(screen.queryByTestId("rehearse-mic-note")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Nothing came to mind/ })).toBeEnabled()
  })
})
