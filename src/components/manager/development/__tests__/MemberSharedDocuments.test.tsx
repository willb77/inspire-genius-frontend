import { render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import "@testing-library/jest-dom"

const mockGet = jest.fn()
jest.mock("@/services/manager/development/growthService", () => ({
  getMemberDocuments: (...a: unknown[]) => mockGet(...a),
}))

import { MemberSharedDocuments } from "../MemberSharedDocuments"

function renderTile() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemberSharedDocuments memberId="m-1" memberName="Client Example" />
    </QueryClientProvider>,
  )
}
const reply = (data: unknown) => mockGet.mockResolvedValue({ data: { data } })

beforeEach(() => mockGet.mockReset())

describe("MemberSharedDocuments", () => {
  it("lists what the member shared: name, kind, size — metadata only, no link", async () => {
    reply({
      shared: true,
      documents: [
        { id: "d1", filename: "Client_Example_Resume.pdf", kind: "resume", contentType: "application/pdf", size: 2048, uploadedAt: "2026-11-02T10:00:00Z" },
      ],
    })
    renderTile()
    expect(await screen.findByText("Client_Example_Resume.pdf")).toBeInTheDocument()
    expect(screen.getByText(/Résumé · 2 KB/)).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(mockGet).toHaveBeenCalledWith("m-1")
  })

  it("not shared is said plainly and is NOT the 'none on file' message", async () => {
    reply({ shared: false, documents: [] })
    renderTile()
    expect(await screen.findByTestId("member-documents-not-shared")).toHaveTextContent("Client Example has not shared documents with you.")
    expect(screen.queryByTestId("member-documents-none")).not.toBeInTheDocument()
  })

  it("shared with nothing on file is a different message", async () => {
    reply({ shared: true, documents: [] })
    renderTile()
    expect(await screen.findByTestId("member-documents-none")).toHaveTextContent(/none are on file yet/)
    expect(screen.queryByTestId("member-documents-not-shared")).not.toBeInTheDocument()
  })

  it("a failed read is an alert, never an empty or not-shared state", async () => {
    mockGet.mockRejectedValue(new Error("boom"))
    renderTile()
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn.t be loaded just now/)
    expect(screen.queryByTestId("member-documents-not-shared")).not.toBeInTheDocument()
    expect(screen.queryByTestId("member-documents-none")).not.toBeInTheDocument()
  })

  it("a response with no data is a failure, not an empty list", async () => {
    mockGet.mockResolvedValue({ data: {} })
    renderTile()
    expect(await screen.findByRole("alert")).toBeInTheDocument()
  })
})
