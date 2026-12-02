/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, act } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import PractitionerSchedule from "../Schedule"

jest.mock("@/layouts/PractitionerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="practitioner-layout">{children}</div>
  ),
}))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }))
import { toast } from "sonner"

const mockUseCoachClients = jest.fn()
const mockUseCoachSchedule = jest.fn()
const mockMutate = jest.fn()
const mockUseMeetingRoom = jest.fn()
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useCoachClients: () => mockUseCoachClients(),
  useCoachSchedule: () => mockUseCoachSchedule(),
  useCreateSessionsBulk: () => ({ mutate: mockMutate, isPending: false }),
  useMeetingRoom: () => mockUseMeetingRoom(),
}))

// PW-MEET-3: invites are off unless a test turns them on.
let mockInvitesEnabled: boolean | undefined = false
jest.mock("@/hooks/practitioner/useSessionInvitesStatus", () => ({
  useSessionInvitesStatus: () => ({ data: mockInvitesEnabled === undefined ? undefined : { enabled: mockInvitesEnabled } }),
}))

// PW-MEET-5: the assistant switch is off here, so every test below sees today's page.
jest.mock("@/hooks/practitioner/useScheduleAssistant", () => ({
  useScheduleAssistantStatus: () => ({ data: { enabled: false } }),
}))

const CLIENTS = [
  { id: "cl-1", name: "Marcus Chen", org: "TechCorp Inc" },
  { id: "cl-2", name: "Sophie Laurent", org: "CreativeEdge" },
]
const SCHEDULE = [
  { id: "sch-1", clientName: "Marcus Chen", startsAt: "2026-07-23T15:00:00", durationMin: 60, topic: "Delegation deep-dive" },
]

const q = (data: unknown, over: Record<string, unknown> = {}) => ({
  data,
  isLoading: false,
  error: null,
  refetch: jest.fn(),
  ...over,
})

function renderPage() {
  return render(
    <MemoryRouter>
      <PractitionerSchedule />
    </MemoryRouter>,
  )
}

// Walk F1: the feed shows only bookings at or after "now", so every test here
// runs on a fixed clock (Date only; timers stay real) set before the fixtures.
const ONLY_DATE = [
  "hrtime", "nextTick", "performance", "queueMicrotask", "requestAnimationFrame", "cancelAnimationFrame",
  "requestIdleCallback", "cancelIdleCallback", "setImmediate", "clearImmediate", "setInterval",
  "clearInterval", "setTimeout", "clearTimeout",
] as const
beforeEach(() => jest.useFakeTimers({ now: new Date("2026-07-01T00:00:00Z"), doNotFake: [...ONLY_DATE] }))
afterEach(() => jest.useRealTimers())

describe("PractitionerSchedule", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCoachClients.mockReturnValue(q(CLIENTS))
    mockUseCoachSchedule.mockReturnValue(q(SCHEDULE))
    mockUseMeetingRoom.mockReturnValue(q({ link: null }))
  })

  it("renders inside the layout with the Schedule heading", () => {
    renderPage()
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: /schedule/i })).toBeInTheDocument()
  })

  it("renders the create-sessions form and upcoming-sessions cards", () => {
    renderPage()
    expect(screen.getByText("Create sessions with clients")).toBeInTheDocument()
    expect(screen.getByText("Upcoming sessions")).toBeInTheDocument()
  })

  it("lists cohort clients and upcoming session entries", () => {
    renderPage()
    // Marcus appears in both the cohort list and the upcoming schedule entry.
    expect(screen.getAllByText("Marcus Chen").length).toBeGreaterThan(0)
    expect(screen.getByText("Sophie Laurent")).toBeInTheDocument()
    expect(screen.getByText("Delegation deep-dive")).toBeInTheDocument()
  })

  it("renders loading and empty states without crashing", () => {
    mockUseCoachClients.mockReturnValue(q(undefined, { isLoading: true }))
    mockUseCoachSchedule.mockReturnValue(q([]))
    renderPage()
    expect(screen.getByText("No sessions scheduled yet.")).toBeInTheDocument()
  })

  // Walk F1: a session that has already started is not "upcoming". The client
  // page counts it as "date passed"; the feed now agrees.
  it("lists only sessions at or after now, soonest first, and counts only those in the badge", () => {
    jest.setSystemTime(new Date("2026-12-02T12:00:00Z"))
    mockUseCoachSchedule.mockReturnValue(
      q([
        { id: "later", clientName: "Marcus Chen", startsAt: "2026-12-09T10:00:00Z", durationMin: 60, topic: "Later topic" },
        { id: "past", clientName: "Marcus Chen", startsAt: "2026-12-01T10:00:00Z", durationMin: 60, topic: "Yesterday topic" },
        { id: "soon", clientName: "Marcus Chen", startsAt: "2026-12-02T15:00:00Z", durationMin: 60, topic: "Soon topic" },
      ]),
    )
    renderPage()
    expect(screen.queryByText("Yesterday topic")).not.toBeInTheDocument()
    const soon = screen.getByText("Soon topic")
    const later = screen.getByText("Later topic")
    expect(soon.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const card = screen.getByRole("region", { name: "Upcoming sessions" })
    expect(card).toHaveTextContent(/Upcoming sessions\s*2/)
  })

  it("says nothing is upcoming, not that nothing is scheduled, when every booking has passed", () => {
    jest.setSystemTime(new Date("2026-12-02T12:00:00Z"))
    mockUseCoachSchedule.mockReturnValue(
      q([{ id: "past", clientName: "Marcus Chen", startsAt: "2026-12-01T10:00:00Z", durationMin: 60, topic: "Yesterday topic" }]),
    )
    renderPage()
    expect(screen.queryByText("Yesterday topic")).not.toBeInTheDocument()
    expect(screen.getByText("No upcoming sessions. Past bookings are on each client's page.")).toBeInTheDocument()
    expect(screen.queryByText("No sessions scheduled yet.")).not.toBeInTheDocument()
  })
})

describe("PractitionerSchedule Zoom link (PW-MEET-2)", () => {
  const LINK = "https://us02web.zoom.us/j/123"
  const fill = () => {
    fireEvent.click(screen.getByLabelText(/Marcus Chen/))
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "2026-12-01T10:00" } })
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "Kickoff" } })
  }
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCoachClients.mockReturnValue(q(CLIENTS))
    mockUseCoachSchedule.mockReturnValue(q(SCHEDULE))
    mockUseMeetingRoom.mockReturnValue(q({ link: LINK }))
  })

  it("pre-fills Location from the saved link and omits location from the request when untouched", () => {
    renderPage()
    expect(screen.getByLabelText("Zoom link (optional)")).toHaveValue(LINK)
    fill()
    fireEvent.click(screen.getByRole("button", { name: "Schedule sessions" }))
    const input = mockMutate.mock.calls[0][0]
    expect("location" in input).toBe(false)
  })

  it("sends the edited location, and an explicit blank, as typed", () => {
    renderPage()
    fill()
    fireEvent.change(screen.getByLabelText("Zoom link (optional)"), { target: { value: "" } })
    fireEvent.click(screen.getByRole("button", { name: "Schedule sessions" }))
    expect(mockMutate.mock.calls[0][0].location).toBe("")
  })

  it("blocks submit and shows an error for a non-Zoom location", () => {
    renderPage()
    fill()
    fireEvent.change(screen.getByLabelText("Zoom link (optional)"), { target: { value: "https://evilzoom.us/j/1" } })
    expect(screen.getByRole("alert")).toHaveTextContent(/zoom\.us or zoomgov\.com/)
    expect(screen.getByRole("button", { name: "Schedule sessions" })).toBeDisabled()
  })

  it("shows the email-invite checkbox disabled, unchecked, and never sends invites", () => {
    renderPage()
    const box = screen.getByRole("checkbox", { name: /Email invites are not sent yet/ })
    expect(box).toBeDisabled()
    expect(box).not.toBeChecked()
    fill()
    fireEvent.click(screen.getByRole("button", { name: "Schedule sessions" }))
    expect(mockMutate.mock.calls[0][0].sendInvites).toBe(false)
  })

  it("shows a safe Join link only for a validated Zoom location", () => {
    mockUseCoachSchedule.mockReturnValue(
      q([
        { id: "a", clientName: "A", startsAt: "2026-12-01T15:00:00Z", durationMin: 30, topic: "T1", location: LINK },
        { id: "b", clientName: "B", startsAt: "2026-12-02T15:00:00Z", durationMin: 30, topic: "T2", location: "javascript:alert(1)" },
        { id: "c", clientName: "C", startsAt: "2026-12-03T15:00:00Z", durationMin: 30, topic: "T3", location: "12 Main St" },
        { id: "d", clientName: "D", startsAt: "2026-12-04T15:00:00Z", durationMin: 30, topic: "T4" },
      ]),
    )
    renderPage()
    const joins = screen.getAllByRole("link", { name: "Join Zoom" })
    expect(joins).toHaveLength(1)
    expect(joins[0]).toHaveAttribute("href", LINK)
    expect(joins[0]).toHaveAttribute("target", "_blank")
    expect(joins[0]).toHaveAttribute("rel", expect.stringContaining("noopener"))
    expect(joins[0]).toHaveAttribute("rel", expect.stringContaining("noreferrer"))
  })
})

describe("PractitionerSchedule email invites (PW-MEET-3)", () => {
  const fillForm = () => {
    fireEvent.click(screen.getByLabelText(/Marcus Chen/))
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "2026-12-03T10:00" } })
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "Kickoff" } })
  }
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCoachClients.mockReturnValue(q(CLIENTS))
    mockUseCoachSchedule.mockReturnValue(q([]))
    mockUseMeetingRoom.mockReturnValue(q({ link: null }))
  })
  afterEach(() => {
    mockInvitesEnabled = false
  })

  it("while the status is unknown, keeps today's disabled checkbox", () => {
    mockInvitesEnabled = undefined
    renderPage()
    expect(screen.getByRole("checkbox", { name: /Email invites are not sent yet/ })).toBeDisabled()
    expect(screen.queryByText(/Email a calendar invite/)).not.toBeInTheDocument()
  })

  it("when on, offers the invite UNCHECKED and sends false unless ticked", () => {
    mockInvitesEnabled = true
    renderPage()
    const box = screen.getByRole("checkbox", { name: "Email a calendar invite to each client (you are copied)" })
    expect(box).toBeEnabled()
    expect(box).not.toBeChecked()
    expect(screen.queryByText(/not sent yet/)).not.toBeInTheDocument()
    fillForm()
    fireEvent.click(screen.getByRole("button", { name: "Schedule sessions" }))
    expect(mockMutate.mock.calls[0][0].sendInvites).toBe(false)
  })

  it("when on and ticked, asks for invites and reports the SERVER's emailed count", () => {
    mockInvitesEnabled = true
    renderPage()
    fireEvent.click(screen.getByRole("checkbox", { name: /Email a calendar invite/ }))
    fillForm()
    fireEvent.click(screen.getByRole("button", { name: "Schedule sessions" }))
    const [input, opts] = mockMutate.mock.calls[0]
    expect(input.sendInvites).toBe(true)
    act(() => opts.onSuccess({ created: 3, emailed: 2, notEmailed: 1, entries: [] }))
    expect(toast.success).toHaveBeenCalledWith("3 sessions created, 2 invites emailed")
    expect(toast.warning).toHaveBeenCalledWith("1 invites could not be sent")
  })

  it("does not warn when every invite went", () => {
    mockInvitesEnabled = true
    renderPage()
    fireEvent.click(screen.getByRole("checkbox", { name: /Email a calendar invite/ }))
    fillForm()
    fireEvent.click(screen.getByRole("button", { name: "Schedule sessions" }))
    act(() => mockMutate.mock.calls[0][1].onSuccess({ created: 1, emailed: 1, notEmailed: 0, entries: [] }))
    expect(toast.success).toHaveBeenCalledWith("1 sessions created, 1 invites emailed")
    expect(toast.warning).not.toHaveBeenCalled()
  })

  it("unticked: the toast names no invites at all", () => {
    mockInvitesEnabled = true
    renderPage()
    fillForm()
    fireEvent.click(screen.getByRole("button", { name: "Schedule sessions" }))
    act(() => mockMutate.mock.calls[0][1].onSuccess({ created: 1, emailed: 0, notEmailed: 0, entries: [] }))
    expect(toast.success).toHaveBeenCalledWith("1 sessions created")
  })
})

describe("PractitionerSchedule upcoming client label (WALK-3)", () => {
  const ID = "d74fbef5-f6da-4355-a512-6fff5c88ff22"
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseMeetingRoom.mockReturnValue(q({ link: null }))
  })

  it("shows the roster name, not the raw client id the service puts in clientName", () => {
    mockUseCoachClients.mockReturnValue(q([{ id: ID, name: "Pat Example", org: "Org" }]))
    mockUseCoachSchedule.mockReturnValue(
      q([{ id: "s1", clientId: ID, clientName: ID, startsAt: "2026-07-23T15:00:00", durationMin: 30, topic: "Kickoff" }]),
    )
    renderPage()
    expect(screen.getAllByText("Pat Example").length).toBe(2) // roster row + upcoming entry
    expect(screen.queryByText(ID)).not.toBeInTheDocument()
  })

  it("falls back to a neutral label, never the id, when the client is not on the roster", () => {
    mockUseCoachClients.mockReturnValue(q([]))
    mockUseCoachSchedule.mockReturnValue(
      q([{ id: "s1", clientId: ID, clientName: ID, startsAt: "2026-07-23T15:00:00", durationMin: 30, topic: "Kickoff" }]),
    )
    renderPage()
    expect(screen.getByText("Client")).toBeInTheDocument()
    expect(screen.queryByText(ID)).not.toBeInTheDocument()
  })
})
