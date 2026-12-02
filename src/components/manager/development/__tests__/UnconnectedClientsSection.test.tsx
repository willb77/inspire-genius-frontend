/** @jest-environment jsdom */
/**
 * TDS-U11b — a practitioner's client with no account yet is shown as such:
 * "Not connected yet", no development page, and the two places that are real
 * (the client record, and My Clients where the invite is sent).
 */
import { fireEvent, render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import "@testing-library/jest-dom"

import type { UnconnectedClient } from "@/lib/practitionerRoster"

let clients: UnconnectedClient[] | undefined = []
jest.mock("@/hooks/manager/development/useTeamDevelopmentRoster", () => ({
  useUnconnectedClients: () => ({ data: clients }),
}))

// STUDIO-ACT P1: the invites read and create are the ones My Clients uses.
let invitesData: unknown = { state: "off" }
const mockCreate = jest.fn()
// STUDIO-ACT P4: the 24-hour invite-email read and the send.
let emailsData: unknown = { state: "off" }
const mockSend = jest.fn()
jest.mock("@/hooks/practitioner/useClientInvites", () => ({
  useClientInvites: () => ({ data: invitesData }),
  useCreateClientInvite: () => ({ mutate: mockCreate }),
  useInviteEmails: () => ({ data: emailsData }),
  useSendInviteEmail: () => ({ mutate: mockSend, isPending: false }),
}))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useImportClientPrism: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false }),
  useUploadClientResource: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false }),
}))

import { UnconnectedClientsSection } from "../UnconnectedClientsSection"

beforeEach(() => {
  invitesData = { state: "off" }
  emailsData = { state: "off" }
  mockCreate.mockReset()
  mockSend.mockReset()
})

function renderSection(search?: string) {
  return render(
    <MemoryRouter>
      <UnconnectedClientsSection search={search} />
    </MemoryRouter>,
  )
}

// Walk F10: a not-connected client's name wraps rather than truncating.
it("lets a client's name wrap instead of truncating it, with the full name as a tooltip", () => {
  clients = [{ clientId: "cl-1", name: "Alexandria Montgomery-Whitfield" }]
  renderSection()
  const name = screen.getByTestId("unconnected-client-name")
  expect(name).toHaveAttribute("title", "Alexandria Montgomery-Whitfield")
  expect(name.className).not.toMatch(/\btruncate\b/)
  expect(name.className).toContain("break-words")
})

it("renders nothing when there are no unconnected clients (every roster today)", () => {
  clients = []
  const { container } = renderSection()
  expect(container).toBeEmptyDOMElement()
  clients = undefined
  const again = renderSection()
  expect(again.container).toBeEmptyDOMElement()
})

it("shows each client as not connected, with links to the client record and My Clients only", () => {
  clients = [
    { clientId: "cl-1", name: "Ada Client" },
    { clientId: "cl 2/x", name: "Bo Client" },
  ]
  renderSection()
  expect(screen.getByRole("heading", { name: /have not connected an account \(2\)/ })).toBeInTheDocument()
  const cards = screen.getAllByTestId("unconnected-client-card")
  expect(cards).toHaveLength(2)

  const first = within(cards[0])
  expect(first.getByText("Ada Client")).toBeInTheDocument()
  expect(first.getByText("Not connected yet")).toBeInTheDocument()
  expect(first.getByText(/InspiresGenius account/)).toBeInTheDocument()
  expect(first.getByRole("link", { name: "Open client record" })).toHaveAttribute("href", "/practitioner/clients/cl-1")
  expect(first.getByRole("link", { name: "Invite from My Clients" })).toHaveAttribute("href", "/practitioner/clients")

  // The id is encoded into the path, never spliced in raw.
  expect(within(cards[1]).getByRole("link", { name: "Open client record" })).toHaveAttribute(
    "href",
    "/practitioner/clients/cl%202%2Fx",
  )

  // No card opens a development page, and the card itself is not a button.
  for (const link of screen.getAllByRole("link")) {
    expect(link.getAttribute("href")).not.toMatch(/development/)
  }
  // With the invites read not live there is no Invite action, only Upload files.
  expect(screen.queryByTestId("unconnected-client-invite")).toBeNull()
  expect(screen.getAllByTestId("unconnected-client-upload")).toHaveLength(2)
})

describe("STUDIO-ACT P1: Invite in place", () => {
  const live = (invites: unknown[] = []) => ({ state: "live", invites })

  it("creates the link for that client and shows it once in the dialog, with no email step", () => {
    clients = [
      { clientId: "cl-1", name: "Ada Client" },
      { clientId: "cl-2", name: "Bo Client" },
    ]
    invitesData = live()
    mockCreate.mockImplementation((id: string, opts: { onSuccess: (r: unknown) => void }) =>
      opts.onSuccess({ invitePath: `/signup#invite=tok-${id}` }),
    )
    renderSection()
    const cards = screen.getAllByTestId("unconnected-client-card")
    fireEvent.click(within(cards[1]).getByTestId("unconnected-client-invite"))
    expect(mockCreate).toHaveBeenCalledTimes(1)
    expect(mockCreate.mock.calls[0][0]).toBe("cl-2")
    expect(screen.getByRole("dialog")).toHaveTextContent("Bo Client")
    expect((screen.getByLabelText("Invite link") as HTMLInputElement).value).toContain("/signup#invite=tok-cl-2")
    // The bounce to My Clients is replaced, the record link stays (the open
    // modal hides the page from the accessibility tree, hence `hidden`).
    expect(within(cards[0]).queryByRole("link", { name: "Invite from My Clients", hidden: true })).toBeNull()
    expect(within(cards[0]).getByRole("link", { name: "Open client record", hidden: true })).toBeInTheDocument()
  })

  it("hides the action when the invites read is not live", () => {
    clients = [{ clientId: "cl-1", name: "Ada Client" }]
    invitesData = { state: "off" }
    renderSection()
    expect(screen.queryByTestId("unconnected-client-invite")).toBeNull()
    expect(screen.getByRole("link", { name: "Invite from My Clients" })).toBeInTheDocument()
    invitesData = undefined
    renderSection()
    expect(screen.queryByTestId("unconnected-client-invite")).toBeNull()
  })

  it("warns that inviting again replaces an open link", () => {
    clients = [
      { clientId: "cl-1", name: "Ada Client" },
      { clientId: "cl-2", name: "Bo Client" },
    ]
    invitesData = live([{ id: "i1", clientId: "cl-1", status: "pending" }])
    renderSection()
    const cards = screen.getAllByTestId("unconnected-client-card")
    expect(within(cards[0]).getByTestId("unconnected-client-replaces")).toBeInTheDocument()
    expect(within(cards[1]).queryByTestId("unconnected-client-replaces")).toBeNull()
  })
})

describe("STUDIO-ACT P4: Email invite first, Copy link second", () => {
  const live = { state: "live", invites: [] }

  it("is absent while the email read is off: the card is exactly P1's", () => {
    clients = [{ clientId: "cl-1", name: "Ada Client" }]
    invitesData = live
    renderSection()
    expect(screen.queryByTestId("invite-email-button")).toBeNull()
    expect(screen.getByTestId("unconnected-client-invite")).toHaveTextContent("Invite")
  })

  it("is absent when only the email read is live but the invites read is not", () => {
    clients = [{ clientId: "cl-1", name: "Ada Client" }]
    emailsData = { state: "live", emails: [] }
    renderSection()
    expect(screen.queryByTestId("invite-email-button")).toBeNull()
  })

  it("asks first, naming the client, then sends for that client only", () => {
    clients = [
      { clientId: "cl-1", name: "Ada Client" },
      { clientId: "cl-2", name: "Bo Client" },
    ]
    invitesData = live
    emailsData = { state: "live", emails: [] }
    renderSection()
    const cards = screen.getAllByTestId("unconnected-client-card")
    expect(within(cards[1]).getByTestId("unconnected-client-invite")).toHaveTextContent("Copy link")
    fireEvent.click(within(cards[1]).getByTestId("invite-email-button"))
    expect(mockSend).not.toHaveBeenCalled()
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Email an invitation to Bo Client?")
    fireEvent.click(screen.getByTestId("invite-email-confirm"))
    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockSend.mock.calls[0][0]).toBe("cl-2")
  })

  it("shows the 24-hour bound as 'Already emailed today'", () => {
    clients = [
      { clientId: "cl-1", name: "Ada Client" },
      { clientId: "cl-2", name: "Bo Client" },
    ]
    invitesData = live
    emailsData = { state: "live", emails: [{ id: "e1", clientId: "cl-1", status: "sent", inApp: null, createdAt: null, sentAt: null }] }
    renderSection()
    const cards = screen.getAllByTestId("unconnected-client-card")
    expect(within(cards[0]).getByTestId("invite-email-button")).toBeDisabled()
    expect(within(cards[0]).getByTestId("invite-email-button")).toHaveTextContent("Already emailed today")
    expect(within(cards[1]).getByTestId("invite-email-button")).toBeEnabled()
  })
})

describe("STUDIO-ACT P3: Upload files", () => {
  it("opens the upload dialog for that client", () => {
    clients = [{ clientId: "cl-1", name: "Ada Client" }]
    renderSection()
    fireEvent.click(screen.getByTestId("unconnected-client-upload"))
    expect(screen.getByTestId("client-upload-dialog")).toHaveTextContent("Upload files for Ada Client")
  })
})

it("follows the Studio's search box by name", () => {
  clients = [
    { clientId: "cl-1", name: "Ada Client" },
    { clientId: "cl-2", name: "Bo Client" },
  ]
  renderSection("bo")
  expect(screen.getAllByTestId("unconnected-client-card")).toHaveLength(1)
  expect(screen.getByText("Bo Client")).toBeInTheDocument()
})

it("renders nothing when the search hides every client", () => {
  clients = [{ clientId: "cl-1", name: "Ada Client" }]
  const { container } = renderSection("zzz")
  expect(container).toBeEmptyDOMElement()
  fireEvent.click(document.body)
})
