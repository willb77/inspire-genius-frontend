/**
 * HOME-8 — the tile-size store: bounds and the storage fallback.
 */
import { act, renderHook } from "@testing-library/react"
import {
  DEFAULT_TILE_SIZES,
  HEIGHT_MAX,
  HEIGHT_MIN,
  MEMBER_TILE_CONFIG,
  SPLIT_MAX,
  SPLIT_MIN,
  TILE_SIZES_STORAGE_KEY,
  clamp,
  readTileSizes,
  useWorkspaceTileSizes,
  writeTileSizes,
} from "@/pages/user/home/useWorkspaceTileSizes"

beforeEach(() => {
  window.localStorage.clear()
  jest.restoreAllMocks()
})

describe("clamp", () => {
  it("holds values inside the bounds", () => {
    expect(clamp(5, 30, 70)).toBe(30)
    expect(clamp(95, 30, 70)).toBe(70)
    expect(clamp(50, 30, 70)).toBe(50)
    expect(clamp(Number.NaN, 30, 70)).toBe(30)
  })
})

describe("readTileSizes", () => {
  it("defaults when nothing is stored", () => {
    expect(readTileSizes()).toEqual(DEFAULT_TILE_SIZES)
  })

  it("restores stored values, clamped to bounds", () => {
    window.localStorage.setItem(TILE_SIZES_STORAGE_KEY, JSON.stringify({ split: 99, height: 10 }))
    expect(readTileSizes()).toEqual({ split: SPLIT_MAX, height: HEIGHT_MIN })
    window.localStorage.setItem(TILE_SIZES_STORAGE_KEY, JSON.stringify({ split: 50, height: 700 }))
    expect(readTileSizes()).toEqual({ split: 50, height: 700 })
  })

  it("defaults on malformed JSON or wrong types", () => {
    window.localStorage.setItem(TILE_SIZES_STORAGE_KEY, "{not json")
    expect(readTileSizes()).toEqual(DEFAULT_TILE_SIZES)
    window.localStorage.setItem(TILE_SIZES_STORAGE_KEY, JSON.stringify({ split: "wide", height: null }))
    expect(readTileSizes()).toEqual(DEFAULT_TILE_SIZES)
  })

  it("defaults when getItem throws", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    expect(readTileSizes()).toEqual(DEFAULT_TILE_SIZES)
  })
})

describe("writeTileSizes", () => {
  it("swallows a throwing setItem", () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota")
    })
    expect(() => writeTileSizes({ split: 50, height: 600 })).not.toThrow()
  })
})

describe("useWorkspaceTileSizes", () => {
  it("clamps setters to bounds, resets, and persists", () => {
    const { result } = renderHook(() => useWorkspaceTileSizes())
    act(() => result.current.setSplit(10))
    expect(result.current.split).toBe(SPLIT_MIN)
    act(() => result.current.setSplit(200))
    expect(result.current.split).toBe(SPLIT_MAX)
    act(() => result.current.setHeight(5000))
    expect(result.current.height).toBe(HEIGHT_MAX)
    act(() => result.current.setHeight(0))
    expect(result.current.height).toBe(HEIGHT_MIN)
    expect(JSON.parse(window.localStorage.getItem(TILE_SIZES_STORAGE_KEY) ?? "{}")).toEqual({
      split: SPLIT_MAX,
      height: HEIGHT_MIN,
    })
    act(() => {
      result.current.resetSplit()
      result.current.resetHeight()
    })
    expect({ split: result.current.split, height: result.current.height }).toEqual(DEFAULT_TILE_SIZES)
  })
})

describe("per-page config (client page reuses the Home's hook)", () => {
  it("with no argument it is exactly the Home: same key, same bounds, same defaults", () => {
    const { result } = renderHook(() => useWorkspaceTileSizes())
    expect(result.current.split).toBe(DEFAULT_TILE_SIZES.split)
    act(() => result.current.setSplit(60))
    expect(JSON.parse(window.localStorage.getItem(TILE_SIZES_STORAGE_KEY) as string).split).toBe(60)
    expect(window.localStorage.getItem(MEMBER_TILE_CONFIG.storageKey)).toBeNull()
  })

  it("the member config has its own key and bounds, and never writes the Home's key", () => {
    const { result } = renderHook(() => useWorkspaceTileSizes(MEMBER_TILE_CONFIG))
    expect(result.current.split).toBe(MEMBER_TILE_CONFIG.split.def)
    act(() => result.current.setSplit(5))
    expect(result.current.split).toBe(MEMBER_TILE_CONFIG.split.min)
    expect(window.localStorage.getItem(TILE_SIZES_STORAGE_KEY)).toBeNull()
    expect(window.localStorage.getItem(MEMBER_TILE_CONFIG.storageKey)).not.toBeNull()
  })
})
