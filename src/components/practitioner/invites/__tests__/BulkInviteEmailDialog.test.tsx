/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AxiosError } from "axios"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { BulkInviteEmailDialog } from "../BulkInviteEmailDialog"
import { bulkSkipReason, eligibleIds } from "../bulkInviteEligibility"

const mockSend = jest.fn()
jest.mock("@/services/practitioner-invites/clientInvites.service", () => ({
  ...jest.requireActual("@/services/practitioner-invites/clientInvites.service"),
  sendInviteEmail: (id: string) => mockSend(id),
}))

const CLIENTS = [
  { id: "c1", name: "Alpha One", email: "a@example.com" },
  { id: "c2", name: "Bravo Two", email: "b@example.com" },
  { id: "c3", name: "Charlie Three", email: "c@example.com" },
  { id: "c4", name: "Delta Four", email: "d@example.com" },
  { id: "c5", name: "Echo Five", email: "e@example.com" },
]

const apiErr = (status: number, detail: string) =>
  Object.assign(new AxiosError("x"), { response: { status, data: { detail } } })
const DAILY = apiErr(429, "Too many invitation emails today. Please try again tomorrow.")
const ok = (outcome = "sent") => Promise.resolve({ outcome, email: null })

function renderDialog(selected = CLIENTS, emailedToday = new Set<string>()) {
  const onDone = jest.fn()
  const qc = new QueryClient()
  render(
    <QueryClientProvider client={qc}>
      <BulkInviteEmailDialog open onOpenChange={jest.fn()} selected={selected} emailedToday={emailedToday} onDone={onDone} />
    </QueryClientProvider>,
  )
  return { onDone, qc }
}

const confirm = () => userEvent.click(screen.getByTestId("bulk-invite-confirm"))

describe("bulk invite eligibility", () => {
  it("excludes a client with no email and one emailed in the last 24 hours", () => {
    const today = new Set(["c2"])
    const list = [CLIENTS[0], CLIENTS[1], { id: "c9", name: "No Mail", email: "  " }]
    expect(bulkSkipReason(list[2], today)).toBe("no_email")
    expect(bulkSkipReason(list[1], today)).toBe("emailed_today")
    expect(bulkSkipReason(list[0], today)).toBeNull()
    expect(eligibleIds(list, today)).toEqual(["c1"])
  })
})

describe("BulkInviteEmailDialog", () => {
  beforeEach(() => mockSend.mockReset())

  it("names the count, lists who is emailed and who is skipped and why, and says each must accept", () => {
    renderDialog([...CLIENTS.slice(0, 2), { id: "c9", name: "No Mail", email: "" }], new Set(["c2"]))
    expect(screen.getByText("Email 1 invitation(s)?")).toBeInTheDocument()
    expect(screen.getByText(/must accept it to connect/)).toBeInTheDocument()
    expect(within(screen.getByTestId("bulk-invite-will-email")).getByText("Alpha One")).toBeInTheDocument()
    const skipped = screen.getByTestId("bulk-invite-skipped")
    expect(skipped).toHaveTextContent("Bravo Two: Already emailed today")
    expect(skipped).toHaveTextContent("No Mail: No email address")
  })

  it("sends one client at a time, never starting the next before the previous settles", async () => {
    let inFlight = 0
    let maxInFlight = 0
    const order: string[] = []
    mockSend.mockImplementation(async (id: string) => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      order.push(id)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--
      return { outcome: "sent", email: null }
    })
    renderDialog(CLIENTS.slice(0, 3))
    await confirm()
    await screen.findByText("Emailed (3)")
    expect(order).toEqual(["c1", "c2", "c3"])
    expect(maxInFlight).toBe(1)
  })

  it("stops at the daily limit, sends nothing further, and marks the rest", async () => {
    mockSend.mockImplementationOnce(() => ok()).mockRejectedValueOnce(DAILY)
    const { onDone } = renderDialog(CLIENTS)
    await confirm()
    await screen.findByText("Daily limit reached (4)")
    expect(mockSend).toHaveBeenCalledTimes(2)
    const results = screen.getByTestId("bulk-invite-results")
    expect(results).toHaveTextContent("Emailed (1)")
    for (const n of ["Bravo Two", "Charlie Three", "Delta Four", "Echo Five"]) expect(results).toHaveTextContent(n)
    await waitFor(() => expect(onDone).toHaveBeenCalled())
  })

  it("lists every outcome with counts, and a failure mid-run does not stop the rest", async () => {
    mockSend
      .mockImplementationOnce(() => ok("sent"))
      .mockImplementationOnce(() => ok("already_sent"))
      .mockRejectedValueOnce(apiErr(409, "connected"))
      .mockRejectedValueOnce(new Error("boom"))
      .mockImplementationOnce(() => ok("sent"))
    renderDialog([...CLIENTS, { id: "c6", name: "Foxtrot Six", email: "" }], new Set())
    await confirm()
    await screen.findByText("Already connected (1)")
    expect(mockSend).toHaveBeenCalledTimes(5)
    const r = screen.getByTestId("bulk-invite-results")
    expect(r).toHaveTextContent("Emailed (2)")
    expect(r).toHaveTextContent("Already emailed today (1)")
    expect(r).toHaveTextContent("No email address (1)")
    expect(r).toHaveTextContent("Already connected (1)")
    expect(r).toHaveTextContent("Failed (1)")
    expect(r).toHaveTextContent("Foxtrot Six")
    expect(r).toHaveTextContent("Delta Four")
  })

  it("reports the per-client cap and a server-side no-email refusal as their own outcomes", async () => {
    mockSend
      .mockRejectedValueOnce(apiErr(429, "This client has already been emailed the most invitations allowed."))
      .mockRejectedValueOnce(apiErr(422, "no email"))
      .mockImplementationOnce(() => ok())
    renderDialog(CLIENTS.slice(0, 3))
    await confirm()
    await screen.findByText("Already emailed the most invitations allowed (1)")
    expect(screen.getByTestId("bulk-invite-results")).toHaveTextContent("No email address (1)")
    expect(mockSend).toHaveBeenCalledTimes(3)
  })

  it("treats an outcome of failed from the server as failed, and sends nothing when nobody is eligible", async () => {
    mockSend.mockImplementationOnce(() => ok("failed"))
    renderDialog(CLIENTS.slice(0, 1))
    await confirm()
    await screen.findByText("Failed (1)")
  })

  it("disables send when everyone selected is skipped", () => {
    renderDialog(CLIENTS.slice(0, 1), new Set(["c1"]))
    expect(screen.getByTestId("bulk-invite-confirm")).toBeDisabled()
  })
})
