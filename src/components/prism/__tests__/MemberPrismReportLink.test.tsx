/**
 * @jest-environment jsdom
 */
import type { ReactNode } from "react"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemberPrismReportLink } from "../MemberPrismReportLink"
import {
  getMemberPrismReport,
  getMemberPrismReportDownloadUrl,
} from "@/services/prism/prismReport.service"

jest.mock("@/services/prism/prismReport.service", () => ({
  getMemberPrismReport: jest.fn(),
  getMemberPrismReportDownloadUrl: jest.fn(),
}))

const mockStatus = getMemberPrismReport as jest.Mock
const mockDownload = getMemberPrismReportDownloadUrl as jest.Mock

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}

describe("MemberPrismReportLink", () => {
  beforeEach(() => jest.clearAllMocks())

  it("shows the link only when the server says THIS viewer can open the PDF", async () => {
    mockStatus.mockResolvedValueOnce({ available: true, pdf_available: true })
    wrap(<MemberPrismReportLink memberId="m-1" />)
    expect(await screen.findByTestId("member-prism-report-view")).toBeInTheDocument()
    expect(mockStatus).toHaveBeenCalledWith("m-1")
  })

  it("shows nothing when no PDF is on file", async () => {
    mockStatus.mockResolvedValueOnce({ available: false, pdf_available: false })
    wrap(<MemberPrismReportLink memberId="m-1" />)
    await waitFor(() => expect(mockStatus).toHaveBeenCalled())
    expect(screen.queryByTestId("member-prism-report-view")).not.toBeInTheDocument()
  })

  it("shows nothing when the server refuses (a link that would 403 is never offered)", async () => {
    mockStatus.mockRejectedValueOnce(Object.assign(new Error("404"), { response: { status: 404 } }))
    wrap(<MemberPrismReportLink memberId="m-1" />)
    await waitFor(() => expect(mockStatus).toHaveBeenCalled())
    expect(screen.queryByTestId("member-prism-report-view")).not.toBeInTheDocument()
  })

  it("mints the URL for this member at click time and shows the PDF", async () => {
    mockStatus.mockResolvedValueOnce({ available: true, pdf_available: true })
    mockDownload.mockResolvedValueOnce({ url: "https://s3.example/m.pdf", kind: "pdf" })
    wrap(<MemberPrismReportLink memberId="m-1" />)
    const btn = await screen.findByTestId("member-prism-report-view")
    await act(async () => { fireEvent.click(btn) })
    expect(mockDownload).toHaveBeenCalledWith("m-1")
    expect(await screen.findByTestId("doc-viewer-pdf")).toHaveAttribute("src", "https://s3.example/m.pdf")
  })
})
