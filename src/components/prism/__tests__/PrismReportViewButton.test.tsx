/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from "@testing-library/react"
import { PrismReportViewButton } from "../PrismReportViewButton"

describe("PrismReportViewButton (Home's View Report display method)", () => {
  it("renders nothing when the server says no PDF is available to this viewer", () => {
    const { container } = render(
      <PrismReportViewButton available={false} fetchUrl={jest.fn()} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it("opens the viewer pending, then shows the PDF inline", async () => {
    let resolve: (v: { url: string }) => void = () => {}
    const fetchUrl = jest.fn(() => new Promise<{ url: string }>((r) => { resolve = r }))
    render(<PrismReportViewButton available fetchUrl={fetchUrl} />)
    fireEvent.click(screen.getByTestId("prism-report-view"))
    expect(fetchUrl).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId("doc-viewer-loading")).toBeInTheDocument()
    await act(async () => resolve({ url: "https://s3.example/report.pdf" }))
    expect(screen.getByTestId("doc-viewer-pdf")).toHaveAttribute("src", "https://s3.example/report.pdf")
  })

  it("renders the failure instead of swallowing it", async () => {
    const fetchUrl = jest.fn(() => Promise.reject(new Error("403")))
    render(<PrismReportViewButton available fetchUrl={fetchUrl} testId="x" />)
    await act(async () => { fireEvent.click(screen.getByTestId("x")) })
    expect(screen.getByTestId("doc-viewer-error")).toBeInTheDocument()
    expect(screen.queryByTestId("doc-viewer-pdf")).not.toBeInTheDocument()
  })
})
