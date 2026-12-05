/**
 * HOME-8 — the splitter handle: pointer drag converts travel into value units
 * and clamps to bounds; double-click and Enter reset.
 */
import { fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { ResizeHandle } from "@/components/home/ResizeHandle"

// jsdom has no PointerEvent, so fireEvent.pointer* would drop clientX/button.
if (typeof window.PointerEvent === "undefined") {
  class PointerEventPolyfill extends MouseEvent {
    pointerId: number
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init)
      this.pointerId = init.pointerId ?? 0
    }
  }
  ;(window as unknown as { PointerEvent: typeof PointerEventPolyfill }).PointerEvent = PointerEventPolyfill
}

function Harness({ orientation, perPx }: { orientation: "vertical" | "horizontal"; perPx: number }) {
  const [v, setV] = useState(50)
  return (
    <ResizeHandle
      orientation={orientation}
      value={v}
      min={30}
      max={70}
      step={2}
      label="Resize"
      onChange={setV}
      onReset={() => setV(50)}
      valuePerPixel={() => perPx}
    />
  )
}

describe("ResizeHandle", () => {
  it("drags along x for a vertical handle, clamped", () => {
    render(<Harness orientation="vertical" perPx={0.1} />)
    const h = screen.getByRole("separator", { name: "Resize" })
    fireEvent.pointerDown(h, { button: 0, clientX: 100, clientY: 0, pointerId: 1 })
    fireEvent.pointerMove(h, { clientX: 150, clientY: 999, pointerId: 1 })
    expect(h).toHaveAttribute("aria-valuenow", "55")
    fireEvent.pointerMove(h, { clientX: 1000, pointerId: 1 })
    expect(h).toHaveAttribute("aria-valuenow", "70")
    fireEvent.pointerMove(h, { clientX: -1000, pointerId: 1 })
    expect(h).toHaveAttribute("aria-valuenow", "30")
    fireEvent.pointerUp(h, { pointerId: 1 })
    // After release, movement does nothing.
    fireEvent.pointerMove(h, { clientX: 150, pointerId: 1 })
    expect(h).toHaveAttribute("aria-valuenow", "30")
    fireEvent.doubleClick(h)
    expect(h).toHaveAttribute("aria-valuenow", "50")
  })

  it("drags along y for a horizontal handle", () => {
    render(<Harness orientation="horizontal" perPx={1} />)
    const h = screen.getByRole("separator", { name: "Resize" })
    fireEvent.pointerDown(h, { button: 0, clientX: 0, clientY: 10, pointerId: 1 })
    fireEvent.pointerMove(h, { clientX: 500, clientY: 18, pointerId: 1 })
    expect(h).toHaveAttribute("aria-valuenow", "58")
    fireEvent.pointerCancel(h, { pointerId: 1 })
    fireEvent.keyDown(h, { key: "Enter" })
    expect(h).toHaveAttribute("aria-valuenow", "50")
  })

  it("ignores keys it does not handle", () => {
    render(<Harness orientation="vertical" perPx={1} />)
    const h = screen.getByRole("separator", { name: "Resize" })
    fireEvent.keyDown(h, { key: "a" })
    expect(h).toHaveAttribute("aria-valuenow", "50")
  })
})
