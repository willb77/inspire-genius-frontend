/** @jest-environment jsdom */
import { checkForUpdate } from "@/lib/buildVersion"

const RELOAD_FLAG = "__ig_reload_in_progress"

// In the Jest env VITE_APP_VERSION is unset, so BUILD_VERSION resolves to
// "dev" and checkForUpdate short-circuits before ever calling fetch or
// window.location.reload. That keeps these tests free of brittle window
// mocks — the cases we exercise are exactly the no-fetch branches.
describe("checkForUpdate", () => {
  let fetchMock: jest.Mock

  beforeEach(() => {
    sessionStorage.clear()
    fetchMock = jest.fn()
    global.fetch = fetchMock as unknown as typeof fetch
  })

  afterEach(() => {
    jest.resetAllMocks()
  })

  it("no-ops in dev (no VITE_APP_VERSION at build time)", async () => {
    const triggered = await checkForUpdate()
    expect(triggered).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("consumes the loop-prevention flag without fetching", async () => {
    sessionStorage.setItem(RELOAD_FLAG, "1")
    const triggered = await checkForUpdate()
    expect(triggered).toBe(false)
    expect(sessionStorage.getItem(RELOAD_FLAG)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

// BOUNCE-1: the unknown-route fallback and App's boot effect call
// checkForUpdate on the same page load. These cases load a fresh module with a
// real build stamp so the fetch branch runs.
describe("checkForUpdate — single flight (BOUNCE-1)", () => {
  const realVersion = process.env.VITE_APP_VERSION
  let fetchMock: jest.Mock

  async function loadWithVersion(version: string) {
    process.env.VITE_APP_VERSION = version
    jest.resetModules()
    const mod = await import("@/lib/buildVersion")
    const reload = jest.spyOn(mod.pageControl, "reload").mockImplementation(() => undefined)
    return { mod, reload }
  }

  function liveVersion(version: string) {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ version }) })
  }

  beforeEach(() => {
    sessionStorage.clear()
    fetchMock = jest.fn()
    global.fetch = fetchMock as unknown as typeof fetch
  })

  afterEach(() => {
    if (realVersion === undefined) delete process.env.VITE_APP_VERSION
    else process.env.VITE_APP_VERSION = realVersion
    jest.restoreAllMocks()
  })

  it("two concurrent calls share ONE fetch and ONE reload", async () => {
    const { mod, reload } = await loadWithVersion("build-A")
    liveVersion("build-B")

    const [a, b] = await Promise.all([mod.checkForUpdate(), mod.checkForUpdate()])

    expect([a, b]).toEqual([true, true])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("consumes the loop flag ONCE per page load — the joining caller does not re-fetch", async () => {
    // Without single flight: call 1 eats the flag, call 2 fetches, sees the
    // mismatch again and reloads — re-arming the flag forever.
    const { mod, reload } = await loadWithVersion("build-A")
    liveVersion("build-B")
    sessionStorage.setItem(RELOAD_FLAG, "1")

    const [a, b] = await Promise.all([mod.checkForUpdate(), mod.checkForUpdate()])

    expect([a, b]).toEqual([false, false])
    expect(fetchMock).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(RELOAD_FLAG)).toBeNull()
  })

  it("a call after a settled `false` checks afresh (the post-login check still runs)", async () => {
    const { mod, reload } = await loadWithVersion("build-A")
    liveVersion("build-A")
    await expect(mod.checkForUpdate()).resolves.toBe(false)

    liveVersion("build-B")
    await expect(mod.checkForUpdate()).resolves.toBe(true)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("resolves false — never rejects — when sessionStorage throws", async () => {
    const { mod, reload } = await loadWithVersion("build-A")
    liveVersion("build-B")
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })

    await expect(mod.checkForUpdate()).resolves.toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe("refreshServiceWorkerOnLogin", () => {
  const realCaches = (globalThis as any).caches
  const realSW = (navigator as any).serviceWorker

  afterEach(() => {
    ;(globalThis as any).caches = realCaches
    Object.defineProperty(navigator, "serviceWorker", {
      value: realSW,
      configurable: true,
    })
    jest.restoreAllMocks()
  })

  function stubCaches(keys: string[]) {
    const deleted: string[] = []
    ;(globalThis as any).caches = {
      keys: jest.fn().mockResolvedValue(keys),
      delete: jest.fn(async (k: string) => {
        deleted.push(k)
        return true
      }),
    }
    return deleted
  }

  it("clears NO cache — that half of the request was withdrawn", async () => {
    // Clearing on every login would wipe the content-addressed build-asset
    // cache and re-fetch the whole entry graph per sign-in, which measurably
    // slows the app. Genuine staleness is handled by checkForUpdate(), which
    // clears only on a real version change.
    const deleted = stubCaches(["ig-build-assets", "ig-static", "api-cache"])
    Object.defineProperty(navigator, "serviceWorker", {
      value: { getRegistrations: jest.fn().mockResolvedValue([]) },
      configurable: true,
    })

    const { refreshServiceWorkerOnLogin } = await import("@/lib/buildVersion")
    await refreshServiceWorkerOnLogin()

    expect(deleted).toEqual([])
  })

  it("asks each registration to check for a new worker", async () => {
    stubCaches([])
    const update = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "serviceWorker", {
      value: {
        getRegistrations: jest.fn().mockResolvedValue([{ update, waiting: null }]),
      },
      configurable: true,
    })

    const { refreshServiceWorkerOnLogin } = await import("@/lib/buildVersion")
    const res = await refreshServiceWorkerOnLogin()

    expect(update).toHaveBeenCalledTimes(1)
    expect(res.updated).toBe(true)
  })

  it("never throws when the service worker is unavailable", async () => {
    // A blocked or unsupported SW must not be able to block sign-in.
    stubCaches(["ig-static"])
    Object.defineProperty(navigator, "serviceWorker", {
      value: {
        getRegistrations: jest.fn().mockRejectedValue(new Error("blocked")),
      },
      configurable: true,
    })

    const { refreshServiceWorkerOnLogin } = await import("@/lib/buildVersion")
    await expect(refreshServiceWorkerOnLogin()).resolves.toEqual({
      updated: false,
    })
  })
})
