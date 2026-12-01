/**
 * @jest-environment jsdom
 */
import type { ReactNode } from "react"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ClientPrismReportLink } from "../ClientPrismReportLink"
import {
  getClientPrismReport,
  getClientPrismReportDownloadUrl,
} from "@/services/practitioner/coachClient.service"

jest.mock("@/services/practitioner/coachClient.service", () => ({
  getClientPrismReport: jest.fn(),
  getClientPrismReportDownloadUrl: jest.fn(),
}))

const mockStatus = getClientPrismReport as jest.Mock
const mockDownload = getClientPrismReportDownloadUrl as jest.Mock

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}

describe("ClientPrismReportLink", () => {
  beforeEach(() => jest.clearAllMocks())

  it("shows the link when the server says the PDF can be opened", async () => {
    mockStatus.mockResolvedValueOnce({ pdfAvailable: true })
    wrap(<ClientPrismReportLink clientId="c-1" />)
    expect(await screen.findByTestId("client-prism-report-view")).toBeInTheDocument()
    expect(mockStatus).toHaveBeenCalledWith("c-1")
  })

  it.each([
    ["no PDF", () => mockStatus.mockResolvedValueOnce({ pdfAvailable: false })],
    ["stub mode", () => mockStatus.mockResolvedValueOnce(null)],
    ["a refusal", () => mockStatus.mockRejectedValueOnce(new Error("403"))],
  ])("shows nothing on %s", async (_label, arrange) => {
    arrange()
    wrap(<ClientPrismReportLink clientId="c-1" />)
    await waitFor(() => expect(mockStatus).toHaveBeenCalled())
    expect(screen.queryByTestId("client-prism-report-view")).not.toBeInTheDocument()
  })

  it("opens the PDF for this client only, by its coach-record id", async () => {
    mockStatus.mockResolvedValueOnce({ pdfAvailable: true })
    mockDownload.mockResolvedValueOnce({ url: "https://s3.example/c.pdf" })
    wrap(<ClientPrismReportLink clientId="c-1" />)
    const btn = await screen.findByTestId("client-prism-report-view")
    await act(async () => { fireEvent.click(btn) })
    expect(mockDownload).toHaveBeenCalledWith("c-1")
    expect(await screen.findByTestId("doc-viewer-pdf")).toHaveAttribute("src", "https://s3.example/c.pdf")
  })
})
