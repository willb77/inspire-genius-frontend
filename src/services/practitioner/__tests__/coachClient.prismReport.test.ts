/**
 * PRACT-PRISM-PDF — the client's report PDF from the My Clients page. The page
 * names the client only by its coach-record id; stub mode never calls the
 * backend; a refusal throws so the page shows no link.
 */
const mockGet = jest.fn()
jest.mock("@/lib/agentApi", () => ({ agentApi: { get: mockGet, post: jest.fn() } }))
jest.mock("@/services/documents/documentService", () => ({
  initiateUpload: jest.fn(),
  uploadToS3: jest.fn(),
  triggerProcessing: jest.fn(),
}))

type Svc = typeof import("../coachClient.service")
const env = (data: unknown) => ({ data: { status: true, data } })

describe("client PRISM report (backend mode)", () => {
  let svc: Svc

  beforeAll(async () => {
    process.env.VITE_COACH_BACKEND = "true"
    jest.resetModules()
    svc = await import("../coachClient.service")
  })
  afterAll(() => { delete process.env.VITE_COACH_BACKEND })
  beforeEach(() => jest.clearAllMocks())

  it("reads availability from the per-client route", async () => {
    mockGet.mockResolvedValueOnce(env({ available: true, pdf_available: true }))
    await expect(svc.getClientPrismReport("c 1")).resolves.toEqual({ pdfAvailable: true })
    expect(mockGet).toHaveBeenCalledWith("/v1/agents/coach/clients/c%201/prism/report")
  })

  it("is unavailable unless the server says pdf_available", async () => {
    mockGet.mockResolvedValueOnce(env({ available: false, pdf_available: false }))
    await expect(svc.getClientPrismReport("c1")).resolves.toEqual({ pdfAvailable: false })
  })

  it("throws on a refusal", async () => {
    mockGet.mockRejectedValueOnce(Object.assign(new Error("nope"), { response: { status: 404 } }))
    await expect(svc.getClientPrismReport("c1")).rejects.toThrow("nope")
  })

  it("returns the presigned URL from the download route", async () => {
    mockGet.mockResolvedValueOnce(env({ url: "https://s3/x.pdf", kind: "pdf" }))
    await expect(svc.getClientPrismReportDownloadUrl("c1")).resolves.toEqual({ url: "https://s3/x.pdf" })
    expect(mockGet).toHaveBeenCalledWith("/v1/agents/coach/clients/c1/prism/report/download")
  })

  it("throws when no URL comes back", async () => {
    mockGet.mockResolvedValueOnce(env({}))
    await expect(svc.getClientPrismReportDownloadUrl("c1")).rejects.toThrow()
  })
})

describe("client PRISM report (stub mode)", () => {
  let svc: Svc

  beforeAll(async () => {
    delete process.env.VITE_COACH_BACKEND
    jest.resetModules()
    svc = await import("../coachClient.service")
  })

  it("offers no report and never calls the backend", async () => {
    mockGet.mockClear()
    await expect(svc.getClientPrismReport("c1")).resolves.toBeNull()
    await expect(svc.getClientPrismReportDownloadUrl("c1")).rejects.toThrow()
    expect(mockGet).not.toHaveBeenCalled()
  })
})
