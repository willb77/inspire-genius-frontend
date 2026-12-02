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

  it("the score panel sits after the wheel, inside the tile, spanning to its right edge (bottom right of the tile)", () => {
    render(<PrismRadialMap underlying={UNDERLYING} />)
    const panel = screen.getByTestId("prism-score-panel")
    expect(screen.getByTestId("prism-map-tile")).toContainElement(panel)
    expect(panel).toHaveClass("w-full")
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

  it("every placement has the SAME size: one tile cap, viewport-capped wheel, one panel scale", () => {
    const tiles = [false, true].map((compact) => {
      const { container, unmount } = render(<PrismRadialMap underlying={UNDERLYING} adapted={ADAPTED} compact={compact} />)
      const out = {
        tile: screen.getByTestId("prism-map-tile").getAttribute("style"),
        wheel: screen.getByTestId("prism-radial-map").getAttribute("style"),
        viewBox: container.querySelector("svg")!.getAttribute("viewBox"),
        panel: screen.getByTestId("prism-score-panel").className,
      }
      unmount()
      return out
    })
    // `compact` no longer changes anything: Home, Prism Data, the Studio page
    // and Lumen all draw the one map.
    expect(tiles[1]).toEqual(tiles[0])
    expect(tiles[0].tile).toContain("540px")
    expect(tiles[0].wheel).toContain("vh")
    expect(tiles[0].viewBox).toBe("-20 0 600 540")
    expect(tiles[0].panel).toContain("w-full")
    expect(tiles[0].panel).not.toContain("text-[10px]")
  })

  // Walk F4: "Supporting" was cut to "Supportin" at the right edge when the
  // Studio's Meridian panel narrowed the column. An outer <svg> clips to its
  // viewBox, so every label must lie inside it. Widths are a generous upper
  // bound for a 14px sans-serif (0.6em per character; real faces run ~0.5em).
  it("keeps every behaviour label inside the viewBox (nothing is clipped)", () => {
    const { container } = render(<PrismRadialMap underlying={UNDERLYING} />)
    const [minX, , width] = container.querySelector("svg")!.getAttribute("viewBox")!.split(" ").map(Number)
    const maxX = minX + width
    const labels = Array.from(container.querySelectorAll("text")).filter((el) => el.getAttribute("font-size") === "14")
    expect(labels).toHaveLength(8)
    for (const el of labels) {
      const x = Number(el.getAttribute("x"))
      const w = (el.textContent ?? "").length * 14 * 0.6
      const anchor = el.getAttribute("text-anchor")
      const [left, right] = anchor === "start" ? [x, x + w] : anchor === "end" ? [x - w, x] : [x - w / 2, x + w / 2]
      expect({ label: el.textContent, inside: left >= minX && right <= maxX }).toEqual({ label: el.textContent, inside: true })
    }
  })

  it("keeps the height-capped wheel the same size: the width ratio follows the viewBox", () => {
    const { container } = render(<PrismRadialMap underlying={UNDERLYING} />)
    const [, , w, h] = container.querySelector("svg")!.getAttribute("viewBox")!.split(" ").map(Number)
    const style = screen.getByTestId("prism-radial-map").getAttribute("style") ?? ""
    // jsdom folds `calc(50vh * r)` to `<50*r>vh`; accept either spelling.
    const asCalc = /50vh\s*\*\s*([0-9.]+)/.exec(style)?.[1]
    const folded = /min\(100%,\s*([0-9.]+)vh\)/.exec(style)?.[1]
    const ratio = asCalc ? Number(asCalc) : Number(folded) / 50
    if (Number.isNaN(ratio)) throw new Error(`unparsed wheel style: ${style}`)
    // 50vh tall exactly, so the drawn circle (radius 210 of the 540 height) is unchanged.
    expect(ratio).toBeCloseTo(w / h, 3)
  })

  it("the score panel is as wide as the wheel tile and lists all three rows with a readable checkbox", () => {
    render(<PrismRadialMap underlying={UNDERLYING} adapted={ADAPTED} consistent={ADAPTED} />)
    for (const k of ["underlying", "adapted", "consistent"]) {
      expect(screen.getByTestId(`prism-layer-toggle-${k}`).className).toContain("size-4")
    }
    expect(screen.getByTestId("prism-scores-toggle").className).toContain("size-4")
  })

  it("says why a row is greyed out, naming only the layers that are missing", () => {
    render(<PrismRadialMap underlying={UNDERLYING} adapted={ADAPTED} />)
    const note = screen.getByTestId("prism-layers-missing")
    expect(note).toHaveTextContent("Consistent: Not available")
    expect(note).not.toHaveTextContent("Adaptive: Not available")
  })

  it("shows no missing-layer note when all three layers are present", () => {
    render(<PrismRadialMap underlying={UNDERLYING} adapted={ADAPTED} consistent={ADAPTED} />)
    expect(screen.queryByTestId("prism-layers-missing")).not.toBeInTheDocument()
  })
})
