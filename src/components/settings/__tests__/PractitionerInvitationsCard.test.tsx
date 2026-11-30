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
jest.mock("@/hooks/practitioner/useClientInvites", () => ({
  useInvitesForMe: () => ({ data: forMe }),
  useAcceptInviteForMe: () => ({ mutate: mockAccept, isPending: acceptPending, variables: acceptVars }),
}))
const mockSuccess = jest.fn()
const mockError = jest.fn()
jest.mock("sonner", () => ({ toast: { success: (m: string) => mockSuccess(m), error: (m: string) => mockError(m) } }))

import PractitionerInvitationsCard from "../PractitionerInvitationsCard"

beforeEach(() => {
  forMe = undefined
  acceptPending = false
  acceptVars = undefined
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
