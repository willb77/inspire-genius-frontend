/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, act } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import PractitionerSchedule from "../Schedule"

jest.mock("@/layouts/PractitionerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))
jest.mock("@/context/useAuth", () => ({ useAuth: () => ({ user: { token: "tok" } }) }))

const mockMutate = jest.fn()
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useCoachClients: () => ({
    data: [
      { id: "cl-1", name: "Ann Lee", org: "A" },
      { id: "cl-2", name: "Bo Park", org: "B" },
    ],
    isLoading: false,
  }),
  useCoachSchedule: () => ({ data: [], isLoading: false }),
  useCreateSessionsBulk: () => ({ mutate: mockMutate, isPending: false }),
  useMeetingRoom: () => ({ data: { link: null } }),
}))

let mockEnabled = true
// PW-MEET-3: invites off here; the invite checkbox has its own suite.
jest.mock("@/hooks/practitioner/useSessionInvitesStatus", () => ({
  useSessionInvitesStatus: () => ({ data: { enabled: false } }),
}))
jest.mock("@/hooks/practitioner/useScheduleAssistant", () => ({
  useScheduleAssistantStatus: () => ({ data: { enabled: mockEnabled } }),
}))

const mockSend = jest.fn()
let mockError: string | null = null
let capturedOptions: {
  onAssistant: (c: string, j: { metadata?: unknown }) => void
  context: Record<string, unknown>
} | null = null
jest.mock("@/hooks/agents/useMeridianChat", () => ({
  useMeridianChat: (o: typeof capturedOptions) => {
    capturedOptions = o
    return { send: mockSend, isProcessing: false, error: mockError, partial: "", clearError: jest.fn(), isPushConnected: false }
  },
}))

const PROPOSAL = {
  version: 1,
  status: "ready",
  clientIds: ["cl-1"],
  clients: [{ id: "cl-1", name: "Ann Lee" }],
  notMatched: ["Zed"],
  ambiguous: ["Sam"],
  startsAt: "2026-12-01T10:00:00-05:00",
  timezone: "America/New_York",
  durationMin: 45,
  spacingMin: 15,
  topic: "PRISM debrief",
  recurrence: { requested: true, supported: false },
  notices: ["recurrence_not_supported"],
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <PractitionerSchedule />
    </MemoryRouter>,
  )

const deliver = (metadata: unknown) =>
  act(() => {
    capturedOptions!.onAssistant("Here is a plan.", { metadata })
  })

describe("Schedule assistant (PW-MEET-5)", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockEnabled = true
    mockError = null
    capturedOptions = null
  })

  it("renders no panel and keeps today's box while the switch is off", () => {
    mockEnabled = false
    renderPage()
    expect(screen.queryByTestId("schedule-assistant")).toBeNull()
    expect(screen.getByLabelText("Describe what you want to schedule")).toBeInTheDocument()
    expect(capturedOptions).toBeNull()
  })

  it("replaces the inert box with the chat panel when on, sending the surface and zone", () => {
    renderPage()
    expect(screen.getByTestId("schedule-assistant")).toBeInTheDocument()
    expect(document.getElementById("schedule-prompt")).toBeNull()
    fireEvent.change(screen.getByRole("textbox", { name: "Describe what you want to schedule" }), {
      target: { value: "debriefs with Ann" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Send" }))
    expect(mockSend).toHaveBeenCalledWith("debriefs with Ann")
    expect(capturedOptions!.context).toEqual({
      surface: "practitioner_schedule",
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
  })

  it("renders the proposal card, fills the form, and creates nothing until Schedule is pressed", () => {
    renderPage()
    deliver({ schedule_proposal: PROPOSAL })
    const card = screen.getByTestId("schedule-proposal")
    expect(card).toHaveTextContent("Ann Lee")
    expect(card).toHaveTextContent("Zed")
    expect(card).toHaveTextContent("Sam")
    expect(card).toHaveTextContent("PRISM debrief")
    expect(card).toHaveTextContent("45 minutes")
    expect(card).toHaveTextContent("Repeating sessions are not supported yet")

    fireEvent.click(screen.getByRole("button", { name: "Fill the form" }))
    expect((screen.getByLabelText("Topic") as HTMLInputElement).value).toBe("PRISM debrief")
    expect((screen.getByLabelText("Start time") as HTMLInputElement).value).toMatch(/^2026-12-0[12]T\d\d:\d\d$/)
    expect(screen.getByText("1 selected")).toBeInTheDocument()
    expect(mockMutate).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Schedule sessions" }))
    expect(mockMutate).toHaveBeenCalledTimes(1)
    const input = mockMutate.mock.calls[0][0]
    expect(input).toMatchObject({ clientIds: ["cl-1"], durationMin: 45, spacingMin: 15, topic: "PRISM debrief" })
  })

  it("shows no card for off_topic or malformed metadata", () => {
    renderPage()
    deliver({ schedule_proposal: { version: 1, status: "off_topic" } })
    deliver(undefined)
    expect(screen.queryByTestId("schedule-proposal")).toBeNull()
  })

  it("renders the chat error as an alert", () => {
    mockError = "Couldn't reach Meridian."
    renderPage()
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't reach Meridian.")
  })
})
