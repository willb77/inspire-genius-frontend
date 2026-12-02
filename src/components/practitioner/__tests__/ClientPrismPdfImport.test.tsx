/**
 * @jest-environment jsdom
 *
 * PRACT-PRISM-PDF-B: the "Import PRISM report (PDF)" pill sits beside the CSV
 * pill. It says before sending that the file is the practitioner's own record
 * and that the client does not see it, refuses non-PDF and oversize files before
 * an upload, sends the page's client id with the file and nothing else, shows the
 * required copy after upload, and shows every server refusal in its own words.
 */
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"

import ClientPrismImport from "../ClientPrismImport"
import { isPdfFile, PRISM_PDF_MAX_BYTES } from "../clientPrismImportHelpers"
import { byText } from "@/test/byText"

const mockUpload = jest.fn()
const mockList = jest.fn()
jest.mock("@/services/practitioner/coachClient.service", () => ({
  importClientPrismCsv: jest.fn(),
}))
jest.mock("@/services/practitioner/practitionerPrismPdf.service", () => ({
  uploadClientPrismPdf: (...a: unknown[]) => mockUpload(...a),
  listPrismPdfUploads: (...a: unknown[]) => mockList(...a),
  getPrismPdfUploadUrl: jest.fn(),
}))

const DONE =
  "This stores the report PDF for your records; scores still come from the CSV, and your client does not see this file."

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}

function pdf(name = "report.pdf", type = "application/pdf") {
  return new File(["%PDF-1.7 body"], name, { type })
}

function httpError(status: number, detail: string) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { detail } },
  })
}

async function openAndPick(file: File) {
  const user = userEvent.setup({ applyAccept: false })
  await user.click(screen.getByRole("button", { name: byText("Import PRISM report (PDF)") }))
  const input = await screen.findByLabelText(/PRISM report \(PDF file\)/)
  await user.upload(input, file)
  return user
}

beforeEach(() => {
  mockUpload.mockReset()
  mockList.mockReset()
  mockList.mockResolvedValue([])
})

describe("isPdfFile", () => {
  it("accepts a PDF by type or by name, and nothing else", () => {
    expect(isPdfFile(pdf("a.pdf"))).toBe(true)
    expect(isPdfFile(pdf("A.PDF", ""))).toBe(true)
    expect(isPdfFile(pdf("noext", "application/pdf"))).toBe(true)
    expect(isPdfFile(pdf("report.csv", "text/csv"))).toBe(false)
    expect(isPdfFile(pdf("scan.png", "image/png"))).toBe(false)
  })
})

describe("ClientPrismPdfImport", () => {
  it("sits beside the CSV pill", async () => {
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    expect(screen.getByRole("button", { name: byText("Import PRISM report (CSV)") })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: byText("Import PRISM report (PDF)") })).toBeInTheDocument()
  })

  it("says before sending that it is for the practitioner's records and the client does not see it", async () => {
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    await userEvent.click(screen.getByRole("button", { name: byText("Import PRISM report (PDF)") }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText(byText(/your client does not see this file/))).toBeInTheDocument()
  })

  it("asks for a file when none is chosen", async () => {
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    await userEvent.click(screen.getByRole("button", { name: byText("Import PRISM report (PDF)") }))
    await userEvent.click(await screen.findByRole("button", { name: "Upload" }))
    expect(screen.getByRole("alert")).toHaveTextContent("Choose the client’s PRISM report PDF first.")
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("refuses a non-PDF before any upload", async () => {
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    const user = await openAndPick(pdf("scores.csv", "text/csv"))
    await user.click(screen.getByRole("button", { name: "Upload" }))
    expect(screen.getByRole("alert")).toHaveTextContent("Only a PDF file can be stored here.")
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("refuses an oversize PDF before any upload", async () => {
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    const big = pdf()
    Object.defineProperty(big, "size", { value: PRISM_PDF_MAX_BYTES + 1 })
    const user = await openAndPick(big)
    await user.click(screen.getByRole("button", { name: "Upload" }))
    expect(screen.getByRole("alert")).toHaveTextContent("The PDF is larger than 8 MB.")
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("sends the page's client id and the file, then shows the required copy", async () => {
    mockUpload.mockResolvedValueOnce({ uploadId: "u-1", filename: "report.pdf", fileSize: 13, uploadedAt: "t" })
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    const file = pdf()
    const user = await openAndPick(file)
    await user.click(screen.getByRole("button", { name: "Upload" }))
    await waitFor(() => expect(mockUpload).toHaveBeenCalledTimes(1))
    expect(mockUpload).toHaveBeenCalledWith("cl-1", file)
    expect(await screen.findByTestId("client-prism-pdf-done")).toHaveTextContent(DONE)
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    // The practitioner's list is refetched after the upload.
    await waitFor(() => expect(mockList.mock.calls.length).toBeGreaterThanOrEqual(2))
    expect(mockList).toHaveBeenCalledWith({ clientId: "cl-1" })
  })

  it.each([
    [403, "Not authorized for this client"],
    [409, "This client has not linked an InspiresGenius account yet"],
    [413, "The PDF is larger than 8 MB."],
    [415, "That file is not a PDF."],
    [502, "The PDF could not be stored. Nothing was saved."],
  ])("shows a %i refusal in the server's own words", async (status, detail) => {
    mockUpload.mockRejectedValueOnce(httpError(status, detail))
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    const user = await openAndPick(pdf())
    await user.click(screen.getByRole("button", { name: "Upload" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(detail)
    expect(screen.queryByTestId("client-prism-pdf-done")).not.toBeInTheDocument()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })

  it("says nothing was stored when the server gives no reason", async () => {
    mockUpload.mockRejectedValueOnce({})
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    const user = await openAndPick(pdf())
    await user.click(screen.getByRole("button", { name: "Upload" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The upload failed. Nothing was stored.")
  })

  it("cancel closes the dialog without sending", async () => {
    wrap(<ClientPrismImport clientId="cl-1" clientName="Marcus Chen" />)
    await userEvent.click(screen.getByRole("button", { name: byText("Import PRISM report (PDF)") }))
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(mockUpload).not.toHaveBeenCalled()
  })
})
