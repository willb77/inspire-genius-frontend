/**
 * @jest-environment jsdom
 *
 * MeridianDevelopmentPanel — the manager's Meridian panel on a member dossier.
 *
 * The two behaviours pinned here are the two that failed in production:
 *
 *  1. a question is sent over the **async-jobs** transport, carrying
 *     `surface: "team_development"` and the member id — the agent-engine reads
 *     both in `app/profile/surface_grounding.py` to ground the reply in the
 *     MEMBER's PRISM. Drop them and Meridian answers about the manager,
 *     fluently, under the member's name;
 *  2. a transport failure is **rendered**. The predecessor of this panel
 *     discarded the error frame, so a send that reached nothing looked exactly
 *     like a question waiting to be answered — which is how a tier-wide outage
 *     stayed invisible.
 */

/* ---- Module mocks (hoisted) ---- */
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { id: "mgr-1", token: "t" }, isAuthenticated: true }),
}))

const mockSend = jest.fn()
const mockClearError = jest.fn()
let chatState: { isProcessing: boolean; partial: string; error: string | null } = {
  isProcessing: false,
  partial: "",
  error: null,
}
let capturedOptions: Record<string, unknown> = {}
jest.mock("@/hooks/agents/useMeridianChat", () => ({
  useMeridianChat: (opts: Record<string, unknown>) => {
    capturedOptions = opts
    return {
      send: mockSend,
      isProcessing: chatState.isProcessing,
      partial: chatState.partial,
      error: chatState.error,
      clearError: mockClearError,
      isPushConnected: true,
    }
  },
}))

const mockSaveChat = jest.fn()
const mockGoalSession = jest.fn()
let mockHistory: Array<{ role: "user" | "assistant"; content: string; createdAt?: string }> = []
let mockHiddenTurns = 0
let mockHistLoading = false
let mockHistError = false
jest.mock("@/hooks/manager/development", () => ({
  useLearningPlan: () => ({ mutate: jest.fn() }),
  useCreateMilestone: () => ({ mutate: jest.fn() }),
  useGoalSession: () => ({ mutate: mockGoalSession, isPending: false }),
  useDossierChat: () => ({ data: mockHistory, isLoading: mockHistLoading, isError: mockHistError }),
  useDossierChatHiddenTurns: () => ({ data: mockHiddenTurns }),
  useSaveChatMessage: () => ({ mutate: mockSaveChat }),
}))

let dictState: { supported: boolean; listening: boolean } = { supported: true, listening: false }
const dictStop = jest.fn()
const dictToggle = jest.fn()
const dictCalls: Array<{ onFinal?: (c: string) => void; onError?: (c: string) => void }> = []
jest.mock("@/hooks/interview/useSpeechDictation", () => ({
  useSpeechDictation: (opts: { onFinal?: (c: string) => void; onError?: (c: string) => void }) => {
    dictCalls.push(opts)
    return { ...dictState, start: jest.fn(), stop: dictStop, toggle: dictToggle }
  },
}))

const mockSpeak = jest.fn()
const mockStopSpeaking = jest.fn()
const mockInvalidate = jest.fn()
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQueryClient: () => ({ invalidateQueries: mockInvalidate }),
}))
// The real DocumentsDropdown has its own suite (Radix menus do not open reliably in jsdom);
// here we pin how the panel WIRES it: what it is given and what it does with the choice.
const ATTACH_A = "11111111-1111-4111-8111-111111111111"
const ATTACH_B = "22222222-2222-4222-8222-222222222222"
jest.mock("@/components/meridian/DocumentsDropdown", () => ({
  __esModule: true,
  default: ({ selectedIds, onChange, onUpload }: { selectedIds: string[]; onChange: (ids: string[]) => void; onUpload?: () => void }) => (
    <div data-testid="documents-dropdown">
      <span data-testid="dd-selected">{selectedIds.join(",")}</span>
      <button onClick={() => onChange([...selectedIds, ATTACH_A])}>pick-a</button>
      <button onClick={() => onChange([...selectedIds, ATTACH_B])}>pick-b</button>
      {onUpload ? <button onClick={onUpload}>upload-a-document</button> : null}
    </div>
  ),
}))
jest.mock("@/components/user/documents/UploadDocumentsModal", () => ({
  __esModule: true,
  default: ({ open }: { open: boolean }) => (open ? <div data-testid="upload-modal" /> : null),
}))
const mockAudioCtl = { pause: jest.fn(), resume: jest.fn(), skip: jest.fn(), seekBy: jest.fn(), unlock: jest.fn() }
let mockAudioState = { isPlaying: false, isPaused: false, isAutoplayBlocked: false, queueLength: 0, synthesizing: false }
jest.mock("../useReplyAudio", () => ({
  useReplyAudio: () => ({ speak: mockSpeak, stop: mockStopSpeaking, ...mockAudioCtl, ...mockAudioState }),
}))

// react-markdown is ESM-only and jest's CJS runtime cannot parse it. The stub
// marks what reached the shared renderer, which is what walk F3 is about.
jest.mock("@/components/user/chat/AssistantMarkdown", () => ({
  __esModule: true,
  default: ({ text }: { text: string }) => <div data-testid="assistant-markdown">{text}</div>,
}))

import { StrictMode } from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"

import { MeridianDevelopmentPanel } from "../MeridianDevelopmentPanel"

// jsdom doesn't implement Element.scrollTo — the panel autoscrolls on new turns.
beforeAll(() => {
  Element.prototype.scrollTo = jest.fn()
})

function renderPanel() {
  return render(
    <MeridianDevelopmentPanel
      memberId="member-1"
      memberName="Ben B"
      tab="profile"
      goals={[{ goalId: "g1", title: "Lead a release" }]}
      gaps={[{ gapId: "gap1", competency: "Delegation" }]}
    />,
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  mockHistory = []
  mockHiddenTurns = 0
  mockHistLoading = false
  mockHistError = false
  dictState = { supported: true, listening: false }
  dictCalls.length = 0
  try { localStorage.removeItem("meridian_voice") } catch { /* none */ }
  chatState = { isProcessing: false, partial: "", error: null }
  capturedOptions = {}
})

describe("MeridianDevelopmentPanel — walk F3: Meridian's markdown is rendered, not printed", () => {
  it("sends an assistant turn through the shared markdown renderer", () => {
    mockHistory = [
      { role: "user", content: "what should **I** avoid" },
      { role: "assistant", content: "**Avoid:** micromanaging" },
    ]
    renderPanel()
    const rendered = screen.getAllByTestId("assistant-markdown")
    expect(rendered).toHaveLength(1)
    expect(rendered[0]).toHaveTextContent("**Avoid:** micromanaging")
  })

  it("keeps the viewer's own words as plain text", () => {
    mockHistory = [{ role: "user", content: "what should **I** avoid" }]
    renderPanel()
    expect(screen.queryByTestId("assistant-markdown")).toBeNull()
    expect(screen.getByText("what should **I** avoid")).toBeInTheDocument()
  })

  it("renders a streaming partial through the markdown renderer too", () => {
    chatState = { isProcessing: true, partial: "**Avoid:** micro", error: null }
    renderPanel()
    expect(screen.getByTestId("assistant-markdown")).toHaveTextContent("**Avoid:** micro")
  })
})

describe("MeridianDevelopmentPanel", () => {
  it("grounds the conversation in the member, not the manager", () => {
    renderPanel()
    expect(capturedOptions.sessionKey).toBe("member-1")
    expect(capturedOptions.context).toMatchObject({
      surface: "team_development",
      member_id: "member-1",
      member_name: "Ben B",
    })
  })

  it("forwards real goal and gap ids so a proposed action can't invent one", () => {
    renderPanel()
    expect(capturedOptions.context).toMatchObject({
      goals: [{ goalId: "g1", title: "Lead a release" }],
      gaps: [{ gapId: "gap1", competency: "Delegation" }],
    })
  })

  it("sends the manager's question and persists the turn", () => {
    renderPanel()
    const input = screen.getByLabelText(/ask meridian about this member/i)
    fireEvent.change(input, { target: { value: "can ben do sales" } })
    fireEvent.click(screen.getByRole("button", { name: /^send$/i }))

    expect(mockSend).toHaveBeenCalledWith("can ben do sales", { active_tab: "profile" })
    expect(mockSaveChat).toHaveBeenCalledWith({ role: "user", content: "can ben do sales" })
    expect(screen.getByText("can ben do sales")).toBeInTheDocument()
  })

  it("renders a transport failure instead of swallowing it", () => {
    chatState = { isProcessing: false, partial: "", error: "Failed to process message" }
    renderPanel()
    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent("Failed to process message")
  })

  it("lets the manager dismiss the failure", () => {
    chatState = { isProcessing: false, partial: "", error: "Failed to process message" }
    renderPanel()
    fireEvent.click(screen.getByRole("button", { name: /dismiss/i }))
    expect(mockClearError).toHaveBeenCalled()
  })

  it("shows a thinking state while a turn is in flight", () => {
    chatState = { isProcessing: true, partial: "", error: null }
    renderPanel()
    expect(screen.getAllByText(/thinking/i).length).toBeGreaterThan(0)
  })

  it("renders partial content when the server streams progress", () => {
    chatState = { isProcessing: true, partial: "Ben leans analytical", error: null }
    renderPanel()
    expect(screen.getByText(/ben leans analytical/i)).toBeInTheDocument()
  })

  it("does not claim a socket is connected — the socket does not carry the question", () => {
    renderPanel()
    expect(screen.queryByText(/^connected$/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/connecting/i)).not.toBeInTheDocument()
  })
})

describe("goals not shared (Goals offering, Phase 4)", () => {
  it("says the member has not shared their goals, in a sentence", () => {
    render(
      <MeridianDevelopmentPanel memberId="m1" memberName="Mark Tully" tab="goals" goals={[]} gaps={[]} goalsNotShared />,
    )
    expect(screen.getByTestId("meridian-goals-not-shared")).toHaveTextContent(
      "Mark Tully has not shared their goals with you, so Meridian cannot see them either.",
    )
  })

  it("says nothing when goals are shared", () => {
    render(<MeridianDevelopmentPanel memberId="m1" memberName="Mark Tully" tab="goals" goals={[]} gaps={[]} />)
    expect(screen.queryByTestId("meridian-goals-not-shared")).not.toBeInTheDocument()
  })
})

describe('"Start growth conversation" seeds a real turn (TDS-4b)', () => {
  // The button used to be `setTab("goals")` and nothing else: it opened a tab
  // and started no conversation. What matters is that the seed goes over the
  // SAME path as a typed question — so it is persisted, it appears in the
  // transcript, and a failure is rendered rather than swallowed.
  function renderWithSeed(seedRequest?: number, memberName = "Dana Whitfield") {
    return render(
      <MeridianDevelopmentPanel
        memberId="member-1"
        memberName={memberName}
        tab="profile"
        goals={[]}
        gaps={[]}
        seedRequest={seedRequest}
      />,
    )
  }

  it("sends an opening turn naming the member when the request arrives", () => {
    const { rerender } = renderWithSeed(0)
    expect(mockSend).not.toHaveBeenCalled()
    rerender(
      <MeridianDevelopmentPanel
        memberId="member-1"
        memberName="Dana Whitfield"
        tab="profile"
        goals={[]}
        gaps={[]}
        seedRequest={1}
      />,
    )
    expect(mockSend).toHaveBeenCalledTimes(1)
    const [text, ctx] = mockSend.mock.calls[0]
    expect(text).toMatch(/growth conversation with Dana Whitfield/)
    expect(ctx).toEqual({ active_tab: "profile" })
  })

  it("persists the seeded turn and shows it, like any other question", () => {
    renderWithSeed(1)
    expect(mockSaveChat).toHaveBeenCalledWith({
      role: "user",
      content: expect.stringContaining("growth conversation with Dana Whitfield"),
    })
    expect(screen.getByText(/growth conversation with Dana Whitfield/)).toBeInTheDocument()
  })

  it("sends once per request, not once per render", () => {
    const { rerender } = renderWithSeed(1)
    expect(mockSend).toHaveBeenCalledTimes(1)
    rerender(
      <MeridianDevelopmentPanel memberId="member-1" memberName="Dana Whitfield" tab="goals" goals={[]} gaps={[]} seedRequest={1} />,
    )
    expect(mockSend).toHaveBeenCalledTimes(1)
    rerender(
      <MeridianDevelopmentPanel memberId="member-1" memberName="Dana Whitfield" tab="goals" goals={[]} gaps={[]} seedRequest={2} />,
    )
    expect(mockSend).toHaveBeenCalledTimes(2)
  })

  it("does not send when no conversation was asked for", () => {
    renderWithSeed(undefined)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it("falls back to 'this member' rather than addressing a blank name", () => {
    renderWithSeed(1, "  ")
    expect(mockSend.mock.calls[0][0]).toMatch(/growth conversation with this member/)
  })

  // The ref-guard's real job. React StrictMode runs an effect setup, cleanup and
  // setup again on the same fiber in development, so without the guard one press
  // sends the opening turn twice — two questions, two persisted rows, and the
  // manager asked for one.
  it("sends once even when the effect is invoked twice for the same request", () => {
    render(
      <StrictMode>
        <MeridianDevelopmentPanel
          memberId="member-1"
          memberName="Dana Whitfield"
          tab="profile"
          goals={[]}
          gaps={[]}
          seedRequest={1}
        />
      </StrictMode>,
    )
    expect(mockSend).toHaveBeenCalledTimes(1)
  })

  it("a seeded turn that failed says so — it does not sit there looking sent", () => {
    chatState = { isProcessing: false, partial: "", error: "Meridian couldn't answer that." }
    renderWithSeed(1)
    expect(screen.getByRole("alert")).toHaveTextContent("Meridian couldn't answer that.")
  })
})

it("offers prompts on the Notes tab — the prompt lookup is indexed, not defaulted", () => {
  render(<MeridianDevelopmentPanel memberId="m1" memberName="Dana Whitfield" tab="notes" goals={[]} gaps={[]} />)
  expect(screen.getByRole("button", { name: /turn my last observation into a plan/i })).toBeInTheDocument()
})

describe("Export (T2)", () => {
  it("shows Export in the tile header, disabled while the conversation is empty", () => {
    renderPanel()
    expect(screen.getByTestId("meridian-export-trigger")).toBeDisabled()
  })

  it("enables Export once there is a conversation on screen", () => {
    renderPanel()
    fireEvent.change(screen.getByLabelText(/ask meridian about this member/i), { target: { value: "Hello" } })
    fireEvent.click(screen.getByRole("button", { name: /send/i }))
    expect(screen.getByTestId("meridian-export-trigger")).toBeEnabled()
  })
})

// 2026-10-29: "Continue session" posted a Summit "resume" that growth recorded
// as an invite and that nobody could see. It now picks up the manager's saved
// conversation about the member, and touches no goal session.
describe("Continue session", () => {
  it("is disabled when there is no earlier conversation", () => {
    renderPanel()
    expect(screen.getByRole("button", { name: "Continue session" })).toBeDisabled()
  })

  it("picks up the saved conversation: focuses the input and starts no goal session", () => {
    mockHistory = [
      { role: "user", content: "How is Ben doing?" },
      { role: "assistant", content: "Steady progress on delegation." },
    ]
    renderPanel()
    expect(screen.getByText("Steady progress on delegation.")).toBeInTheDocument()
    const btn = screen.getByRole("button", { name: "Continue session" })
    expect(btn).toBeEnabled()
    fireEvent.click(btn)
    expect(screen.getByRole("textbox", { name: "Ask Meridian about this member" })).toHaveFocus()
    expect(mockGoalSession).not.toHaveBeenCalled()
  })
})

// D-15 history: hide. Turns written before the member withdrew sharing are not
// returned; the panel says so rather than showing a shorter history as whole.
describe("history hidden after sharing was withdrawn (D-15)", () => {
  it("says so when the server held turns back", () => {
    mockHiddenTurns = 3
    renderPanel()
    expect(screen.getByTestId("meridian-history-hidden")).toHaveTextContent(
      "Earlier messages are hidden because Ben B has since stopped sharing with you.",
    )
  })

  it("says nothing when no turn was held back", () => {
    renderPanel()
    expect(screen.queryByTestId("meridian-history-hidden")).not.toBeInTheDocument()
  })
})

// 2026-12-14 (Bill): the member page carries the same controls as the user's own
// Meridian tile — New Chat, History, read-aloud, Export, Open full chat. The
// DATA differs (the member's, never the practitioner's); the controls do not.
describe("same controls as the user tile", () => {
  it("renders the toolbar: New Chat, History, read-aloud, Export", () => {
    renderPanel()
    const bar = screen.getByRole("group", { name: "Meridian actions" })
    expect(bar).toContainElement(screen.getByTestId("member-meridian-new-chat"))
    expect(bar).toContainElement(screen.getByTestId("member-meridian-history"))
    expect(bar).toContainElement(screen.getByTestId("member-meridian-audio"))
    expect(bar).toContainElement(screen.getByTestId("meridian-export-trigger"))
  })

  it("New Chat clears the screen and starts a fresh session, still grounded in the member", () => {
    mockHistory = [
      { role: "user", content: "How is Ben doing?" },
      { role: "assistant", content: "Steady progress on delegation." },
    ]
    renderPanel()
    expect(screen.getByText("Steady progress on delegation.")).toBeInTheDocument()
    fireEvent.click(screen.getByTestId("member-meridian-new-chat"))
    expect(screen.queryByText("Steady progress on delegation.")).not.toBeInTheDocument()
    expect(capturedOptions.sessionKey).toBe("member-1:1")
    expect(capturedOptions.context).toMatchObject({ surface: "team_development", member_id: "member-1" })
  })

  it("New Chat is disabled while a turn is in flight", () => {
    chatState = { isProcessing: true, partial: "", error: null }
    renderPanel()
    expect(screen.getByTestId("member-meridian-new-chat")).toBeDisabled()
  })

  it("History brings the saved conversation about THIS member back after New Chat", () => {
    mockHistory = [
      { role: "user", content: "How is Ben doing?" },
      { role: "assistant", content: "Steady progress on delegation." },
    ]
    renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-new-chat"))
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    fireEvent.click(screen.getByTestId("member-meridian-history-row-0"))
    expect(screen.getByText("Steady progress on delegation.")).toBeInTheDocument()
  })

  it("History lists each saved conversation and reopens ONLY the one clicked", () => {
    const at = (min: number) => new Date(Date.UTC(2026, 0, 1, 9, 0) + min * 60_000).toISOString()
    mockHistory = [
      { role: "user", content: "Older topic question", createdAt: at(0) },
      { role: "assistant", content: "Older answer.", createdAt: at(1) },
      { role: "user", content: "Newer topic question", createdAt: at(200) },
      { role: "assistant", content: "Newer answer.", createdAt: at(201) },
    ]
    renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-new-chat"))
    expect(screen.getByTestId("member-meridian-history")).toHaveTextContent("History (2)")
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    expect(screen.getByTestId("member-meridian-history-row-2")).toHaveTextContent("Newer topic question")
    expect(screen.getByTestId("member-meridian-history-row-0")).toHaveTextContent("Older topic question")
    fireEvent.click(screen.getByTestId("member-meridian-history-row-0"))
    expect(screen.getByText("Older answer.")).toBeInTheDocument()
    expect(screen.queryByText("Newer answer.")).not.toBeInTheDocument()
  })

  it("closes the History list when the viewer opens another client", () => {
    mockHistory = [{ role: "user", content: "Question", createdAt: "2026-01-01T09:00:00.000Z" }]
    const props = { memberName: "Dana Whitfield", tab: "goals" as const, goals: [], gaps: [] }
    const { rerender } = render(<MeridianDevelopmentPanel memberId="member-1" {...props} />)
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    expect(screen.getByTestId("member-meridian-history-panel")).toBeInTheDocument()
    rerender(<MeridianDevelopmentPanel memberId="member-2" {...props} />)
    expect(screen.queryByTestId("member-meridian-history-panel")).toBeNull()
  })

  it("History keeps loading, failed and empty apart", () => {
    mockHistLoading = true
    const { unmount } = renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    expect(screen.getByTestId("member-meridian-history-loading")).toBeInTheDocument()
    unmount()
    mockHistLoading = false
    mockHistError = true
    const second = renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    expect(screen.getByTestId("member-meridian-history-error")).toBeInTheDocument()
    expect(screen.queryByTestId("member-meridian-history-empty")).toBeNull()
    second.unmount()
    mockHistError = false
    renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    expect(screen.getByTestId("member-meridian-history-empty")).toBeInTheDocument()
  })

  it("read-aloud is off by default and persists the choice", () => {
    renderPanel()
    const audio = screen.getByTestId("member-meridian-audio")
    expect(audio).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(audio)
    expect(audio).toHaveAttribute("aria-pressed", "true")
    expect(localStorage.getItem("meridian_voice")).toBe("true")
  })

  it("does not read the saved last reply aloud when the page opens with read-aloud on", () => {
    localStorage.setItem("meridian_voice", "true")
    mockHistory = [
      { role: "user", content: "How is Ben doing?" },
      { role: "assistant", content: "Steady progress on delegation." },
    ]
    renderPanel()
    expect(screen.getByText("Steady progress on delegation.")).toBeInTheDocument()
    expect(mockSpeak).not.toHaveBeenCalled()
  })

  it("does not read the saved reply aloud when History reloads it, but speaks a NEW reply", () => {
    localStorage.setItem("meridian_voice", "true")
    mockHistory = [
      { role: "user", content: "How is Ben doing?" },
      { role: "assistant", content: "Steady progress on delegation." },
    ]
    renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-new-chat"))
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    fireEvent.click(screen.getByTestId("member-meridian-history-row-0"))
    expect(mockSpeak).not.toHaveBeenCalled()
    act(() => { (capturedOptions.onAssistant as (c: string) => void)("A fresh answer.") })
    expect(mockSpeak).toHaveBeenCalledWith("A fresh answer.")
  })

  it("Open full chat enlarges the SAME panel only when clicked, and closes again", () => {
    renderPanel()
    const panel = screen.getByTestId("meridian-member-panel")
    expect(panel).toHaveAttribute("data-expanded", "false")
    expect(screen.queryByTestId("meridian-full-chat-backdrop")).toBeNull()
    fireEvent.click(screen.getByTestId("member-meridian-open-full"))
    expect(screen.getByTestId("meridian-member-panel")).toHaveAttribute("data-expanded", "true")
    expect(screen.getByTestId("meridian-full-chat-backdrop")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "Meridian full chat" })).toHaveAttribute("aria-modal", "true")
    // Layering is pinned by class because jsdom cannot paint: the shadcn dropdown
    // (Export) portals to body at z-50, so the panel must be z-50 (and later in the
    // DOM than the menu would be) and the backdrop BELOW it. Above z-50 the Export
    // menu would open behind the panel.
    expect(screen.getByTestId("meridian-full-chat-backdrop").className).toContain("z-40")
    expect(screen.getByTestId("meridian-member-panel").className).toContain("z-50")
    expect(screen.getByTestId("meridian-member-panel").className).not.toMatch(/z-\[/)
    expect(screen.getByTestId("meridian-full-chat-backdrop").className).not.toMatch(/z-\[/)
    // Rendered at the document root, above the page's own layers (not inside the page).
    expect(screen.getByRole("dialog", { name: "Meridian full chat" }).parentElement).toBe(document.body)
    expect(screen.getByRole("textbox", { name: "Ask Meridian about this member" })).toHaveFocus()
    fireEvent.keyDown(window, { key: "Escape" })
    expect(screen.getByTestId("meridian-member-panel")).toHaveAttribute("data-expanded", "false")
  })
})

describe("New Chat before the saved history finishes loading", () => {
  it("is not refilled by the late history", () => {
    mockHistory = []
    const { rerender } = renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-new-chat"))
    mockHistory = [
      { role: "user", content: "How is Ben doing?" },
      { role: "assistant", content: "Steady progress on delegation." },
    ]
    rerender(
      <MeridianDevelopmentPanel memberId="member-1" memberName="Ben B" tab="profile" goals={[]} gaps={[]} />,
    )
    expect(screen.queryByText("Steady progress on delegation.")).not.toBeInTheDocument()
  })
})

describe("voice input", () => {
  it("shows a mic button that toggles dictation", () => {
    renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-mic"))
    expect(dictToggle).toHaveBeenCalledTimes(1)
  })

  it("puts a final chunk in the box and NEVER sends it", () => {
    renderPanel()
    const input = screen.getByRole("textbox", { name: "Ask Meridian about this member" })
    act(() => { dictCalls[dictCalls.length - 1].onFinal?.("how is ben doing") })
    expect(input).toHaveValue("how is ben doing")
    act(() => { dictCalls[dictCalls.length - 1].onFinal?.("on delegation") })
    expect(input).toHaveValue("how is ben doing on delegation")
    expect(mockSend).not.toHaveBeenCalled()
  })

  it("stops dictation when a message is sent", () => {
    renderPanel()
    fireEvent.change(screen.getByRole("textbox", { name: "Ask Meridian about this member" }), { target: { value: "Hi" } })
    fireEvent.click(screen.getByRole("button", { name: /send/i }))
    expect(dictStop).toHaveBeenCalled()
  })

  it("says so when the microphone is blocked", () => {
    renderPanel()
    act(() => { dictCalls[dictCalls.length - 1].onError?.("not-allowed") })
    expect(screen.getByTestId("member-meridian-mic-blocked")).toBeInTheDocument()
  })

  it("shows a disabled mic with a reason when the browser can't dictate", () => {
    dictState = { supported: false, listening: false }
    renderPanel()
    expect(screen.getByTestId("member-meridian-mic")).toBeDisabled()
  })
})

describe("Prep Me", () => {
  it("sends ONE opening turn about this member, still grounded in the member", () => {
    renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-prep-me"))
    expect(mockSend).toHaveBeenCalledTimes(1)
    const [text] = mockSend.mock.calls[0]
    expect(text).toMatch(/Prep me for my next session with Ben B/)
    expect(capturedOptions.context).toMatchObject({ surface: "team_development", member_id: "member-1" })
    expect(mockSaveChat).toHaveBeenCalledWith(expect.objectContaining({ role: "user" }))
  })

  it("is disabled while a turn is in flight", () => {
    chatState = { isProcessing: true, partial: "", error: null }
    renderPanel()
    expect(screen.getByTestId("member-meridian-prep-me")).toBeDisabled()
  })
})


describe("Attach your own files (Documents dropdown)", () => {
  const pick = (name: string) => fireEvent.click(screen.getByRole("button", { name }))

  it("shows the Documents dropdown and the next-question note once something is chosen", () => {
    renderPanel()
    expect(screen.getByTestId("documents-dropdown")).toBeInTheDocument()
    expect(screen.queryByTestId("member-meridian-attached")).not.toBeInTheDocument()
    pick("pick-a")
    expect(screen.getByTestId("member-meridian-attached")).toHaveTextContent(/next question only/i)
  })

  it("sends the chosen ids on that ONE turn, still grounded in the member, then clears them", () => {
    renderPanel()
    pick("pick-a")
    fireEvent.change(screen.getByRole("textbox", { name: "Ask Meridian about this member" }), { target: { value: "What should I raise?" } })
    fireEvent.click(screen.getByRole("button", { name: /^send$/i }))
    expect(mockSend).toHaveBeenCalledTimes(1)
    const [, ctx, opts] = mockSend.mock.calls[0]
    expect(opts).toEqual({ fileIds: [ATTACH_A] })
    expect(capturedOptions.context).toMatchObject({ surface: "team_development", member_id: "member-1" })
    expect(ctx).toMatchObject({ active_tab: "profile" })
    expect(screen.getByTestId("dd-selected")).toHaveTextContent("")
    fireEvent.change(screen.getByRole("textbox", { name: "Ask Meridian about this member" }), { target: { value: "And then?" } })
    fireEvent.click(screen.getByRole("button", { name: /^send$/i }))
    expect(mockSend.mock.calls[1]).toHaveLength(2)
  })

  it("switching to another client clears the attachment (the panel is reused across clients)", () => {
    const { rerender } = renderPanel()
    pick("pick-a")
    expect(screen.getByTestId("member-meridian-attached")).toBeInTheDocument()
    rerender(<MeridianDevelopmentPanel memberId="member-2" memberName="Cy C" tab="profile" goals={[]} gaps={[]} />)
    expect(screen.queryByTestId("member-meridian-attached")).not.toBeInTheDocument()
  })

  it("Remove drops the attachment, and New Chat clears it", () => {
    renderPanel()
    pick("pick-b")
    fireEvent.click(screen.getByTestId("member-meridian-attached-clear"))
    expect(screen.queryByTestId("member-meridian-attached")).not.toBeInTheDocument()
    pick("pick-b")
    expect(screen.getByTestId("member-meridian-attached")).toBeInTheDocument()
    fireEvent.click(screen.getByTestId("member-meridian-new-chat"))
    expect(screen.queryByTestId("member-meridian-attached")).not.toBeInTheDocument()
  })

  it("Upload a document opens the upload modal (the same modal as the full chat)", () => {
    renderPanel()
    expect(screen.queryByTestId("upload-modal")).not.toBeInTheDocument()
    pick("upload-a-document")
    expect(screen.getByTestId("upload-modal")).toBeInTheDocument()
  })
})


describe("reply audio bar", () => {
  beforeEach(() => {
    mockAudioState = { isPlaying: false, isPaused: false, isAutoplayBlocked: false, queueLength: 0, synthesizing: false }
    Object.values(mockAudioCtl).forEach((f) => f.mockClear())
    mockStopSpeaking.mockClear()
  })
  afterAll(() => {
    mockAudioState = { isPlaying: false, isPaused: false, isAutoplayBlocked: false, queueLength: 0, synthesizing: false }
  })

  it("is hidden when nothing is playing or queued (and no Voice ready indicator)", () => {
    renderPanel()
    expect(screen.queryByTestId("member-meridian-audio-bar")).toBeNull()
    expect(screen.queryByText(/voice ready/i)).toBeNull()
  })

  it("shows while playing with the queue count, and each control calls the right action", () => {
    mockAudioState = { ...mockAudioState, isPlaying: true, queueLength: 3 }
    renderPanel()
    expect(screen.getByTestId("member-meridian-audio-queued")).toHaveTextContent("3 queued")
    fireEvent.click(screen.getByTestId("member-meridian-audio-rewind"))
    expect(mockAudioCtl.seekBy).toHaveBeenLastCalledWith(-5)
    fireEvent.click(screen.getByTestId("member-meridian-audio-forward"))
    expect(mockAudioCtl.seekBy).toHaveBeenLastCalledWith(5)
    fireEvent.click(screen.getByTestId("member-meridian-audio-pause"))
    expect(mockAudioCtl.pause).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId("member-meridian-audio-skip"))
    expect(mockAudioCtl.skip).toHaveBeenCalledTimes(1)
  })

  it("shows Resume when paused and resumes", () => {
    mockAudioState = { ...mockAudioState, isPlaying: true, isPaused: true }
    renderPanel()
    fireEvent.click(screen.getByRole("button", { name: "Resume" }))
    expect(mockAudioCtl.resume).toHaveBeenCalledTimes(1)
  })

  it("is shown while synthesis is still running, before the first chunk plays", () => {
    mockAudioState = { ...mockAudioState, synthesizing: true }
    renderPanel()
    expect(screen.getByTestId("member-meridian-audio-bar")).toBeInTheDocument()
  })

  it("Cancel stops the audio", () => {
    mockAudioState = { ...mockAudioState, isPlaying: true }
    renderPanel()
    mockStopSpeaking.mockClear()
    fireEvent.click(screen.getByTestId("member-meridian-audio-cancel"))
    expect(mockStopSpeaking).toHaveBeenCalledTimes(1)
  })

  it("New Chat stops the audio", () => {
    renderPanel()
    mockStopSpeaking.mockClear()
    fireEvent.click(screen.getByTestId("member-meridian-new-chat"))
    expect(mockStopSpeaking).toHaveBeenCalled()
  })

  it("reopening a saved conversation stops the audio", () => {
    mockHistory = [{ role: "user", content: "Q", createdAt: "2026-01-01T09:00:00.000Z" }, { role: "assistant", content: "A", createdAt: "2026-01-01T09:01:00.000Z" }]
    renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    mockStopSpeaking.mockClear()
    fireEvent.click(screen.getByTestId("member-meridian-history-row-0"))
    expect(mockStopSpeaking).toHaveBeenCalled()
  })

  it("opening another client stops the audio", () => {
    const props = { memberName: "Dana Whitfield", tab: "goals" as const, goals: [], gaps: [] }
    const { rerender } = render(<MeridianDevelopmentPanel memberId="member-1" {...props} />)
    mockStopSpeaking.mockClear()
    rerender(<MeridianDevelopmentPanel memberId="member-2" {...props} />)
    expect(mockStopSpeaking).toHaveBeenCalled()
  })
})

// #990-F1: a long saved question must truncate INSIDE the tile. jsdom cannot lay out,
// so this pins the classes that stop a long title widening the page (contain: inline-size on the list box).
describe("History list does not widen the tile", () => {
  it("keeps min-w-0 / clipping on the panel, list container and rows", () => {
    mockHistory = [
      { role: "user", content: "A very long first question ".repeat(30), createdAt: "2026-01-01T09:00:00.000Z" },
      { role: "assistant", content: "Reply", createdAt: "2026-01-01T09:01:00.000Z" },
    ]
    renderPanel()
    fireEvent.click(screen.getByTestId("member-meridian-history"))
    const box = screen.getByTestId("member-meridian-history-panel").className
    expect(box).toMatch(/\bmin-w-0\b/)
    expect(box).toMatch(/\boverflow-x-hidden\b/)
    // The one that actually stops the page widening (measured on stable).
    expect(box).toContain("[contain:inline-size]")
    const row = screen.getByTestId("member-meridian-history-row-0")
    expect(row.className).toMatch(/\bmin-w-0\b/)
    expect(row.className).toMatch(/\boverflow-hidden\b/)
    expect(row.parentElement?.className).toMatch(/\bmin-w-0\b/)
    expect(row.firstElementChild?.className).toMatch(/\btruncate\b/)
  })
})
