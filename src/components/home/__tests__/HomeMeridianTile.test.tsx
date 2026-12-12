/**
 * @jest-environment jsdom
 *
 * HOME-4 — the self-scoped Meridian tile. What is pinned here:
 * - transport is `useMeridianChat` with NO `surface` (self grounding, like the
 *   user chat page), and a failed turn renders `role="alert"`;
 * - New Chat moves to a new session key; it is refused mid-turn;
 * - History keeps loading / error / empty / rows apart, and reopening a row is
 *   the chat page's existing deep link (`state.conversationId`);
 * - every answer invalidates the conversation list Home and History read;
 * - Prep Me is a link when entitled to Lumen and a greyed button WITH its
 *   reason when not; Documents links to the library;
 * - Export is the self variant;
 * - a person the minor gate holds on chat sees the gate's notice, not the chat
 *   and not the transport error.
 */
import { act, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { MeridianChatOptions } from "@/hooks/agents/useMeridianChat"

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { token: "tok", fullName: "Ada L", email: "ada@example.test" } }),
}))

type ChatState = { isProcessing: boolean; partial: string; error: string | null }
const chatState: ChatState = { isProcessing: false, partial: "", error: null }
const mockSend = jest.fn(() => Promise.resolve())
const mockClearError = jest.fn()
const chatCalls: MeridianChatOptions[] = []
jest.mock("@/hooks/agents/useMeridianChat", () => ({
  useMeridianChat: (opts: MeridianChatOptions) => {
    chatCalls.push(opts)
    return { send: mockSend, clearError: mockClearError, isPushConnected: false, ...chatState }
  },
}))

type ConvState = { data?: unknown; isLoading: boolean; isError: boolean }
let convState: ConvState = { data: undefined, isLoading: false, isError: false }
const convCalls: unknown[][] = []
jest.mock("@/hooks/agents/useAgentConversation", () => ({
  useAgentConversation: (...args: unknown[]) => {
    convCalls.push(args)
    return convState
  },
}))

let minorData: unknown = undefined
jest.mock("@/hooks/useMinorConsent", () => ({
  useMinorConsentStatus: () => ({ data: minorData }),
}))

let lumenAccess = { hasAccess: true, isLoading: false }
jest.mock("@/verticals/core", () => ({
  useVerticalAccess: (key: string) => {
    if (key !== "lumen") throw new Error(`unexpected vertical ${key}`)
    return lumenAccess
  },
}))

const exportProps: Array<Record<string, unknown>> = []
jest.mock("@/components/manager/development/MeridianExportMenu", () => ({
  MeridianExportMenu: (props: Record<string, unknown>) => {
    exportProps.push(props)
    return <button type="button" data-testid="export-menu">Export</button>
  },
}))

jest.mock("@/components/user/chat/AssistantMarkdown", () => ({
  __esModule: true,
  default: ({ text }: { text: string }) => <div data-testid="assistant-md">{text}</div>,
}))

type DictState = { supported: boolean; listening: boolean }
const dictState: DictState = { supported: true, listening: false }
const dictStop = jest.fn()
const dictToggle = jest.fn()
const dictCalls: Array<{ onFinal?: (c: string) => void; onError?: (c: string) => void }> = []
jest.mock("@/hooks/interview/useSpeechDictation", () => ({
  useSpeechDictation: (opts: { onFinal?: (c: string) => void; onError?: (c: string) => void }) => {
    dictCalls.push(opts)
    return { ...dictState, start: jest.fn(), stop: dictStop, toggle: dictToggle }
  },
}))

const mockSpeak = jest.fn(() => Promise.resolve())
const mockStopSpeaking = jest.fn()
jest.mock("@/hooks/useTTS", () => ({
  MERIDIAN_VOICE: "shimmer",
  useTTS: () => ({ speak: mockSpeak, stop: mockStopSpeaking }),
}))

import { HomeMeridianTile } from "../HomeMeridianTile"

function ChatPageProbe() {
  const location = useLocation()
  return <div data-testid="chat-page">{JSON.stringify(location.state)}</div>
}

function renderTile() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = jest.spyOn(client, "invalidateQueries")
  const utils = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/home"]}>
        <Routes>
          <Route path="/home" element={<HomeMeridianTile />} />
          <Route path="/meridian/chat" element={<ChatPageProbe />} />
          <Route path="/dashboard" element={<div data-testid="coaches-page" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...utils, invalidate }
}

function lastChat(): MeridianChatOptions {
  return chatCalls[chatCalls.length - 1]
}

beforeEach(() => {
  jest.clearAllMocks()
  chatCalls.length = 0
  convCalls.length = 0
  exportProps.length = 0
  chatState.isProcessing = false
  chatState.partial = ""
  chatState.error = null
  dictState.supported = true
  dictState.listening = false
  dictCalls.length = 0
  convState = { data: undefined, isLoading: false, isError: false }
  minorData = undefined
  lumenAccess = { hasAccess: true, isLoading: false }
  try { localStorage.removeItem("meridian_voice") } catch { /* */ }
})

describe("header", () => {
  it("captions the tile 'Chat' under Meridian", () => {
    renderTile()
    expect(screen.getByRole("heading", { name: "Meridian" })).toBeInTheDocument()
    expect(screen.getByTestId("home-meridian-caption")).toHaveTextContent(/^Chat$/)
    expect(screen.queryByText(/Ask about this member/i)).not.toBeInTheDocument()
  })
})

describe("transport", () => {
  it("uses useMeridianChat with the caller's token and NO surface", () => {
    renderTile()
    const opts = lastChat()
    expect(opts.accessToken).toBe("tok")
    expect(opts.sessionKey).toMatch(/^home:/)
    expect(opts.context).toBeUndefined()
  })

  it("sends the typed message, shows it, and clears the input", () => {
    renderTile()
    fireEvent.change(screen.getByTestId("home-meridian-input"), { target: { value: "  Plan my week  " } })
    fireEvent.click(screen.getByTestId("home-meridian-send"))
    expect(mockSend).toHaveBeenCalledWith("Plan my week")
    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(screen.getByText("Plan my week")).toBeInTheDocument()
    expect(screen.getByTestId("home-meridian-input")).toHaveValue("")
  })

  it("does not send a blank message", () => {
    renderTile()
    fireEvent.change(screen.getByTestId("home-meridian-input"), { target: { value: "   " } })
    fireEvent.submit(screen.getByTestId("home-meridian-input").closest("form") as HTMLFormElement)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it("does not send while a turn is in flight", () => {
    chatState.isProcessing = true
    renderTile()
    fireEvent.change(screen.getByTestId("home-meridian-input"), { target: { value: "again" } })
    fireEvent.submit(screen.getByTestId("home-meridian-input").closest("form") as HTMLFormElement)
    expect(mockSend).not.toHaveBeenCalled()
    expect(screen.getByTestId("home-meridian-thinking")).toHaveTextContent("Thinking…")
  })

  it("renders partial content while the turn runs", () => {
    chatState.isProcessing = true
    chatState.partial = "Half an answer"
    renderTile()
    expect(screen.getByTestId("home-meridian-thinking")).toHaveTextContent("Half an answer")
  })

  it("renders an answer and invalidates the conversation list Home and History read", () => {
    const { invalidate } = renderTile()
    act(() => {
      lastChat().onAssistant?.("Here is a plan.", {} as never)
    })
    expect(screen.getByTestId("assistant-md")).toHaveTextContent("Here is a plan.")
    // The prefix MeridianChat invalidates and HomeV2/HistoryDropdown read.
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["agent", "conversation", "meridian"], exact: false })
  })

  it("says a failed turn failed, with role=alert, and can dismiss it", () => {
    chatState.error = "Couldn't reach Meridian. Check your connection and try again."
    renderTile()
    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent("Couldn't reach Meridian")
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }))
    expect(mockClearError).toHaveBeenCalled()
  })
})

describe("New Chat", () => {
  it("moves to a new session key and clears the transcript", () => {
    renderTile()
    const before = lastChat().sessionKey
    fireEvent.change(screen.getByTestId("home-meridian-input"), { target: { value: "first" } })
    fireEvent.click(screen.getByTestId("home-meridian-send"))
    expect(screen.getByText("first")).toBeInTheDocument()

    fireEvent.click(screen.getByTestId("home-meridian-new-chat"))
    const after = lastChat().sessionKey
    expect(after).toMatch(/^home:/)
    expect(after).not.toBe(before)
    expect(screen.queryByText("first")).not.toBeInTheDocument()
    expect(mockClearError).toHaveBeenCalled()
  })

  it("is refused while a turn is in flight", () => {
    chatState.isProcessing = true
    renderTile()
    const before = lastChat().sessionKey
    const button = screen.getByTestId("home-meridian-new-chat")
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(lastChat().sessionKey).toBe(before)
  })
})

describe("History", () => {
  function openHistory() {
    fireEvent.click(screen.getByTestId("home-meridian-history"))
  }

  it("reads the caller's Meridian conversations with HomeV2's page/limit (one cache entry)", () => {
    renderTile()
    expect(convCalls[0]).toEqual(["meridian", { page: 1, limit: 20 }])
  })

  it("is closed until asked for, and toggles aria-expanded", () => {
    renderTile()
    const button = screen.getByTestId("home-meridian-history")
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(screen.queryByTestId("home-meridian-history-panel")).not.toBeInTheDocument()
    openHistory()
    expect(button).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByTestId("home-meridian-history-panel")).toBeInTheDocument()
  })

  it("shows loading as loading", () => {
    convState = { data: undefined, isLoading: true, isError: false }
    renderTile()
    openHistory()
    expect(screen.getByTestId("home-meridian-history-loading")).toBeInTheDocument()
    expect(screen.queryByTestId("home-meridian-history-empty")).not.toBeInTheDocument()
  })

  it("shows a failed read as a failure, not as 'none'", () => {
    convState = { data: undefined, isLoading: false, isError: true }
    renderTile()
    openHistory()
    expect(screen.getByTestId("home-meridian-history-error")).toHaveAttribute("role", "alert")
    expect(screen.queryByTestId("home-meridian-history-empty")).not.toBeInTheDocument()
  })

  it("shows an honest empty state", () => {
    convState = { data: { data: { conversations: [] } }, isLoading: false, isError: false }
    renderTile()
    openHistory()
    expect(screen.getByTestId("home-meridian-history-empty")).toHaveTextContent("No earlier conversations yet.")
  })

  it("lists conversations and reopens one in the chat page via state.conversationId", () => {
    convState = {
      data: {
        data: {
          conversations: [
            { id: "c-1", title: "Monday prep" },
            { id: "c-2", title: "  " },
            { id: "", title: "dropped: no id" },
          ],
        },
      },
      isLoading: false,
      isError: false,
    }
    renderTile()
    openHistory()
    const rows = screen.getAllByTestId("home-meridian-history-row")
    expect(rows.map((r) => r.textContent)).toEqual(["Monday prep", "Untitled conversation"])
    fireEvent.click(rows[0])
    expect(screen.getByTestId("chat-page")).toHaveTextContent('{"conversationId":"c-1"}')
  })
})

describe("Prep Me and Documents", () => {
  it("Prep Me links to Lumen Moments when entitled", () => {
    renderTile()
    expect(screen.getByTestId("home-meridian-prep-me")).toHaveAttribute("href", "/vertical/lumen/moments")
  })

  it("Prep Me is greyed WITH its reason when not entitled", () => {
    lumenAccess = { hasAccess: false, isLoading: false }
    renderTile()
    const button = screen.getByTestId("home-meridian-prep-me")
    expect(button.tagName).toBe("BUTTON")
    expect(button).toBeDisabled()
    expect(button).not.toHaveAttribute("href")
    expect(button).toHaveAttribute("title", "Prep Me is part of Lumen, which isn't on your account.")
    expect(button).toHaveAccessibleDescription("Prep Me is part of Lumen, which isn't on your account.")
  })

  it("Prep Me says it is checking while entitlement loads", () => {
    lumenAccess = { hasAccess: false, isLoading: true }
    renderTile()
    expect(screen.getByTestId("home-meridian-prep-me")).toBeDisabled()
    expect(screen.getByTestId("home-meridian-prep-me-reason")).toHaveTextContent("Checking your access…")
  })

  it("Documents links to the Document Library", () => {
    renderTile()
    expect(screen.getByTestId("home-meridian-documents")).toHaveAttribute("href", "/documents")
  })
})

describe("Export", () => {
  it("is the self variant, named for the caller, over the on-screen turns", () => {
    renderTile()
    fireEvent.change(screen.getByTestId("home-meridian-input"), { target: { value: "hello" } })
    fireEvent.click(screen.getByTestId("home-meridian-send"))
    const props = exportProps[exportProps.length - 1]
    expect(props.variant).toBe("self")
    expect(props.memberName).toBe("Ada L")
    expect(props.turns).toEqual([{ role: "user", content: "hello" }])
  })
})

describe("minor gate", () => {
  it("a person held on chat sees the gate's notice — no chat, no transport error", () => {
    minorData = { enabled: true, surfaces: { chat: { allowed: false, message: "Chat is paused for your account." } } }
    chatState.error = "Couldn't reach Meridian. Check your connection and try again."
    renderTile()
    expect(screen.getByTestId("home-meridian-minor-gate")).toHaveTextContent("Chat is paused for your account.")
    expect(screen.queryByTestId("home-meridian-input")).not.toBeInTheDocument()
    expect(screen.queryByTestId("home-meridian-error")).not.toBeInTheDocument()
    expect(screen.queryByText(/Couldn't reach Meridian/)).not.toBeInTheDocument()
    expect(screen.getByTestId("home-meridian-new-chat")).toBeDisabled()
  })

  it("uses its own wording when the server gave none", () => {
    minorData = { enabled: true, surfaces: { chat: { allowed: false, message: null } } }
    renderTile()
    expect(screen.getByTestId("home-meridian-minor-gate")).toHaveTextContent("Chat isn't available on your account yet.")
  })

  it("an allowed person, or the switch off, gets the chat as normal", () => {
    minorData = { enabled: true, surfaces: { chat: { allowed: true, message: null } } }
    renderTile()
    expect(screen.queryByTestId("home-meridian-minor-gate")).not.toBeInTheDocument()
    expect(screen.getByTestId("home-meridian-input")).toBeInTheDocument()
  })

  it("the switch off (enabled: false) does not gate even if a surface says refused", () => {
    minorData = { enabled: false, surfaces: { chat: { allowed: false, message: "x" } } }
    renderTile()
    expect(screen.queryByTestId("home-meridian-minor-gate")).not.toBeInTheDocument()
  })
})

describe("Open full chat (HOME-5)", () => {
  // jest.setup mocks @/lib/agentApi globally; drive the Agent Engine toggle there.
  const engine = jest.requireMock("@/lib/agentApi").useAgentEngine as jest.Mock

  it("opens the chat page carrying the menu row's state — autoLoadPrism included", () => {
    engine.mockReturnValue(true)
    renderTile()
    const link = screen.getByTestId("home-meridian-open-full-chat")
    expect(link).toHaveAttribute("href", "/meridian/chat")
    fireEvent.click(link)
    expect(screen.getByTestId("chat-page")).toHaveTextContent('{"autoLoadPrism":true}')
  })

  it("with the Agent Engine off, follows the menu row to Chat with Coaches", () => {
    engine.mockReturnValue(false)
    renderTile()
    const link = screen.getByTestId("home-meridian-open-full-chat")
    expect(link).toHaveAttribute("href", "/dashboard")
    fireEvent.click(link)
    expect(screen.getByTestId("coaches-page")).toBeInTheDocument()
  })

  it("is offered even to a person the minor gate holds on chat — the route's own gate decides there", () => {
    engine.mockReturnValue(true)
    minorData = { enabled: true, surfaces: { chat: { allowed: false, message: "Held." } } }
    renderTile()
    expect(screen.getByTestId("home-meridian-open-full-chat")).toHaveAttribute("href", "/meridian/chat")
  })
})

describe("voice typing (R6-3)", () => {
  const lastDict = () => dictCalls[dictCalls.length - 1]

  it("renders the mic and the disclosure line when the browser supports it", () => {
    renderTile()
    const mic = screen.getByTestId("home-meridian-mic")
    expect(mic).toBeEnabled()
    expect(mic).toHaveAttribute("type", "button")
    expect(mic).toHaveAttribute("aria-pressed", "false")
    expect(screen.getByTestId("home-meridian-mic-note")).toHaveTextContent("Voice typing uses your browser's speech service.")
    fireEvent.click(mic)
    expect(dictToggle).toHaveBeenCalledTimes(1)
  })

  it("appends a final chunk to the input and does NOT send it", () => {
    renderTile()
    act(() => lastDict().onFinal?.("hello"))
    act(() => lastDict().onFinal?.("there"))
    expect(screen.getByTestId("home-meridian-input")).toHaveValue("hello there")
    expect(mockSend).not.toHaveBeenCalled()
  })

  it("stops dictation when Send is pressed", () => {
    renderTile()
    act(() => lastDict().onFinal?.("hello"))
    fireEvent.click(screen.getByTestId("home-meridian-send"))
    expect(dictStop).toHaveBeenCalled()
    expect(mockSend).toHaveBeenCalledWith("hello")
  })

  it("stops dictation on New Chat", () => {
    renderTile()
    fireEvent.click(screen.getByRole("button", { name: /new chat/i }))
    expect(dictStop).toHaveBeenCalled()
  })

  it("shows a disabled mic with the reason, and no disclosure, when unsupported", () => {
    dictState.supported = false
    renderTile()
    const mic = screen.getByTestId("home-meridian-mic")
    expect(mic).toBeDisabled()
    expect(mic).toHaveAttribute("aria-label", "Voice input isn't supported in this browser — please type.")
    expect(screen.queryByTestId("home-meridian-mic-note")).not.toBeInTheDocument()
  })

  it("says the microphone is blocked when the hook reports not-allowed, and clears it on the next tap", () => {
    renderTile()
    expect(screen.queryByTestId("home-meridian-mic-blocked")).not.toBeInTheDocument()
    act(() => lastDict().onError?.("not-allowed"))
    expect(screen.getByTestId("home-meridian-mic-blocked")).toHaveTextContent("Microphone blocked — allow it in your browser settings.")
    expect(screen.getByTestId("home-meridian-mic-blocked")).toHaveAttribute("role", "status")
    fireEvent.click(screen.getByTestId("home-meridian-mic"))
    expect(screen.queryByTestId("home-meridian-mic-blocked")).not.toBeInTheDocument()
  })

  it("announces listening, and swaps the placeholder", () => {
    dictState.listening = true
    renderTile()
    expect(screen.getByTestId("home-meridian-mic")).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByTestId("home-meridian-mic-live")).toHaveTextContent("Listening…")
    expect(screen.getByTestId("home-meridian-input")).toHaveAttribute("placeholder", "Listening…")
  })

  it("hides the mic with the form for a minor the gate holds", () => {
    minorData = { enabled: true, surfaces: { chat: { allowed: false, message: "Not yet." } } }
    renderTile()
    expect(screen.queryByTestId("home-meridian-mic")).not.toBeInTheDocument()
  })
})

describe("spoken replies (meridian_voice)", () => {
  const settle = (text: string) => act(() => { lastChat().onAssistant?.(text, {} as never) })

  it("is OFF when the key is absent, and nothing is spoken", () => {
    renderTile()
    const btn = screen.getByTestId("home-meridian-audio")
    expect(btn).toHaveAttribute("aria-pressed", "false")
    expect(btn).toHaveAccessibleName("Read replies aloud")
    settle("Hello")
    expect(mockSpeak).not.toHaveBeenCalled()
  })

  it("toggling on writes 'true' and speaks the next settled reply once", () => {
    renderTile()
    fireEvent.click(screen.getByTestId("home-meridian-audio"))
    expect(localStorage.getItem("meridian_voice")).toBe("true")
    expect(screen.getByTestId("home-meridian-audio")).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByTestId("home-meridian-audio")).toHaveAccessibleName("Stop reading replies aloud")
    settle("First answer")
    expect(mockSpeak).toHaveBeenCalledTimes(1)
    expect(mockSpeak).toHaveBeenCalledWith("First answer")
    // Unrelated re-renders (typing, opening History) must not re-speak it.
    fireEvent.change(screen.getByTestId("home-meridian-input"), { target: { value: "next" } })
    fireEvent.click(screen.getByTestId("home-meridian-history"))
    expect(mockSpeak).toHaveBeenCalledTimes(1)
  })

  it("toggling off writes 'false' and stops speech", () => {
    localStorage.setItem("meridian_voice", "true")
    renderTile()
    mockStopSpeaking.mockClear()
    fireEvent.click(screen.getByTestId("home-meridian-audio"))
    expect(localStorage.getItem("meridian_voice")).toBe("false")
    expect(mockStopSpeaking).toHaveBeenCalled()
    settle("Quiet now")
    expect(mockSpeak).not.toHaveBeenCalled()
  })

  it("a stored 'true' starts on", () => {
    localStorage.setItem("meridian_voice", "true")
    renderTile()
    expect(screen.getByTestId("home-meridian-audio")).toHaveAttribute("aria-pressed", "true")
    settle("Spoken at once")
    expect(mockSpeak).toHaveBeenCalledWith("Spoken at once")
  })

  it("never speaks the in-flight partial reply", () => {
    localStorage.setItem("meridian_voice", "true")
    chatState.isProcessing = true
    chatState.partial = "Half an answ"
    renderTile()
    expect(mockSpeak).not.toHaveBeenCalled()
  })

  it("is hidden along with the chat when the minor gate refuses chat", () => {
    minorData = { enabled: true, surfaces: { chat: { allowed: false, reason: "x" } } }
    renderTile()
    expect(screen.queryByTestId("home-meridian-audio")).not.toBeInTheDocument()
  })
})
