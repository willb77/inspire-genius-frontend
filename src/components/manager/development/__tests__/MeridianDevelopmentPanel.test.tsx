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
let mockHistory: Array<{ role: "user" | "assistant"; content: string }> = []
let mockHiddenTurns = 0
jest.mock("@/hooks/manager/development", () => ({
  useLearningPlan: () => ({ mutate: jest.fn() }),
  useCreateMilestone: () => ({ mutate: jest.fn() }),
  useGoalSession: () => ({ mutate: mockGoalSession, isPending: false }),
  useDossierChat: () => ({ data: mockHistory }),
  useDossierChatHiddenTurns: () => ({ data: mockHiddenTurns }),
  useSaveChatMessage: () => ({ mutate: mockSaveChat }),
}))

// react-markdown is ESM-only and jest's CJS runtime cannot parse it. The stub
// marks what reached the shared renderer, which is what walk F3 is about.
jest.mock("@/components/user/chat/AssistantMarkdown", () => ({
  __esModule: true,
  default: ({ text }: { text: string }) => <div data-testid="assistant-markdown">{text}</div>,
}))

import { StrictMode } from "react"
import { fireEvent, render, screen } from "@testing-library/react"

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
