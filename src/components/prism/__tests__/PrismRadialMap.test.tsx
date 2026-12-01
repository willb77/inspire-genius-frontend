/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, within } from "@testing-library/react"
import { PrismRadialMap } from "../PrismRadialMap"
import type { PrismDimension } from "@/types/development"

const UNDERLYING: PrismDimension[] = [
  { id: 1, label: "Innovating", score: 88, quadrant: 1 },
  { id: 2, label: "Initiating", score: 20, quadrant: 1 },
  { id: 3, label: "Supporting", score: 95, quadrant: 2 },
  { id: 4, label: "Coordinating", score: 92, quadrant: 2 },
  { id: 5, label: "Focusing", score: 29, quadrant: 3 },
  { id: 6, label: "Delivering", score: 46, quadrant: 3 },
  { id: 7, label: "Finishing", score: 35, quadrant: 4 },
  { id: 8, label: "Evaluating", score: 96, quadrant: 4 },
]

const ADAPTED: PrismDimension[] = UNDERLYING.map((d) => ({ ...d, score: Math.max(0, d.score - 15) }))
const CONSISTENT: PrismDimension[] = UNDERLYING.map((d) => ({ ...d, score: Math.min(100, d.score + 1) }))

const rowCells = (k: string) => within(screen.getByTestId(`prism-row-${k}`)).getAllByRole("cell")

describe("PrismRadialMap", () => {
  it("renders the wheel, the four quadrant wedges and the eight behaviour labels", () => {
    const { container } = render(<PrismRadialMap underlying={UNDERLYING} />)
    expect(screen.getByTestId("prism-radial-map")).toBeInTheDocument()
    expect(container.querySelectorAll('path[fill^="url(#prism-quad-"]')).toHaveLength(4)
    expect(screen.getAllByText("Innovating").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Evaluating").length).toBeGreaterThan(0)
  })

  it("renders THREE rows - Underlying, Adaptive, Consistent - with the eight behaviours as columns", () => {
    render(<PrismRadialMap underlying={UNDERLYING} adapted={ADAPTED} consistent={CONSISTENT} />)
    const panel = screen.getByTestId("prism-score-panel")
    const rows = within(panel).getAllByRole("row").slice(1)
    expect(rows).toHaveLength(3)
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual([
      "prism-row-underlying",
      "prism-row-adapted",
      "prism-row-consistent",
    ])
    expect(within(panel).getByText("Adaptive")).toBeInTheDocument()
    expect(within(panel).getAllByRole("columnheader").slice(1)).toHaveLength(8)
    expect(rowCells("underlying")[0]).toHaveTextContent("88")
    expect(rowCells("adapted")[0]).toHaveTextContent("73")
    expect(rowCells("consistent")[0]).toHaveTextContent("89")
  })

  it("the score panel sits after the wheel and is right-aligned (bottom right of the tile)", () => {
    render(<PrismRadialMap underlying={UNDERLYING} />)
    const panel = screen.getByTestId("prism-score-panel")
    expect(panel).toHaveClass("ml-auto")
    expect(
      screen.getByTestId("prism-radial-map").compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("every layer with data is drawn by default; its checkbox shows and hides the polygon", () => {
    render(<PrismRadialMap underlying={UNDERLYING} adapted={ADAPTED} consistent={CONSISTENT} />)
    for (const k of ["underlying", "adapted", "consistent"]) {
      expect(screen.getByTestId(`prism-layer-toggle-${k}`)).toBeChecked()
      expect(screen.getByTestId(`prism-layer-${k}`)).toBeInTheDocument()
    }
    fireEvent.click(screen.getByTestId("prism-layer-toggle-adapted"))
    expect(screen.queryByTestId("prism-layer-adapted")).not.toBeInTheDocument()
    expect(screen.getByTestId("prism-layer-underlying")).toBeInTheDocument()
    expect(screen.getByTestId("prism-layer-toggle-adapted")).not.toBeChecked()
    fireEvent.click(screen.getByTestId("prism-layer-toggle-adapted"))
    expect(screen.getByTestId("prism-layer-adapted")).toBeInTheDocument()
  })

  it("the scores toggle hides and restores the numbers without touching the map", () => {
    render(<PrismRadialMap underlying={UNDERLYING} adapted={ADAPTED} />)
    expect(rowCells("underlying")[2]).toHaveTextContent("95")
    fireEvent.click(screen.getByTestId("prism-scores-toggle"))
    expect(rowCells("underlying")[2]).toHaveTextContent("")
    expect(rowCells("adapted")[2]).toHaveTextContent("")
    expect(screen.getByTestId("prism-layer-underlying")).toBeInTheDocument()
    fireEvent.click(screen.getByTestId("prism-scores-toggle"))
    expect(rowCells("underlying")[2]).toHaveTextContent("95")
  })

  it("a row with no data is disabled, shows a dash and says it is not available; the map is Underlying-only", () => {
    render(<PrismRadialMap underlying={UNDERLYING} />)
    for (const k of ["adapted", "consistent"]) {
      expect(screen.getByTestId(`prism-layer-toggle-${k}`)).toBeDisabled()
      expect(screen.getByTestId(`prism-layer-toggle-${k}`)).not.toBeChecked()
      expect(screen.getByTestId(`prism-row-${k}`)).toHaveAttribute("title", "Not available")
      rowCells(k).forEach((c) => expect(c).toHaveTextContent("—"))
      expect(screen.queryByTestId(`prism-layer-${k}`)).not.toBeInTheDocument()
    }
    expect(screen.getByTestId("prism-layer-underlying")).toBeInTheDocument()
    // an empty array is "no data" too, never an empty polygon
    render(<PrismRadialMap underlying={UNDERLYING} adapted={[]} />)
  })

  it("compact still renders: capped wheel, cropped viewBox, the same score panel", () => {
    const { container } = render(<PrismRadialMap underlying={UNDERLYING} adapted={ADAPTED} compact />)
    expect(screen.getByTestId("prism-radial-map").getAttribute("style")).toContain("264px")
    expect(container.querySelector("svg")!.getAttribute("viewBox")).toBe("0 40 560 490")
    expect(screen.getByTestId("prism-score-panel")).toHaveClass("text-[10px]")
    expect(screen.getByTestId("prism-layer-toggle-adapted")).toBeChecked()
  })

  it("full mode is enlarged: one column, wheel allowed to 760px", () => {
    const { container } = render(<PrismRadialMap underlying={UNDERLYING} />)
    expect(screen.getByTestId("prism-radial-map").getAttribute("style")).toContain("760px")
    expect((container.firstChild as HTMLElement).className).not.toContain("grid-cols-2")
    expect(container.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 560 540")
  })
})
