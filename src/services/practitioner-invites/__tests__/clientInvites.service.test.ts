import { AxiosError, AxiosHeaders } from "axios"
import {
  CLAIM_PATH,
  FOR_ME_PATH,
  INVITE_EMAIL_PATH,
  INVITES_PATH,
  SHARE_ON_CONNECT_PATH,
  acceptInviteForMe,
  getShareOnConnect,
  listInviteEmails,
  listInvitesForMe,
  sendInviteEmail,
  claimClientInvite,
  createClientInvite,
  inviteErrorMessage,
  listClientInvites,
  revokeClientInvite,
  rotateClientInvite,
} from "../clientInvites.service"

const mockGet = jest.fn()
const mockPost = jest.fn()
jest.mock("@/lib/agentApi", () => ({
  agentApi: {
    get: (...a: unknown[]) => mockGet(...a),
    post: (...a: unknown[]) => mockPost(...a),
  },
}))

function httpError(status: number, detail: unknown = "x"): AxiosError {
  return new AxiosError("fail", "ERR", undefined, undefined, {
    status,
    statusText: "",
    data: { detail },
    headers: {},
    config: { headers: new AxiosHeaders() },
  })
}

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde"
const INVITE = {
  id: "i-1",
  clientId: "c-1",
  email: "c@example.com",
  status: "pending",
  createdAt: null,
  expiresAt: null,
  claimedAt: null,
  claimedEmail: null,
  revokedAt: null,
  rotatedFrom: null,
}

beforeEach(() => {
  mockGet.mockReset()
  mockPost.mockReset()
})

describe("listClientInvites", () => {
  it("returns the live list", async () => {
    mockGet.mockResolvedValue({ data: { status: true, data: { invites: [INVITE] } } })
    await expect(listClientInvites()).resolves.toEqual({ state: "live", invites: [INVITE] })
    expect(mockGet).toHaveBeenCalledWith(INVITES_PATH)
  })
  it("treats the plain 404 (switch does not apply) as off", async () => {
    mockGet.mockRejectedValue(httpError(404, "Not Found"))
    await expect(listClientInvites()).resolves.toEqual({ state: "off" })
  })
  it("treats 403 (programme off) as off", async () => {
    mockGet.mockRejectedValue(httpError(403))
    await expect(listClientInvites()).resolves.toEqual({ state: "off" })
  })
  it("throws anything else, so the page says it could not load", async () => {
    mockGet.mockRejectedValue(httpError(500))
    await expect(listClientInvites()).rejects.toBeInstanceOf(AxiosError)
  })
  it("defaults a missing list to empty", async () => {
    mockGet.mockResolvedValue({ data: { status: true, data: {} } })
    await expect(listClientInvites()).resolves.toEqual({ state: "live", invites: [] })
  })
})

describe("create / revoke / rotate", () => {
  it("creates with the client id in the body", async () => {
    mockPost.mockResolvedValue({ data: { data: { invite: INVITE, invitePath: `/signup#invite=${TOKEN}` } } })
    const res = await createClientInvite("c-1")
    expect(mockPost).toHaveBeenCalledWith(INVITES_PATH, { clientId: "c-1" })
    expect(res.invitePath).toBe(`/signup#invite=${TOKEN}`)
  })
  it("revokes by id", async () => {
    mockPost.mockResolvedValue({ data: { data: { invite: { ...INVITE, status: "revoked" } } } })
    const res = await revokeClientInvite("i-1")
    expect(mockPost).toHaveBeenCalledWith(`${INVITES_PATH}/i-1/revoke`)
    expect(res.status).toBe("revoked")
  })
  it("rotates by id and returns the new one-time path", async () => {
    mockPost.mockResolvedValue({ data: { data: { invite: INVITE, invitePath: "/signup#invite=new" } } })
    const res = await rotateClientInvite("i/1")
    expect(mockPost).toHaveBeenCalledWith(`${INVITES_PATH}/i%2F1/rotate`)
    expect(res.invitePath).toBe("/signup#invite=new")
  })
})

describe("claimClientInvite", () => {
  it("sends the token in the BODY, never the URL", async () => {
    mockPost.mockResolvedValue({ data: { status: true, data: { practitionerName: "Dr P" } } })
    await expect(claimClientInvite(TOKEN)).resolves.toEqual({ outcome: "claimed", practitionerName: "Dr P" })
    expect(mockPost).toHaveBeenCalledTimes(1)
    const [url, body] = mockPost.mock.calls[0]
    expect(url).toBe(CLAIM_PATH)
    expect(String(url)).not.toContain(TOKEN)
    expect(String(url)).not.toContain("?")
    expect(body).toEqual({ token: TOKEN })
  })
  it("falls back to a generic name", async () => {
    mockPost.mockResolvedValue({ data: { status: true, data: {} } })
    await expect(claimClientInvite(TOKEN)).resolves.toEqual({
      outcome: "claimed",
      practitionerName: "your practitioner",
    })
  })
  it.each([
    [404, "not_valid"],
    [429, "too_many"],
    [422, "own_invite"],
    [403, "error"],
    [500, "error"],
  ])("maps %s to %s and never throws", async (status, outcome) => {
    mockPost.mockRejectedValue(httpError(status))
    await expect(claimClientInvite(TOKEN)).resolves.toEqual({ outcome })
  })
  it("maps a network failure to error", async () => {
    mockPost.mockRejectedValue(new Error("offline"))
    await expect(claimClientInvite(TOKEN)).resolves.toEqual({ outcome: "error" })
  })
})

describe("inviteErrorMessage", () => {
  it("returns a string detail only", () => {
    expect(inviteErrorMessage(httpError(409, "This client is already connected to an account."))).toBe(
      "This client is already connected to an account.",
    )
    expect(inviteErrorMessage(httpError(422, [{ message: "x" }]))).toBeUndefined()
    expect(inviteErrorMessage(new Error("plain"))).toBeUndefined()
  })
})

describe("STUDIO-ACT P4: invite email", () => {
  beforeEach(() => {
    mockGet.mockReset()
    mockPost.mockReset()
  })

  it("reads the last-24h emails, and 404/403 as off", async () => {
    mockGet.mockResolvedValueOnce({ data: { status: true, data: { emails: [{ id: "e1" }] } } })
    expect(await listInviteEmails()).toEqual({ state: "live", emails: [{ id: "e1" }] })
    expect(mockGet).toHaveBeenCalledWith(INVITE_EMAIL_PATH)
    mockGet.mockRejectedValueOnce(httpError(404))
    expect(await listInviteEmails()).toEqual({ state: "off" })
    mockGet.mockRejectedValueOnce(httpError(403))
    expect(await listInviteEmails()).toEqual({ state: "off" })
    mockGet.mockRejectedValueOnce(httpError(500))
    await expect(listInviteEmails()).rejects.toBeTruthy()
  })

  it("sends with only the client id in the body", async () => {
    mockPost.mockResolvedValueOnce({ data: { status: true, data: { outcome: "sent", email: null } } })
    expect(await sendInviteEmail("c-1")).toEqual({ outcome: "sent", email: null })
    expect(mockPost).toHaveBeenCalledWith(INVITE_EMAIL_PATH, { clientId: "c-1" })
  })

  it("lists for-me invites and accepts one by an encoded id", async () => {
    mockGet.mockResolvedValueOnce({ data: { status: true, data: { enabled: true, invites: [{ id: "x" }] } } })
    expect(await listInvitesForMe()).toEqual({ enabled: true, invites: [{ id: "x" }] })
    expect(mockGet).toHaveBeenCalledWith(FOR_ME_PATH)
    mockGet.mockResolvedValueOnce({ data: { status: true, data: {} } })
    expect(await listInvitesForMe()).toEqual({ enabled: false, invites: [] })
    mockPost.mockResolvedValueOnce({ data: { status: true, data: { practitionerName: "Alice" } } })
    expect(await acceptInviteForMe("a/b")).toEqual({ practitionerName: "Alice" })
    expect(mockPost).toHaveBeenCalledWith(`${FOR_ME_PATH}/a%2Fb/accept`)
    mockPost.mockResolvedValueOnce({ data: { status: true, data: {} } })
    expect(await acceptInviteForMe("z")).toEqual({ practitionerName: "your practitioner" })
  })

  // ── P-C: sharing on connect ─────────────────────────────────────────

  it("P-C: accept and claim carry shareAcknowledged only when asked to", async () => {
    mockPost.mockResolvedValue({ data: { status: true, data: { practitionerName: "Alice" } } })
    await acceptInviteForMe("e1", false)
    expect(mockPost).toHaveBeenLastCalledWith(`${FOR_ME_PATH}/e1/accept`)
    await acceptInviteForMe("e1", true)
    expect(mockPost).toHaveBeenLastCalledWith(`${FOR_ME_PATH}/e1/accept`, { shareAcknowledged: true })
    await claimClientInvite(TOKEN)
    expect(mockPost).toHaveBeenLastCalledWith(CLAIM_PATH, { token: TOKEN })
    await claimClientInvite(TOKEN, true)
    expect(mockPost).toHaveBeenLastCalledWith(CLAIM_PATH, { token: TOKEN, shareAcknowledged: true })
  })

  it("P-C: reads share-on-connect, and any failure or odd shape is false", async () => {
    mockGet.mockResolvedValueOnce({ data: { status: true, data: { shareOnConnect: true } } })
    expect(await getShareOnConnect()).toEqual({ shareOnConnect: true })
    expect(mockGet).toHaveBeenLastCalledWith(SHARE_ON_CONNECT_PATH)
    expect(SHARE_ON_CONNECT_PATH).toBe("/v1/agents/practitioner-registry/share-on-connect")
    mockGet.mockResolvedValueOnce({ data: { status: true, data: { shareOnConnect: "yes" } } })
    expect(await getShareOnConnect()).toEqual({ shareOnConnect: false })
    mockGet.mockResolvedValueOnce({ data: {} })
    expect(await getShareOnConnect()).toEqual({ shareOnConnect: false })
    mockGet.mockRejectedValueOnce(httpError(500))
    expect(await getShareOnConnect()).toEqual({ shareOnConnect: false })
  })
})
