/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from "@testing-library/react"
import ArtifactStatusMatrix from "../ArtifactStatusMatrix"
import { CLIENT_RESOURCES, type ResourceKey } from "@/types/practitioner/coachClient"

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

const mockMutate = jest.fn()
const mockImport = jest.fn()
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useUploadClientResource: () => ({ mutate: mockMutate, isPending: false }),
  useImportClientPrism: () => ({ mutate: mockImport, isPending: false }),
}))

function makeResources(present: number): Record<ResourceKey, boolean> {
  const out = {} as Record<ResourceKey, boolean>
  CLIENT_RESOURCES.forEach((r, i) => {
    out[r.key] = i < present
  })
  return out
}

describe("ArtifactStatusMatrix", () => {
  beforeEach(() => jest.clearAllMocks())

  it("renders a row per canonical resource", () => {
    render(<ArtifactStatusMatrix resources={makeResources(0)} clientId="cl-1" />)
    CLIENT_RESOURCES.forEach((r) => {
      expect(screen.getByText(r.label)).toBeInTheDocument()
    })
  })

  it("shows an On file badge for present resources", () => {
    render(<ArtifactStatusMatrix resources={makeResources(10)} clientId="cl-1" />)
    expect(screen.getAllByText("On file")).toHaveLength(CLIENT_RESOURCES.length)
  })

  it("shows Add affordances for absent resources", () => {
    render(<ArtifactStatusMatrix resources={makeResources(0)} clientId="cl-1" />)
    expect(screen.getAllByText("Add")).toHaveLength(CLIENT_RESOURCES.length)
  })

  it("reveals an inline uploader when Add is clicked", () => {
    render(<ArtifactStatusMatrix resources={makeResources(0)} clientId="cl-1" />)
    const firstResource = CLIENT_RESOURCES[0]
    // click the first Add button
    fireEvent.click(screen.getAllByText("Add")[0])
    expect(screen.getByLabelText(`${firstResource.label} file`)).toBeInTheDocument()
  })
})

describe("ArtifactStatusMatrix F16: PRISM CSV Add goes through the PRISM import", () => {
  it("imports a CSV with the PRISM import and never calls the document upload", () => {
    mockMutate.mockClear()
    mockImport.mockClear()
    render(<ArtifactStatusMatrix resources={makeResources(0)} clientId="cl-1" />)
    fireEvent.click(screen.getAllByText("Add")[0]) // PRISM CSV is the first row
    const input = screen.getByLabelText("PRISM CSV file") as HTMLInputElement
    const file = new File(["a,b"], "scores.csv", { type: "text/csv" })
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(screen.getByRole("button", { name: /Upload/ }))
    expect(mockImport).toHaveBeenCalledTimes(1)
    expect(mockImport.mock.calls[0][0]).toEqual({ clientId: "cl-1", file })
    expect(mockMutate).not.toHaveBeenCalled()
  })

  it("refuses a non-CSV for PRISM CSV before any request", () => {
    mockMutate.mockClear()
    mockImport.mockClear()
    render(<ArtifactStatusMatrix resources={makeResources(0)} clientId="cl-1" />)
    fireEvent.click(screen.getAllByText("Add")[0])
    const input = screen.getByLabelText("PRISM CSV file") as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(["x"], "report.pdf", { type: "application/pdf" })] } })
    fireEvent.click(screen.getByRole("button", { name: /Upload/ }))
    expect(mockImport).not.toHaveBeenCalled()
    expect(mockMutate).not.toHaveBeenCalled()
  })

  it("a document row still uses the document upload", () => {
    mockMutate.mockClear()
    mockImport.mockClear()
    render(<ArtifactStatusMatrix resources={makeResources(0)} clientId="cl-1" />)
    const idx = CLIENT_RESOURCES.findIndex((r) => r.key === "resume")
    fireEvent.click(screen.getAllByText("Add")[idx])
    const input = screen.getByLabelText("Résumé file") as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(["x"], "cv.pdf", { type: "application/pdf" })] } })
    fireEvent.click(screen.getByRole("button", { name: /Upload/ }))
    expect(mockMutate).toHaveBeenCalledTimes(1)
    expect(mockImport).not.toHaveBeenCalled()
  })
})
