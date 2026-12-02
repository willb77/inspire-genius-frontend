/**
 * PRACT-PRISM-PDF-B: the service sends only the page's ids; the server decides
 * who may file and read. A member-keyed 404 means "not offered to this viewer"
 * (null); every other failure throws so the caller renders it.
 */
const get = jest.fn()
const post = jest.fn()
jest.mock("@/lib/agentApi", () => ({
  agentApi: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}))

import { AxiosError, AxiosHeaders } from "axios"

import {
  getPrismPdfUploadUrl,
  listPrismPdfUploads,
  uploadClientPrismPdf,
} from "@/services/practitioner/practitionerPrismPdf.service"

function axios404(): AxiosError {
  return new AxiosError("Not Found", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 404,
    statusText: "Not Found",
    data: { detail: "x" },
    headers: {},
    config: { headers: new AxiosHeaders() },
  })
}

beforeEach(() => jest.clearAllMocks())

describe("uploadClientPrismPdf", () => {
  it("posts the file as multipart to the client's report-pdf route", async () => {
    post.mockResolvedValue({
      data: { data: { uploadId: "u-1", filename: "r.pdf", fileSize: 10, uploadedAt: "2026-12-01T10:00:00Z" } },
    })
    const file = new File(["%PDF-1.7"], "r.pdf", { type: "application/pdf" })
    const out = await uploadClientPrismPdf("cl 1", file)
    expect(out).toEqual({ uploadId: "u-1", filename: "r.pdf", fileSize: 10, uploadedAt: "2026-12-01T10:00:00Z" })
    const [path, form, cfg] = post.mock.calls[0]
    expect(path).toBe("/v1/agents/coach/clients/cl%201/prism/report-pdf")
    expect((form as FormData).get("file")).toBe(file)
    expect(cfg).toEqual({ headers: { "Content-Type": "multipart/form-data" } })
  })

  it("throws when the server does not confirm", async () => {
    post.mockResolvedValue({ data: { data: {} } })
    await expect(uploadClientPrismPdf("cl-1", new File(["x"], "r.pdf"))).rejects.toThrow(
      "The server did not confirm the upload",
    )
  })
})

describe("listPrismPdfUploads", () => {
  it("lists by client record and drops rows with no id", async () => {
    get.mockResolvedValue({
      data: { data: { uploads: [{ uploadId: "u-1", uploadedAt: "t" }, { filename: "orphan" }] } },
    })
    const out = await listPrismPdfUploads({ clientId: "cl-1" })
    expect(get).toHaveBeenCalledWith("/v1/agents/coach/clients/cl-1/prism/report-pdf/uploads")
    expect(out).toEqual([{ uploadId: "u-1", filename: null, fileSize: 0, uploadedAt: "t" }])
  })

  it("lists by member account", async () => {
    get.mockResolvedValue({ data: { data: {} } })
    expect(await listPrismPdfUploads({ memberId: "m-1" })).toEqual([])
    expect(get).toHaveBeenCalledWith("/v1/agents/coach/members/m-1/prism/report-pdf/uploads")
  })

  it("member 404 means not offered here: null, not an error", async () => {
    get.mockRejectedValue(axios404())
    expect(await listPrismPdfUploads({ memberId: "m-1" })).toBeNull()
  })

  it("client 404 is an error, never an empty list", async () => {
    get.mockRejectedValue(axios404())
    await expect(listPrismPdfUploads({ clientId: "cl-1" })).rejects.toBeInstanceOf(AxiosError)
  })

  it("any other member failure is an error", async () => {
    get.mockRejectedValue(new Error("network"))
    await expect(listPrismPdfUploads({ memberId: "m-1" })).rejects.toThrow("network")
  })
})

describe("getPrismPdfUploadUrl", () => {
  it("returns the server's short-lived link", async () => {
    get.mockResolvedValue({ data: { data: { url: "https://s3/x", filename: "a.pdf" } } })
    expect(await getPrismPdfUploadUrl("u 1")).toEqual({ url: "https://s3/x", filename: "a.pdf" })
    expect(get).toHaveBeenCalledWith("/v1/agents/coach/prism/report-pdf/uploads/u%201/download")
  })

  it("defaults the filename", async () => {
    get.mockResolvedValue({ data: { data: { url: "https://s3/x" } } })
    expect((await getPrismPdfUploadUrl("u-1")).filename).toBe("prism-report.pdf")
  })

  it("throws without a url", async () => {
    get.mockResolvedValue({ data: { data: {} } })
    await expect(getPrismPdfUploadUrl("u-1")).rejects.toThrow("The server did not return a link to the PDF")
  })
})
