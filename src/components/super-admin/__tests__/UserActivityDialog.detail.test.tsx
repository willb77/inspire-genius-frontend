/**
 * Activity popup detail: account summary, sign-in method, first sign-in,
 * 30-day count, and the "invitation has not caught up" notice.
 *
 * What these refuse to claim: a method nobody recorded is "Unknown", never
 * "Password"; the lag notice appears only once sign-ins have actually loaded;
 * and an older backend that sends none of the new fields gets no zeros.
 */
import { render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

import { UserActivityDialog, type ActivityUser } from "../UserActivityDialog"
import { getUserActivity } from "@/services/audit/userActivity.service"

jest.mock("@/services/audit/userActivity.service", () => ({
  getUserActivity: jest.fn(),
}))
const mockGet = getUserActivity as jest.Mock

const BASE: ActivityUser = {
  id: "u1",
  name: "Ada Example",
  email: "ada@example.com",
  role: "User",
  status: "Active",
  invitationStatus: "expired",
}

function renderDialog(user: ActivityUser = BASE) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <UserActivityDialog open onOpenChange={() => {}} user={user} />
    </QueryClientProvider>,
  )
}

const LOGIN = {
  at: "2026-11-18T14:05:00Z",
  ipAddress: "203.0.113.10",
  userAgent: "UA",
  action: "auth.user.login",
  authMethod: "password",
}

beforeEach(() => jest.clearAllMocks())

it("shows the account summary from the row it was opened on", async () => {
  mockGet.mockResolvedValue({ userId: "u1", lastLogin: null, loginCount: 0, locationRecorded: false, activity: [] })
  renderDialog()
  const account = await screen.findByRole("region", { name: "Account" })
  expect(account).toHaveTextContent("User")
  expect(account).toHaveTextContent("Active")
  expect(account).toHaveTextContent("Expired")
})

it("has no account summary when the caller only has an id", async () => {
  mockGet.mockResolvedValue({ userId: "u1", lastLogin: null, loginCount: 0, locationRecorded: false, activity: [] })
  renderDialog({ id: "u1", email: "ada@example.com" })
  await screen.findByText(/never signed in/i)
  expect(screen.queryByRole("region", { name: "Account" })).not.toBeInTheDocument()
})

it("shows method, first sign-in, 30-day count and method breakdown", async () => {
  mockGet.mockResolvedValue({
    userId: "u1",
    lastLogin: LOGIN,
    loginCount: 6,
    firstLogin: { at: "2026-10-27T09:00:00Z" },
    loginsLast30Days: 2,
    loginMethods: { password: 3, magic_link: 1, other: 0, unrecorded: 2 },
    locationRecorded: false,
    activity: [],
  })
  renderDialog()
  expect(await screen.findByText("Password")).toBeInTheDocument()
  expect(screen.getByText("Last 30 days")).toBeInTheDocument()
  expect(screen.getByText("First sign-in")).toBeInTheDocument()
  expect(screen.getByText("Password 3 · Magic link 1 · Method not recorded 2")).toBeInTheDocument()
})

it("labels a sign-in with no recorded method Unknown, never Password", async () => {
  mockGet.mockResolvedValue({
    userId: "u1",
    lastLogin: { ...LOGIN, action: "login", ipAddress: null, authMethod: null },
    loginCount: 4,
    locationRecorded: false,
    activity: [],
  })
  renderDialog()
  expect(await screen.findByText("Unknown")).toBeInTheDocument()
  expect(screen.queryByText("Password")).not.toBeInTheDocument()
})

it("omits the new rows against an older backend rather than showing zeros", async () => {
  mockGet.mockResolvedValue({
    userId: "u1",
    lastLogin: { ...LOGIN, authMethod: undefined },
    loginCount: 3,
    locationRecorded: false,
    activity: [],
  })
  renderDialog()
  await screen.findByText("Total sign-ins")
  expect(screen.queryByText("Last 30 days")).not.toBeInTheDocument()
  expect(screen.queryByText("First sign-in")).not.toBeInTheDocument()
  expect(screen.queryByText("Sign-in methods")).not.toBeInTheDocument()
})

it("titles a sign-in event with its method and leaves other events raw", async () => {
  mockGet.mockResolvedValue({
    userId: "u1",
    lastLogin: LOGIN,
    loginCount: 2,
    locationRecorded: false,
    activity: [
      { id: "e1", at: "2026-11-18T14:05:00Z", action: "auth.user.login", authMethod: "magic_link" },
      { id: "e2", at: "2026-11-18T14:00:00Z", action: "document.uploaded", authMethod: null },
    ],
  })
  renderDialog()
  expect(await screen.findByText("Signed in — magic link")).toBeInTheDocument()
  expect(screen.getByText("document.uploaded")).toBeInTheDocument()
})

describe("invitation lag notice", () => {
  it("appears when they have signed in but the invitation is not Accepted", async () => {
    mockGet.mockResolvedValue({ userId: "u1", lastLogin: LOGIN, loginCount: 6, locationRecorded: false, activity: [] })
    renderDialog()
    expect(await screen.findByRole("status")).toHaveTextContent(/signed in 6 times/i)
    expect(screen.getByRole("status")).toHaveTextContent(/still reads Expired/i)
  })

  it("does not appear when the invitation is Accepted", async () => {
    mockGet.mockResolvedValue({ userId: "u1", lastLogin: LOGIN, loginCount: 6, locationRecorded: false, activity: [] })
    renderDialog({ ...BASE, invitationStatus: "accepted" })
    await screen.findByText("Total sign-ins")
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("does not appear for someone who has never signed in", async () => {
    mockGet.mockResolvedValue({ userId: "u1", lastLogin: null, loginCount: 0, locationRecorded: false, activity: [] })
    renderDialog()
    await screen.findByText(/never signed in/i)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("does not appear when the read failed", async () => {
    mockGet.mockRejectedValue(new Error("403 Forbidden"))
    renderDialog()
    await screen.findByText(/could not load activity/i)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })
})
