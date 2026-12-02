/**
 * Backend-mode tests for coachClient.service — the flag-on branch
 * (VITE_COACH_BACKEND === "true") that calls /v1/agents/coach/* via agentApi.
 *
 * jest rewrites import.meta.env → process.env (see jest.vite-env-transform), and
 * USE_COACH_BACKEND is read at module load — so we set the env var, then import
 * the service dynamically after resetModules. The stub-mode branch is covered by
 * coachClient.service.test.ts (flag unset).
 */
const mockGet = jest.fn()
const mockPost = jest.fn()
const mockPut = jest.fn()
jest.mock("@/lib/agentApi", () => ({ agentApi: { get: mockGet, post: mockPost, put: mockPut } }))

type Svc = typeof import("../coachClient.service")

const env = (data: unknown) => ({ data: { status: true, data } })

describe("coachClient.service (backend mode)", () => {
  let svc: Svc

  beforeAll(async () => {
    process.env.VITE_COACH_BACKEND = "true"
    jest.resetModules()
    svc = await import("../coachClient.service")
  })

  afterAll(() => {
    delete process.env.VITE_COACH_BACKEND
  })

  beforeEach(() => {
    mockGet.mockReset()
    mockPost.mockReset()
    mockPut.mockReset()
  })

  // Walk F2: PRISM comes from prism_state when the backend sends it;
  // assessment_status is an intake field and is not PRISM.
  test.each([
    ["shared", "2026-11-20T10:00:00Z", "ready", "2026-11-20T10:00:00Z"],
    ["not_shared", null, "not_shared", null],
    ["unavailable", null, "unavailable", null],
    ["not_linked", null, "none", null],
    ["no_prism", null, "none", null],
  ] as const)("prism_state %s maps to prismStatus", async (state, at, status, assessedAt) => {
    mockGet.mockResolvedValueOnce(
      env([{ client_id: "u1", first_name: "Ada", assessment_status: "intake-pending", prism_state: state, prism_assessed_at: at }]),
    )
    const [c] = await svc.listClients()
    expect(c.prismStatus).toBe(status)
    expect(c.prismAssessedAt).toBe(assessedAt)
    expect(c.prismScore).toBeNull()
  })

  test("a backend without prism_state keeps the old assessment_status reading (no regression before promote)", async () => {
    mockGet.mockResolvedValueOnce(
      env([
        { client_id: "u1", first_name: "Ada", assessment_status: "intake-pending" },
        { client_id: "u2", first_name: "Bo", assessment_status: "ready" },
        { client_id: "u3", first_name: "Cy", assessment_status: "in_progress" },
      ]),
    )
    const rows = await svc.listClients()
    expect(rows.map((r) => r.prismStatus)).toEqual(["none", "ready", "in_progress"])
    expect(rows.map((r) => r.prismAssessedAt)).toEqual([null, null, null])
  })

  test("listClients calls the real endpoint and maps rows", async () => {
    mockGet.mockResolvedValueOnce(
      env([
        { client_id: "u1", first_name: "Ada", last_name: "Lovelace", email: "ada@x.com", org: "Analytical", assessment_status: "ready" },
      ]),
    )
    const clients = await svc.listClients()
    expect(mockGet).toHaveBeenCalledWith("/v1/agents/coach/clients")
    expect(clients).toEqual([
      expect.objectContaining({ id: "u1", name: "Ada Lovelace", email: "ada@x.com", org: "Analytical", prismStatus: "ready", sessions: 0, resourcesPresent: 0 }),
    ])
  })

  test("getClient maps a detail with all resource keys defaulting false", async () => {
    mockGet.mockResolvedValueOnce(env({ client_id: "u1", first_name: "Ada", assessment_status: "intake-pending" }))
    const detail = await svc.getClient("u1")
    expect(mockGet).toHaveBeenCalledWith("/v1/agents/coach/clients/u1")
    expect(detail?.id).toBe("u1")
    expect(detail?.prismStatus).toBe("none")
    expect(Object.values(detail!.resources).every((v) => v === false)).toBe(true)
    expect(detail?.sessionsList).toEqual([])
  })

  test("getClient returns null when the backend rejects (403/404)", async () => {
    mockGet.mockRejectedValueOnce(new Error("403"))
    const detail = await svc.getClient("forbidden")
    expect(detail).toBeNull()
  })

  test("addClient posts and maps the created client", async () => {
    mockPost.mockResolvedValueOnce(env({ client_id: "new1", first_name: "New", email: "new@x.com", org: "Acme" }))
    const client = await svc.addClient({ name: "New Person", email: "new@x.com", org: "Acme" })
    expect(mockPost).toHaveBeenCalledWith("/v1/agents/coach/clients", { name: "New Person", email: "new@x.com", org: "Acme" })
    expect(client).toEqual(expect.objectContaining({ id: "new1", email: "new@x.com", org: "Acme" }))
  })

  test("bulkImportClients posts rows and returns the imported count", async () => {
    mockPost.mockResolvedValueOnce(env({ imported: 3 }))
    const result = await svc.bulkImportClients([{ name: "A", email: "a@x.com" }])
    expect(mockPost).toHaveBeenCalledWith("/v1/agents/coach/clients/import", { rows: [{ name: "A", email: "a@x.com" }] })
    expect(result).toEqual({ imported: 3 })
  })

  test("listSchedule maps backend sessions to schedule entries", async () => {
    mockGet.mockResolvedValueOnce(
      env([{ session_id: "s1", client_id: "u1", starts_at: "2026-08-01T15:00:00+00:00", duration_min: 30, topic: "Kickoff" }]),
    )
    const entries = await svc.listSchedule()
    expect(entries).toEqual([
      { id: "s1", clientId: "u1", clientName: "u1", startsAt: "2026-08-01T15:00:00+00:00", durationMin: 30, topic: "Kickoff", location: null },
    ])
  })

  test("listSchedule carries a session's location through", async () => {
    mockGet.mockResolvedValueOnce(
      env([{ session_id: "s1", client_id: "u1", starts_at: "2026-08-01T15:00:00+00:00", duration_min: 30, topic: "K", location: "https://zoom.us/j/1" }]),
    )
    const entries = await svc.listSchedule()
    expect(entries[0].location).toBe("https://zoom.us/j/1")
  })

  test("getMeetingRoom / saveMeetingRoom use the schedule preferences route", async () => {
    mockGet.mockResolvedValueOnce(env({ defaultLocation: "https://zoom.us/my/a" }))
    expect(await svc.getMeetingRoom()).toEqual({ link: "https://zoom.us/my/a" })
    expect(mockGet).toHaveBeenCalledWith("/v1/agents/coach/schedule/preferences")
    mockPut.mockResolvedValueOnce(env({ defaultLocation: null }))
    expect(await svc.saveMeetingRoom("  ")).toEqual({ link: null })
    expect(mockPut).toHaveBeenCalledWith("/v1/agents/coach/schedule/preferences", { defaultLocation: "" })
  })

  test("createSessionsBulk omits location unless given, and passes it when given", async () => {
    mockPost.mockResolvedValue(env({ created: 0, sessions: [] }))
    const base = { clientIds: ["u1"], startsAt: "2026-08-01T15:00:00+00:00", durationMin: 30, spacingMin: 0, topic: "K", message: "", sendInvites: false }
    await svc.createSessionsBulk(base)
    expect("location" in mockPost.mock.calls[0][1]).toBe(false)
    await svc.createSessionsBulk({ ...base, location: "https://zoom.us/j/1" })
    expect(mockPost.mock.calls[1][1].location).toBe("https://zoom.us/j/1")
  })

  test("createSessionsBulk posts and reports created count, no client-side email", async () => {
    mockPost.mockResolvedValueOnce(
      env({ created: 1, sessions: [{ session_id: "s1", client_id: "u1", starts_at: "2026-08-01T15:00:00+00:00", duration_min: 30, topic: "K" }] }),
    )
    const result = await svc.createSessionsBulk({
      clientIds: ["u1", "not-owned"],
      startsAt: "2026-08-01T15:00:00+00:00",
      durationMin: 30,
      spacingMin: 0,
      topic: "K",
      message: "",
      sendInvites: true,
    })
    expect(mockPost).toHaveBeenCalledWith("/v1/agents/coach/schedule/sessions", expect.objectContaining({ clientIds: ["u1", "not-owned"] }))
    expect(result.created).toBe(1)
    expect(result.emailed).toBe(0) // the server sent no count: never assume one
    expect(result.notEmailed).toBe(0)
    expect(result.entries).toHaveLength(1)
  })

  test("createSessionsBulk reports the server's emailed and notEmailed (PW-MEET-3)", async () => {
    mockPost.mockResolvedValueOnce(
      env({
        created: 2,
        sessions: [],
        emailed: 1,
        notEmailed: [{ sessionId: "s2", clientId: "u2", reason: "no email on file" }],
      }),
    )
    const result = await svc.createSessionsBulk({
      clientIds: ["u1", "u2"], startsAt: "2026-08-01T15:00:00+00:00", durationMin: 30,
      spacingMin: 0, topic: "K", message: "", sendInvites: true,
    })
    expect(mockPost.mock.calls[0][1].sendInvites).toBe(true)
    expect(result.emailed).toBe(1)
    expect(result.notEmailed).toBe(1)
  })

  test("getSessionInvitesStatus: on only when the server says true; 404 or error is off", async () => {
    mockGet.mockResolvedValueOnce(env({ enabled: true }))
    expect(await svc.getSessionInvitesStatus()).toEqual({ enabled: true })
    expect(mockGet).toHaveBeenCalledWith("/v1/agents/coach/schedule/invites-status")
    mockGet.mockResolvedValueOnce(env({ enabled: "yes" }))
    expect(await svc.getSessionInvitesStatus()).toEqual({ enabled: false })
    mockGet.mockRejectedValueOnce(Object.assign(new Error("404"), { response: { status: 404 } }))
    expect(await svc.getSessionInvitesStatus()).toEqual({ enabled: false })
  })

  // MSCH-F1: the page's <input type="datetime-local"> has no offset, and the
  // server refuses a time without one. The service sends the browser's instant.
  test("createSessionsBulk sends the local start time as a UTC instant", async () => {
    mockPost.mockResolvedValueOnce(env({ created: 0, sessions: [] }))
    await svc.createSessionsBulk({
      clientIds: ["u1"],
      startsAt: "2026-10-20T10:00",
      durationMin: 30,
      spacingMin: 0,
      topic: "K",
      message: "",
      sendInvites: false,
    })
    const sent = mockPost.mock.calls[0][1].startsAt as string
    expect(sent).toBe(new Date("2026-10-20T10:00").toISOString())
    expect(sent).toMatch(/Z$/)
  })

  test("createSessionsBulk rejects an invalid start time without posting", async () => {
    await expect(
      svc.createSessionsBulk({
        clientIds: ["u1"],
        startsAt: "not a date",
        durationMin: 30,
        spacingMin: 0,
        topic: "K",
        message: "",
        sendInvites: false,
      }),
    ).rejects.toThrow("Start time is not a valid date")
    expect(mockPost).not.toHaveBeenCalled()
  })

  test("getCreditsSummary reads clients under management and ignores the legacy balance keys", async () => {
    mockGet.mockResolvedValueOnce(
      env({ clients_under_management: 0, balance: 0, allocated: 0, used: 0, provisioned: false }),
    )
    const summary = await svc.getCreditsSummary()
    expect(mockGet).toHaveBeenCalledWith("/v1/agents/coach/credits")
    expect(summary).toEqual({ clientsUnderManagement: 0 })
  })

  test("getCreditsSummary reports null, not zero, when an older backend omits the count", async () => {
    mockGet.mockResolvedValueOnce(env({ balance: 0, allocated: 0, used: 0, provisioned: false }))
    const summary = await svc.getCreditsSummary()
    expect(summary).toEqual({ clientsUnderManagement: null })
  })

  test("getClientUsage maps usage rows", async () => {
    mockGet.mockResolvedValueOnce(env([{ clientId: "u1", name: "Ada Lovelace", sessions: 2, creditsUsed: 0 }]))
    const usage = await svc.getClientUsage()
    expect(usage).toEqual([{ clientName: "Ada Lovelace", sessions: 2, creditsUsed: 0, lastActive: "" }])
  })
})
