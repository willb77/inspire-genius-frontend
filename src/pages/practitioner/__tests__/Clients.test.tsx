/**
 * @jest-environment jsdom
 */
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import PractitionerClients from "../Clients"

jest.mock("@/layouts/PractitionerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="practitioner-layout">{children}</div>
  ),
}))
const mockToastError = jest.fn()
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: (m: string) => mockToastError(m) } }))

// PI-4. Default: the invite routes do not apply (the server's plain 404), so
// the page must be exactly the roster it was.
const mockUseClientInvites = jest.fn()
const mockCreateInvite = jest.fn()
// STUDIO-ACT P4. Default: the invite-email read is off.
let mockEmailsData: unknown = { state: "off" }
const mockSendEmail = jest.fn()
jest.mock("@/hooks/practitioner/useClientInvites", () => ({
  useClientInvites: () => mockUseClientInvites(),
  useInviteEmails: () => ({ data: mockEmailsData }),
  useSendInviteEmail: () => ({ mutate: mockSendEmail, isPending: false }),
  useBulkSendInviteEmails: () => ({ run: jest.fn(), running: false }),
  useCreateClientInvite: () => ({ mutate: mockCreateInvite, isPending: false }),
  useRevokeClientInvite: () => ({ mutate: jest.fn(), isPending: false }),
  useRotateClientInvite: () => ({ mutate: jest.fn(), isPending: false }),
}))

const mockUseCoachClients = jest.fn()
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useCoachClients: () => mockUseCoachClients(),
  useAddCoachClient: () => ({ mutate: jest.fn(), isPending: false }),
  useBulkImportCoachClients: () => ({ mutate: jest.fn(), isPending: false }),
}))

const ROSTER = [
  { id: "cl-1", name: "Marcus Chen", email: "marcus@techcorp.com", org: "TechCorp Inc", sessions: 12, prismScore: 82, prismStatus: "ready", topGoals: ["Delegation"], resourcesPresent: 7, status: "active" },
  { id: "cl-2", name: "Sophie Laurent", email: "sophie@ce.com", org: "CreativeEdge", sessions: 20, prismScore: 91, prismStatus: "ready", topGoals: ["Exec"], resourcesPresent: 10, status: "active" },
]

const q = (data: unknown, over: Record<string, unknown> = {}) => ({
  data,
  isLoading: false,
  error: null,
  refetch: jest.fn(),
  ...over,
})

const PRISM_STATES = [
  { id: "p-1", name: "Client Shared Dated", email: "a@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "ready", prismAssessedAt: "2026-11-20T10:00:00Z", topGoals: [], resourcesPresent: 0, status: "new" },
  { id: "p-2", name: "Client Shared Undated", email: "b@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "ready", prismAssessedAt: null, topGoals: [], resourcesPresent: 0, status: "new" },
  { id: "p-3", name: "Client Not Shared", email: "c@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "not_shared", topGoals: [], resourcesPresent: 0, status: "new" },
  { id: "p-4", name: "Client Unavailable", email: "d@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "unavailable", topGoals: [], resourcesPresent: 0, status: "new" },
  { id: "p-5", name: "Client None", email: "e@x.com", org: "O", sessions: 0, prismScore: null, prismStatus: "none", topGoals: [], resourcesPresent: 0, status: "new" },
]

function renderPage(path = "/practitioner/clients") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <PractitionerClients />
    </MemoryRouter>,
  )
}

describe("PractitionerClients", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCoachClients.mockReturnValue(q(ROSTER))
    mockUseClientInvites.mockReturnValue({ data: { state: "off" }, isError: false, refetch: jest.fn() })
  })

  it("renders inside the layout with the My Clients title", () => {
    renderPage()
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
    expect(screen.getByText("My Clients")).toBeInTheDocument()
  })

  it("renders the Add Client and Bulk Import actions", () => {
    renderPage()
    expect(screen.getAllByText("Add Client").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Bulk Import").length).toBeGreaterThan(0)
  })

  it("lists clients from the coachClient hook", () => {
    renderPage()
    expect(screen.getByText("Marcus Chen")).toBeInTheDocument()
    expect(screen.getByText("Sophie Laurent")).toBeInTheDocument()
  })

  // Walk F2: a shared PRISM with no score on the roster read "None".
  it("labels each PRISM state honestly in the roster", () => {
    mockUseCoachClients.mockReturnValue(q(PRISM_STATES))
    renderPage()
    const row = (name: string) => screen.getByText(name).closest("tr") as HTMLElement
    expect(row("Client Shared Dated")).toHaveTextContent("Completed 20 Nov 2026")
    expect(row("Client Shared Undated")).toHaveTextContent("Completed")
    expect(row("Client Not Shared")).toHaveTextContent("Not shared")
    expect(row("Client Unavailable")).toHaveTextContent("Couldn't load")
    expect(row("Client None")).toHaveTextContent("None")
    for (const n of ["Client Shared Dated", "Client Shared Undated", "Client Not Shared", "Client Unavailable"]) {
      expect(row(n)).not.toHaveTextContent("None")
    }
  })

  it("renders a loading state without crashing", () => {
    mockUseCoachClients.mockReturnValue(q(undefined, { isLoading: true }))
    renderPage()
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
  })

  it("does not list clients on error", () => {
    mockUseCoachClients.mockReturnValue(q(undefined, { error: new Error("fail") }))
    renderPage()
    expect(screen.queryByText("Marcus Chen")).not.toBeInTheDocument()
  })

  it("with invites off, shows no tabs and no Invite action (unchanged page)", () => {
    renderPage()
    expect(screen.queryByRole("tab")).toBeNull()
    expect(screen.queryByRole("button", { name: /^invite /i })).toBeNull()
    expect(screen.queryByText("Invite")).toBeNull()
  })
})

describe("PractitionerClients — invites live (S4/S5)", () => {
  const INVITES = [
    {
      id: "i-1",
      clientId: "cl-1",
      email: "invitee@example.com",
      status: "pending",
      createdAt: null,
      expiresAt: null,
      claimedAt: null,
      claimedEmail: null,
      revokedAt: null,
      rotatedFrom: null,
    },
  ]
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCoachClients.mockReturnValue(q(ROSTER))
    mockUseClientInvites.mockReturnValue({
      data: { state: "live", invites: INVITES },
      isError: false,
      refetch: jest.fn(),
    })
  })

  it("adds the Clients / Invitations tabs and an Invite action per client", () => {
    renderPage()
    expect(screen.getByRole("tab", { name: "Clients" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Invitations" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Invite Marcus Chen" })).toBeInTheDocument()
  })

  it("creates an invite for a client and shows the link once", async () => {
    mockCreateInvite.mockImplementation((_id, opts) => {
      opts.onSuccess({ invite: INVITES[0], invitePath: "/signup#invite=ONCE" })
      opts.onSettled()
    })
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Invite Marcus Chen" }))
    expect(mockCreateInvite).toHaveBeenCalledWith("cl-1", expect.any(Object))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText(/shown once/i)).toBeInTheDocument()
    expect(within(dialog).getByLabelText("Invite link")).toHaveValue(`${window.location.origin}/signup#invite=ONCE`)
  })

  it("reports a refused create with the server's words", async () => {
    const { AxiosError, AxiosHeaders } = jest.requireActual("axios")
    const err = new AxiosError("x", "ERR", undefined, undefined, {
      status: 409,
      statusText: "",
      data: { detail: "This client is already connected to an account." },
      headers: {},
      config: { headers: new AxiosHeaders() },
    })
    mockCreateInvite.mockImplementation((_id, opts) => {
      opts.onError(err)
      opts.onSettled()
    })
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Invite Sophie Laurent" }))
    expect(mockToastError).toHaveBeenCalledWith("This client is already connected to an account.")
  })

  it("locks every Invite button while one create is in flight", async () => {
    mockCreateInvite.mockImplementation(() => undefined) // never settles
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Invite Marcus Chen" }))
    expect(screen.getByRole("button", { name: "Invite Sophie Laurent" })).toBeDisabled()
  })

  it("opens the Invitations tab from ?tab=invites", () => {
    renderPage("/practitioner/clients?tab=invites")
    expect(screen.getByRole("tab", { name: "Invitations" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByTestId("invite-row-i-1")).toBeInTheDocument()
  })

  it("switches tabs", async () => {
    renderPage()
    await userEvent.click(screen.getByRole("tab", { name: "Invitations" }))
    expect(screen.getByRole("tab", { name: "Invitations" })).toHaveAttribute("aria-selected", "true")
    await userEvent.click(screen.getByRole("tab", { name: "Clients" }))
    expect(screen.getByRole("tab", { name: "Clients" })).toHaveAttribute("aria-selected", "true")
  })

  it("shows an honest load error on the Invitations tab", () => {
    mockUseClientInvites.mockReturnValue({ data: undefined, isError: true, refetch: jest.fn() })
    renderPage("/practitioner/clients?tab=invites")
    expect(screen.getByRole("alert")).toHaveTextContent(/could not be loaded/)
    // The per-client Invite action needs the live list.
    expect(screen.queryByRole("button", { name: /^invite /i })).toBeNull()
  })
})

describe("PractitionerClients — invite email live (STUDIO-ACT P4)", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCoachClients.mockReturnValue(q(ROSTER))
    mockUseClientInvites.mockReturnValue({ data: { state: "live", invites: [] }, isError: false, refetch: jest.fn() })
    mockEmailsData = { state: "live", emails: [] }
  })
  afterEach(() => {
    mockEmailsData = { state: "off" }
  })

  it("offers Email invite first and keeps Copy link as the secondary action", () => {
    renderPage()
    expect(screen.getByRole("button", { name: "Email an invitation to Marcus Chen" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Copy link for Marcus Chen" })).toHaveTextContent("Copy link")
  })

  it("confirms, sends, and reports a sent email without navigating to the client", async () => {
    mockSendEmail.mockImplementation((_id, opts) => opts.onSuccess({ outcome: "sent", inApp: "written", email: null }))
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Email an invitation to Sophie Laurent" }))
    await userEvent.click(screen.getByTestId("invite-email-confirm"))
    expect(mockSendEmail).toHaveBeenCalledWith("cl-2", expect.any(Object))
    expect(screen.getByTestId("invite-email-sent")).toHaveTextContent("Invitation emailed")
    expect(screen.getByRole("button", { name: "Sophie Laurent was already emailed today" })).toBeDisabled()
  })

  it("shows a failed send and leaves the action available to retry", async () => {
    mockSendEmail.mockImplementation((_id, opts) => opts.onSuccess({ outcome: "failed", inApp: "no_account", email: null }))
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Email an invitation to Marcus Chen" }))
    await userEvent.click(screen.getByTestId("invite-email-confirm"))
    expect(screen.getByTestId("invite-email-failed")).toHaveTextContent("Email not sent")
    expect(mockToastError).toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Email an invitation to Marcus Chen" })).toBeEnabled()
  })

  it("reports a refused send (the bound) with the server's words", async () => {
    const { AxiosError, AxiosHeaders } = jest.requireActual("axios")
    const err = new AxiosError("x", "ERR", undefined, undefined, {
      status: 429,
      statusText: "",
      data: { detail: "Too many invitation emails today. Please try again tomorrow." },
      headers: {},
      config: { headers: new AxiosHeaders() },
    })
    mockSendEmail.mockImplementation((_id, opts) => opts.onError(err))
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Email an invitation to Marcus Chen" }))
    await userEvent.click(screen.getByTestId("invite-email-confirm"))
    expect(mockToastError).toHaveBeenCalledWith("Too many invitation emails today. Please try again tomorrow.")
  })

  it("disables the action for a client already emailed in the last 24 hours", () => {
    mockEmailsData = { state: "live", emails: [{ id: "e1", clientId: "cl-1", status: "pending", inApp: null, createdAt: null, sentAt: null }] }
    renderPage()
    expect(screen.getByRole("button", { name: "Marcus Chen was already emailed today" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Email an invitation to Sophie Laurent" })).toBeEnabled()
  })
})

describe("PractitionerClients — bulk email selection", () => {
  const ROWS = [
    ...ROSTER,
    { id: "cl-3", name: "No Mail", email: "", org: "O", sessions: 0, prismScore: null, prismStatus: "none", topGoals: [], resourcesPresent: 0, status: "new" },
  ]
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCoachClients.mockReturnValue(q(ROWS))
    mockUseClientInvites.mockReturnValue({ data: { state: "live", invites: [] }, isError: false, refetch: jest.fn() })
  })
  afterEach(() => {
    mockEmailsData = { state: "off" }
  })

  it("gate off: no checkboxes and no bulk button", () => {
    mockEmailsData = { state: "off" }
    renderPage()
    expect(screen.queryByRole("checkbox")).toBeNull()
    expect(screen.queryByText(/Email invite to selected/)).toBeNull()
    expect(screen.queryByText("Select all eligible")).toBeNull()
  })

  it("gate live: select all eligible skips no-email and already-emailed clients, and the button counts", async () => {
    mockEmailsData = { state: "live", emails: [{ id: "e1", clientId: "cl-2", status: "sent", inApp: null, createdAt: null, sentAt: null }] }
    renderPage()
    expect(screen.getByRole("button", { name: "Email invite to selected (0)" })).toBeDisabled()
    await userEvent.click(screen.getByText("Select all eligible"))
    expect(screen.getByRole("checkbox", { name: "Select Marcus Chen" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Select Sophie Laurent" })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Select No Mail" })).not.toBeChecked()
    await userEvent.click(screen.getByRole("button", { name: "Email invite to selected (1)" }))
    expect(screen.getByTestId("bulk-invite-dialog")).toBeInTheDocument()
  })
})
