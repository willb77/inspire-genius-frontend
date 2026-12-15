/**
 * @jest-environment jsdom
 *
 * PRACT-PRISM-PDF-B: the practitioner's own filed PRISM PDFs. A list that could
 * not be read says so (never an empty list); in member mode a viewer the server
 * does not offer the list to sees nothing; "View uploaded PDF" mints a fresh link
 * per click and shows a failure honestly.
 */
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"

import PractitionerPrismPdfUploads from "../PractitionerPrismPdfUploads"
import { byText } from "@/test/byText"

const mockList = jest.fn()
const mockUrl = jest.fn()
jest.mock("@/services/practitioner/practitionerPrismPdf.service", () => ({
  listPrismPdfUploads: (...a: unknown[]) => mockList(...a),
  getPrismPdfUploadUrl: (...a: unknown[]) => mockUrl(...a),
  uploadClientPrismPdf: jest.fn(),
}))
jest.mock("@/services/documents/documentService", () => ({ getDownloadUrl: jest.fn() }))

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}

const ROW = { uploadId: "u-1", filename: "Casey report.pdf", fileSize: 10, uploadedAt: "2026-12-01T10:00:00Z" }

beforeEach(() => {
  mockList.mockReset()
  mockUrl.mockReset()
})

it("lists the practitioner's own uploads by client record", async () => {
  mockList.mockResolvedValue([ROW, { ...ROW, uploadId: "u-2", filename: null }])
  wrap(<PractitionerPrismPdfUploads clientId="cl-1" />)
  expect(await screen.findByText("Casey report.pdf")).toBeInTheDocument()
  expect(screen.getAllByRole("button", { name: "View uploaded PDF" })).toHaveLength(2)
  expect(mockList).toHaveBeenCalledWith({ clientId: "cl-1" })
})

it("says plainly when nothing has been uploaded", async () => {
  mockList.mockResolvedValue([])
  wrap(<PractitionerPrismPdfUploads clientId="cl-1" />)
  expect(await screen.findByText(byText(/You haven’t uploaded a PRISM report PDF for this client.*only shows PDFs you upload yourself.*View PRISM report/))).toBeInTheDocument()
})

it("renders a failed read as a failure, never as empty", async () => {
  mockList.mockRejectedValue(new Error("boom"))
  wrap(<PractitionerPrismPdfUploads clientId="cl-1" />)
  expect(await screen.findByRole("alert")).toHaveTextContent(/couldn’t be loaded just now/)
  expect(screen.queryByText(/uploaded a PRISM report PDF/)).not.toBeInTheDocument()
})

it("in member mode shows nothing when the list is not offered to this viewer", async () => {
  mockList.mockResolvedValue(null)
  const { container } = wrap(<PractitionerPrismPdfUploads memberId="m-1" />)
  await waitFor(() => expect(mockList).toHaveBeenCalledWith({ memberId: "m-1" }))
  await waitFor(() => expect(container).toBeEmptyDOMElement())
})

it("opens a fresh link for the clicked upload", async () => {
  mockList.mockResolvedValue([ROW])
  mockUrl.mockResolvedValue({ url: "https://s3.example/x.pdf", filename: "x.pdf" })
  wrap(<PractitionerPrismPdfUploads clientId="cl-1" />)
  await userEvent.click(await screen.findByRole("button", { name: "View uploaded PDF" }))
  await waitFor(() => expect(mockUrl).toHaveBeenCalledWith("u-1"))
  const dialog = await screen.findByRole("dialog")
  await waitFor(() => expect(dialog.querySelector("iframe")?.getAttribute("src")).toContain("https://s3.example/x.pdf"))
})

it("shows a failed link as a failure in the viewer", async () => {
  mockList.mockResolvedValue([ROW])
  mockUrl.mockRejectedValue(new Error("404"))
  wrap(<PractitionerPrismPdfUploads clientId="cl-1" />)
  await userEvent.click(await screen.findByRole("button", { name: "View uploaded PDF" }))
  const dialog = await screen.findByRole("dialog")
  await waitFor(() => expect(dialog.querySelector("iframe")).toBeNull())
  expect(mockUrl).toHaveBeenCalledTimes(1)
})
