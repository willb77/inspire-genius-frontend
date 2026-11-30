/** @jest-environment jsdom */
/** STUDIO-ACT P3: the Studio upload dialog reuses the existing import and document upload. */
import { fireEvent, render, screen } from "@testing-library/react"
import "@testing-library/jest-dom"

const mockImport = jest.fn()
const mockUpload = jest.fn()
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useImportClientPrism: () => ({ mutate: mockImport, reset: jest.fn(), isPending: false }),
  useUploadClientResource: () => ({ mutate: mockUpload, reset: jest.fn(), isPending: false }),
}))

import { ClientUploadDialog } from "../ClientUploadDialog"

function open() {
  render(<ClientUploadDialog target={{ clientId: "cl-1", name: "Ada Client" }} onClose={jest.fn()} />)
}
function pick(file: File) {
  fireEvent.change(screen.getByLabelText("File"), { target: { files: [file] } })
  fireEvent.click(screen.getByRole("button", { name: /Upload/ }))
}

beforeEach(() => {
  mockImport.mockReset()
  mockUpload.mockReset()
})

it("sends a PRISM CSV through the PRISM import", () => {
  open()
  const f = new File(["a"], "s.csv", { type: "text/csv" })
  pick(f)
  expect(mockImport.mock.calls[0][0]).toEqual({ clientId: "cl-1", file: f })
  expect(mockUpload).not.toHaveBeenCalled()
})

it("refuses a PDF for the PRISM option before any request", () => {
  open()
  pick(new File(["a"], "r.pdf", { type: "application/pdf" }))
  expect(mockImport).not.toHaveBeenCalled()
  expect(screen.getByTestId("client-upload-error")).toHaveTextContent(/CSV file only/)
})

it("sends a résumé through the document upload", () => {
  open()
  fireEvent.change(screen.getByLabelText("What are you uploading?"), { target: { value: "resume" } })
  const f = new File(["a"], "cv.pdf", { type: "application/pdf" })
  pick(f)
  expect(mockUpload.mock.calls[0][0]).toEqual({ clientId: "cl-1", resource: "resume", file: f })
  expect(mockImport).not.toHaveBeenCalled()
})

it("asks for a file first", () => {
  open()
  fireEvent.click(screen.getByRole("button", { name: /Upload/ }))
  expect(screen.getByTestId("client-upload-error")).toHaveTextContent("Choose a file to upload.")
})
