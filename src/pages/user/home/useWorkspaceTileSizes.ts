/**
 * HOME-8 — the Workspace Home's two-tile sizes (left tile width share and the
 * shared tile height), adjustable by the viewer and remembered per browser.
 *
 * Persistence is a convenience, never a requirement: every storage read and
 * write is wrapped, and anything missing, malformed, out of range or throwing
 * falls back to the defaults (private windows, blocked storage, quota).
 */
import { useCallback, useEffect, useState } from "react"

export const TILE_SIZES_STORAGE_KEY = "ig.homeWorkspace.tileSizes.v1"

/** Left tile's share of the row width, in percent. */
export const SPLIT_DEFAULT = 45
export const SPLIT_MIN = 30
export const SPLIT_MAX = 70

/** Both tiles' height, in CSS pixels. */
export const HEIGHT_DEFAULT = 620
export const HEIGHT_MIN = 420
export const HEIGHT_MAX = 1100

export type TileSizes = { split: number; height: number }

export const DEFAULT_TILE_SIZES: TileSizes = { split: SPLIT_DEFAULT, height: HEIGHT_DEFAULT }

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function readTileSizes(): TileSizes {
  try {
    const raw = window.localStorage.getItem(TILE_SIZES_STORAGE_KEY)
    if (!raw) return DEFAULT_TILE_SIZES
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return DEFAULT_TILE_SIZES
    const { split, height } = parsed as Record<string, unknown>
    return {
      split: typeof split === "number" && Number.isFinite(split) ? clamp(split, SPLIT_MIN, SPLIT_MAX) : SPLIT_DEFAULT,
      height:
        typeof height === "number" && Number.isFinite(height) ? clamp(height, HEIGHT_MIN, HEIGHT_MAX) : HEIGHT_DEFAULT,
    }
  } catch {
    return DEFAULT_TILE_SIZES
  }
}

export function writeTileSizes(sizes: TileSizes): void {
  try {
    window.localStorage.setItem(TILE_SIZES_STORAGE_KEY, JSON.stringify(sizes))
  } catch {
    // Storage unavailable — the sizes still apply for this visit.
  }
}

export type UseWorkspaceTileSizes = TileSizes & {
  setSplit: (value: number) => void
  setHeight: (value: number) => void
  resetSplit: () => void
  resetHeight: () => void
}

export function useWorkspaceTileSizes(): UseWorkspaceTileSizes {
  const [sizes, setSizes] = useState<TileSizes>(readTileSizes)

  useEffect(() => {
    writeTileSizes(sizes)
  }, [sizes])

  const setSplit = useCallback(
    (value: number) => setSizes((s) => ({ ...s, split: clamp(value, SPLIT_MIN, SPLIT_MAX) })),
    [],
  )
  const setHeight = useCallback(
    (value: number) => setSizes((s) => ({ ...s, height: clamp(value, HEIGHT_MIN, HEIGHT_MAX) })),
    [],
  )
  const resetSplit = useCallback(() => setSizes((s) => ({ ...s, split: SPLIT_DEFAULT })), [])
  const resetHeight = useCallback(() => setSizes((s) => ({ ...s, height: HEIGHT_DEFAULT })), [])

  return { ...sizes, setSplit, setHeight, resetSplit, resetHeight }
}
