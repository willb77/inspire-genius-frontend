/**
 * @jest-environment jsdom
 */
import { api } from "@/lib/axios"
import {
  getMemberPrismReport,
  getMemberPrismReportDownloadUrl,
} from "../prismReport.service"

jest.mock("@/lib/axios", () => ({ api: { get: jest.fn() } }))
const mockApi = api as jest.Mocked<typeof api>

describe("member PRISM report (PRACT-PRISM-PDF)", () => {
  beforeEach(() => jest.clearAllMocks())

  it("reads availability from the member route", async () => {
    mockApi.get.mockResolvedValueOnce({ data: { available: true, pdf_available: true } })
    await expect(getMemberPrismReport("m 1")).resolves.toEqual({ available: true, pdf_available: true })
    expect(mockApi.get).toHaveBeenCalledWith("/v1/prism/report/members/m%201")
  })

  it("gets the presigned URL from the member download route", async () => {
    mockApi.get.mockResolvedValueOnce({ data: { status: true, url: "https://s3/x.pdf", kind: "pdf" } })
    const res = await getMemberPrismReportDownloadUrl("m1")
    expect(mockApi.get).toHaveBeenCalledWith("/v1/prism/report/members/m1/download")
    expect(res.url).toBe("https://s3/x.pdf")
  })
})
