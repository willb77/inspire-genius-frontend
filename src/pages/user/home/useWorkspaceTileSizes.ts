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

/**
 * One tile pair's storage key and bounds. The user Home is the default; another
 * page that wants the same controls passes its OWN config, so its sizes are
 * remembered under its own key and never touch the Home's.
 */
export type TileSizeConfig = {
  storageKey: string
  split: { def: number; min: number; max: number }
  height: { def: number; min: number; max: number }
}

export const HOME_TILE_CONFIG: TileSizeConfig = {
  storageKey: TILE_SIZES_STORAGE_KEY,
  split: { def: SPLIT_DEFAULT, min: SPLIT_MIN, max: SPLIT_MAX },
  height: { def: HEIGHT_DEFAULT, min: HEIGHT_MIN, max: HEIGHT_MAX },
}

/** Practitioner / manager client page: the profile tile (left) and the Meridian
 *  tile (right). Height defaults to the Home's 620 so the Meridian input stays on screen at laptop heights. Width gives the Meridian tile roughly what it had before
 *  the handles existed. Separate key from the Home's. */
export const MEMBER_TILE_CONFIG: TileSizeConfig = {
  storageKey: "ig.memberWorkspace.tileSizes.v1",
  split: { def: 64, min: 40, max: 75 },
  height: { def: 620, min: 420, max: 1200 },
}

function defaultsOf(config: TileSizeConfig): TileSizes {
  return { split: config.split.def, height: config.height.def }
}

export function readTileSizes(config: TileSizeConfig = HOME_TILE_CONFIG): TileSizes {
  const defaults = defaultsOf(config)
  try {
    const raw = window.localStorage.getItem(config.storageKey)
    if (!raw) return defaults
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return defaults
    const { split, height } = parsed as Record<string, unknown>
    return {
      split:
        typeof split === "number" && Number.isFinite(split)
          ? clamp(split, config.split.min, config.split.max)
          : defaults.split,
      height:
        typeof height === "number" && Number.isFinite(height)
          ? clamp(height, config.height.min, config.height.max)
          : defaults.height,
    }
  } catch {
    return defaults
  }
}

export function writeTileSizes(sizes: TileSizes, config: TileSizeConfig = HOME_TILE_CONFIG): void {
  try {
    window.localStorage.setItem(config.storageKey, JSON.stringify(sizes))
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

export function useWorkspaceTileSizes(config: TileSizeConfig = HOME_TILE_CONFIG): UseWorkspaceTileSizes {
  const [sizes, setSizes] = useState<TileSizes>(() => readTileSizes(config))

  useEffect(() => {
    writeTileSizes(sizes, config)
  }, [sizes, config])

  const setSplit = useCallback(
    (value: number) => setSizes((s) => ({ ...s, split: clamp(value, config.split.min, config.split.max) })),
    [config],
  )
  const setHeight = useCallback(
    (value: number) => setSizes((s) => ({ ...s, height: clamp(value, config.height.min, config.height.max) })),
    [config],
  )
  const resetSplit = useCallback(() => setSizes((s) => ({ ...s, split: config.split.def })), [config])
  const resetHeight = useCallback(() => setSizes((s) => ({ ...s, height: config.height.def })), [config])

  return { ...sizes, setSplit, setHeight, resetSplit, resetHeight }
}
