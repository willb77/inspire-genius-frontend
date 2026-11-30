/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import PractitionerMeeting from "../Meeting"

jest.mock("@/layouts/PractitionerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="practitioner-layout">{children}</div>
  ),
}))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

const mockUseMeetingRoom = jest.fn()
const mockMutate = jest.fn()
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useMeetingRoom: () => mockUseMeetingRoom(),
  useSaveMeetingRoom: () => ({ mutate: mockMutate, isPending: false }),
}))

const room = (link: string | null, over: Record<string, unknown> = {}) => ({
  data: { link },
  isLoading: false,
  isError: false,
  ...over,
})

describe("PractitionerMeeting (PW-MEET-2)", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseMeetingRoom.mockReturnValue(room(null))
  })

  it("renders inside the layout with the Meeting title", () => {
    render(<PractitionerMeeting />)
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
    expect(screen.getByText("Meeting")).toBeInTheDocument()
  })

  it("no longer promises LiveKit, recording or transcription", () => {
    render(<PractitionerMeeting />)
    expect(screen.queryByText(/livekit/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/recording/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/transcription/i)).not.toBeInTheDocument()
    expect(screen.queryByText("Coming soon")).not.toBeInTheDocument()
  })

  it("shows the Zoom room card, the form when nothing is saved, and the waiting-room note", () => {
    render(<PractitionerMeeting />)
    expect(screen.getByText("Your Zoom room")).toBeInTheDocument()
    expect(screen.getByLabelText("Zoom link")).toBeInTheDocument()
    expect(screen.getByText(/waiting room turned on/i)).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /open my zoom room/i })).not.toBeInTheDocument()
  })

  it("saves a valid link", async () => {
    render(<PractitionerMeeting />)
    await userEvent.type(screen.getByLabelText("Zoom link"), "https://us02web.zoom.us/j/123")
    await userEvent.click(screen.getByRole("button", { name: /save zoom link/i }))
    await waitFor(() => expect(mockMutate).toHaveBeenCalledTimes(1))
    expect(mockMutate.mock.calls[0][0]).toBe("https://us02web.zoom.us/j/123")
  })

  it.each(["https://evilzoom.us/j/1", "http://zoom.us/j/1", "javascript:alert(1)", "https://zoom.us@evil.com"])(
    "refuses %s with an inline error and does not save",
    async (bad) => {
      render(<PractitionerMeeting />)
      await userEvent.type(screen.getByLabelText("Zoom link"), bad)
      await userEvent.click(screen.getByRole("button", { name: /save zoom link/i }))
      expect(await screen.findByRole("alert")).toHaveTextContent(/zoom\.us or zoomgov\.com/)
      expect(mockMutate).not.toHaveBeenCalled()
    },
  )

  it("shows a saved link with a safe Open button", () => {
    mockUseMeetingRoom.mockReturnValue(room("https://zoom.us/my/alice"))
    render(<PractitionerMeeting />)
    const open = screen.getByRole("link", { name: /open my zoom room/i })
    expect(open).toHaveAttribute("href", "https://zoom.us/my/alice")
    expect(open).toHaveAttribute("target", "_blank")
    expect(open).toHaveAttribute("rel", expect.stringContaining("noopener"))
    expect(open).toHaveAttribute("rel", expect.stringContaining("noreferrer"))
  })

  it("never renders a non-Zoom stored value as a link", () => {
    mockUseMeetingRoom.mockReturnValue(room("javascript:alert(1)"))
    render(<PractitionerMeeting />)
    expect(screen.queryByRole("link", { name: /open my zoom room/i })).not.toBeInTheDocument()
  })

  it("Edit link reveals the form with the saved value", async () => {
    mockUseMeetingRoom.mockReturnValue(room("https://zoom.us/my/alice"))
    render(<PractitionerMeeting />)
    await userEvent.click(screen.getByRole("button", { name: /edit link/i }))
    expect(screen.getByLabelText("Zoom link")).toHaveValue("https://zoom.us/my/alice")
  })
})
