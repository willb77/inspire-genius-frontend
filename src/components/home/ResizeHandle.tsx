/**
 * HOME-8 — a drag / keyboard handle between (or under) the Workspace Home
 * tiles. A WAI-ARIA window splitter: focusable `role="separator"` carrying
 * its value and bounds.
 *
 *   - Pointer (mouse, touch, pen): drag. `valuePerPixel` converts the pointer's
 *     travel along the handle's axis into value units (percent for the width
 *     split, pixels for the height).
 *   - Keyboard: ArrowRight / ArrowDown grow the value, ArrowLeft / ArrowUp
 *     shrink it, Home / End jump to the bounds, Enter resets to the default.
 *   - Double-click resets to the default.
 *
 * Bounds are enforced by the owner's setter; this component also clamps so it
 * never asks for an out-of-range value.
 */
import { useRef, type JSX, type KeyboardEvent, type PointerEvent } from "react"
import { cn } from "@/lib/utils"
import { clamp } from "@/pages/user/home/useWorkspaceTileSizes"

export interface ResizeHandleProps {
  /** "vertical" = a vertical bar that resizes widths; "horizontal" = a bar that resizes heights. */
  orientation: "vertical" | "horizontal"
  value: number
  min: number
  max: number
  step: number
  label: string
  onChange: (value: number) => void
  onReset: () => void
  /** Value units per pointer pixel along the handle's axis. */
  valuePerPixel: () => number
  className?: string
  "data-testid"?: string
}

export function ResizeHandle({
  orientation,
  value,
  min,
  max,
  step,
  label,
  onChange,
  onReset,
  valuePerPixel,
  className,
  "data-testid": testId,
}: ResizeHandleProps): JSX.Element {
  const drag = useRef<{ start: number; value: number; scale: number } | null>(null)
  const vertical = orientation === "vertical"

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    drag.current = { start: vertical ? e.clientX : e.clientY, value, scale: valuePerPixel() }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const travel = (vertical ? e.clientX : e.clientY) - d.start
    onChange(clamp(d.value + travel * d.scale, min, max))
  }
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    drag.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = value + step
        break
      case "ArrowLeft":
      case "ArrowUp":
        next = value - step
        break
      case "Home":
        next = min
        break
      case "End":
        next = max
        break
      case "Enter":
        e.preventDefault()
        onReset()
        return
      default:
        return
    }
    e.preventDefault()
    onChange(clamp(next, min, max))
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={orientation}
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      data-testid={testId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className={cn(
        "group touch-none select-none items-center justify-center rounded-full outline-none",
        "focus-visible:ring-2 focus-visible:ring-ig-accent",
        vertical ? "w-3 cursor-col-resize self-stretch" : "h-3 w-full cursor-row-resize",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "rounded-full bg-slate-300 transition-colors group-hover:bg-slate-400 group-focus-visible:bg-ig-accent",
          vertical ? "h-10 w-1" : "h-1 w-10",
        )}
      />
    </div>
  )
}

export default ResizeHandle
