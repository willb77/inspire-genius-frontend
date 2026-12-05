/**
 * @jest-environment jsdom
 *
 * HOME-9 — the per-browser New Home / Today's Home choice.
 * Guards, each mutation-tested:
 *   1. Default (absent or junk value) is "new": the server switch alone decides.
 *   2. "today" persists under its OWN key and never touches `new_user_surfaces`
 *      (which also drives Dashboard, Coaches and Help).
 *   3. Choosing "new" removes the key rather than storing a second value.
 *   4. The hook follows setHomeChoice and a cross-tab `storage` event.
 *   5. Storage that throws still lets the choice work for the page load.
 */
import { act, renderHook } from "@testing-library/react"
import { HOME_CHOICE_KEY, getHomeChoice, setHomeChoice, useHomeChoice } from "@/pages/user/home/homeChoice"

const KEY = HOME_CHOICE_KEY

beforeEach(() => {
  localStorage.clear()
  setHomeChoice("new")
})

describe("homeChoice", () => {
  it("defaults to new, and any value other than 'today' is new", () => {
    expect(getHomeChoice()).toBe("new")
    localStorage.setItem(KEY, "false")
    expect(getHomeChoice()).toBe("new")
    localStorage.setItem(KEY, "classic")
    expect(getHomeChoice()).toBe("new")
  })

  it("stores 'today' under its own key and leaves new_user_surfaces alone", () => {
    expect(KEY).not.toBe("new_user_surfaces")
    setHomeChoice("today")
    expect(localStorage.getItem(KEY)).toBe("today")
    expect(localStorage.getItem("new_user_surfaces")).toBeNull()
    expect(getHomeChoice()).toBe("today")
  })

  it("choosing new removes the key", () => {
    setHomeChoice("today")
    setHomeChoice("new")
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(getHomeChoice()).toBe("new")
  })

  it("the hook follows setHomeChoice", () => {
    const { result } = renderHook(() => useHomeChoice())
    expect(result.current).toBe("new")
    act(() => setHomeChoice("today"))
    expect(result.current).toBe("today")
    act(() => setHomeChoice("new"))
    expect(result.current).toBe("new")
  })

  it("the hook follows another tab through the storage event", () => {
    const { result } = renderHook(() => useHomeChoice())
    act(() => {
      localStorage.setItem(KEY, "today")
      window.dispatchEvent(new StorageEvent("storage", { key: KEY }))
    })
    expect(result.current).toBe("today")
  })

  it("ignores a storage event for some other key", () => {
    const { result } = renderHook(() => useHomeChoice())
    act(() => {
      localStorage.setItem(KEY, "today")
      window.dispatchEvent(new StorageEvent("storage", { key: "something_else" }))
    })
    // The snapshot is only re-read on a relevant event, so still "new" here.
    expect(result.current).toBe("new")
  })

  it("with storage that throws, the choice still takes effect in memory", () => {
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied")
    })
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied")
    })
    try {
      setHomeChoice("today")
      expect(getHomeChoice()).toBe("today")
      setHomeChoice("new")
      expect(getHomeChoice()).toBe("new")
    } finally {
      get.mockRestore()
      set.mockRestore()
    }
  })
})
