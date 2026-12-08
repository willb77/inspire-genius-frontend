/** @jest-environment jsdom */
/**
 * STUDIO-ACT P4 — the visible accept step for an existing account a
 * practitioner emailed. Nothing renders unless there is an invitation, and
 * nothing links without pressing Accept.
 */
import { fireEvent, render, screen } from "@testing-library/react"
import "@testing-library/jest-dom"

let forMe: unknown = undefined
const mockAccept = jest.fn()
let acceptPending = false
let acceptVars: string | undefined
// P-C: the share-on-connect read (undefined = still loading) and the acknowledgement
// the Accept hook was built with.
let shareData: { shareOnConnect: boolean } | undefined = { shareOnConnect: false }
const acceptAcks: boolean[] = []
const shareEnabled: boolean[] = []
jest.mock("@/hooks/practitioner/useClientInvites", () => ({
  useInvitesForMe: () => ({ data: forMe }),
  useShareOnConnect: (enabled: boolean) => {
    shareEnabled.push(enabled)
    return { data: shareData }
  },
  useAcceptInviteForMe: (ack: boolean) => {
    acceptAcks.push(ack)
    return { mutate: mockAccept, isPending: acceptPending, variables: acceptVars }
  },
}))
const mockSuccess = jest.fn()
const mockError = jest.fn()
jest.mock("sonner", () => ({ toast: { success: (m: string) => mockSuccess(m), error: (m: string) => mockError(m) } }))

import PractitionerInvitationsCard from "../PractitionerInvitationsCard"

beforeEach(() => {
  forMe = undefined
  acceptPending = false
  acceptVars = undefined
  shareData = { shareOnConnect: false }
  acceptAcks.length = 0
  shareEnabled.length = 0
  mockAccept.mockReset()
  mockSuccess.mockReset()
  mockError.mockReset()
})

it("renders nothing while loading, when off, or with no invitations", () => {
  const { container, rerender } = render(<PractitionerInvitationsCard />)
  expect(container).toBeEmptyDOMElement()
  forMe = { enabled: false, invites: [{ id: "x", practitionerName: "A", sentAt: null }] }
  rerender(<PractitionerInvitationsCard />)
  expect(container).toBeEmptyDOMElement()
  forMe = { enabled: true, invites: [] }
  rerender(<PractitionerInvitationsCard />)
  expect(container).toBeEmptyDOMElement()
})

it("lists each invitation and accepts only on press", () => {
  forMe = {
    enabled: true,
    invites: [
      { id: "e1", practitionerName: "Alice Able", sentAt: null },
      { id: "e2", practitionerName: "Bob Baker", sentAt: null },
    ],
  }
  mockAccept.mockImplementation((_id: string, opts: { onSuccess: (r: unknown) => void }) =>
    opts.onSuccess({ practitionerName: "Bob Baker" }),
  )
  render(<PractitionerInvitationsCard />)
  expect(screen.getAllByTestId("practitioner-invitation")).toHaveLength(2)
  expect(screen.getByText("Alice Able invited you to work with them")).toBeInTheDocument()
  expect(mockAccept).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Accept the invitation from Bob Baker" }))
  expect(mockAccept).toHaveBeenCalledTimes(1)
  expect(mockAccept.mock.calls[0][0]).toBe("e2")
  expect(mockSuccess).toHaveBeenCalledWith("You are now connected to Bob Baker.")
})

it("says plainly when an accept fails", () => {
  forMe = { enabled: true, invites: [{ id: "e1", practitionerName: "Alice Able", sentAt: null }] }
  mockAccept.mockImplementation((_id: string, opts: { onError: (e: unknown) => void }) => opts.onError(new Error("x")))
  render(<PractitionerInvitationsCard />)
  fireEvent.click(screen.getByRole("button", { name: "Accept the invitation from Alice Able" }))
  expect(mockError).toHaveBeenCalledWith(expect.stringMatching(/could not be accepted/))
})

it("locks the buttons while an accept is in flight", () => {
  forMe = { enabled: true, invites: [{ id: "e1", practitionerName: "Alice Able", sentAt: null }] }
  acceptPending = true
  acceptVars = "e1"
  render(<PractitionerInvitationsCard />)
  expect(screen.getByRole("button", { name: "Accept the invitation from Alice Able" })).toBeDisabled()
})

// ── P-C: sharing on connect ───────────────────────────────────────────

const TODAY_BODY =
  "A practitioner invited you by email. Accept to connect your account to theirs. They see only what you choose to share."

it.each([
  ["off", { shareOnConnect: false }],
  ["not yet known", undefined],
])("keeps today's copy byte for byte and acknowledges nothing while sharing is %s", (_l, data) => {
  shareData = data
  forMe = { enabled: true, invites: [{ id: "e1", practitionerName: "Alice Able", sentAt: null }] }
  render(<PractitionerInvitationsCard />)
  expect(screen.getByText(TODAY_BODY)).toBeInTheDocument()
  expect(screen.queryByTestId("practitioner-invitation-share")).toBeNull()
  expect(screen.queryByText(/PRISM/)).toBeNull()
  expect(screen.getByRole("button", { name: "Accept the invitation from Alice Able" })).not.toHaveAttribute(
    "aria-describedby",
  )
  expect(acceptAcks.every((a) => a === false)).toBe(true)
})

it("says what accepting shares, per practitioner, before the click, and acknowledges it", () => {
  shareData = { shareOnConnect: true }
  forMe = {
    enabled: true,
    invites: [
      { id: "e1", practitionerName: "Alice Able", sentAt: null },
      { id: "e2", practitionerName: "Bob Baker", sentAt: null },
    ],
  }
  render(<PractitionerInvitationsCard />)
  expect(screen.queryByText(TODAY_BODY)).toBeNull()
  expect(screen.getByText("A practitioner invited you by email. Accept to connect your account to theirs.")).toBeInTheDocument()
  const lines = screen.getAllByTestId("practitioner-invitation-share")
  expect(lines.map((l) => l.textContent)).toEqual([
    "Accepting shares your goals, PRISM results and assessments with Alice Able. You can turn this off at any time in Settings → Sharing.",
    "Accepting shares your goals, PRISM results and assessments with Bob Baker. You can turn this off at any time in Settings → Sharing.",
  ])
  const button = screen.getByRole("button", { name: "Accept the invitation from Bob Baker" })
  expect(button).toHaveAttribute("aria-describedby", lines[1].id)
  expect(mockAccept).not.toHaveBeenCalled()
  expect(acceptAcks.at(-1)).toBe(true)
})

it("does not ask about sharing when there is nothing to accept", () => {
  forMe = { enabled: true, invites: [] }
  render(<PractitionerInvitationsCard />)
  expect(shareEnabled.every((e) => e === false)).toBe(true)
})
