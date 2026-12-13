/**
 * @jest-environment jsdom
 */

const mockRefreshAccessToken = jest.fn<Promise<string | null>, []>()
const mockClearAuth = jest.fn<Promise<void>, []>()
const mockGetToken = jest.fn<Promise<string | null>, []>()

jest.mock("@/lib/axios", () => ({
  refreshAccessToken: () => mockRefreshAccessToken(),
}))
jest.mock("@/lib/storage", () => ({
  getToken: () => mockGetToken(),
  clearAuth: () => mockClearAuth(),
}))

import {
  MIN_DELAY_MS,
  REFRESH_LEAD_MS,
  refreshDelayMs,
  startTokenRefreshScheduler,
  stopTokenRefreshScheduler,
  tokenExpiryMs,
} from "../tokenRefreshScheduler"

const NOW = Date.UTC(2026, 0, 1, 12, 0, 0)

function b64url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

/** An unsigned JWT-shaped token expiring at `expMs`. */
function jwt(expMs: number): string {
  return `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: "u", exp: Math.floor(expMs / 1000) })}.sig`
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state })
  document.dispatchEvent(new Event("visibilitychange"))
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(NOW)
  mockRefreshAccessToken.mockReset().mockResolvedValue("next-token")
  mockClearAuth.mockReset().mockResolvedValue(undefined)
  mockGetToken.mockReset().mockResolvedValue(null)
})

afterEach(() => {
  stopTokenRefreshScheduler()
  jest.useRealTimers()
})

describe("tokenExpiryMs", () => {
  it("reads exp from a JWT payload", () => {
    expect(tokenExpiryMs(jwt(NOW + 3_600_000))).toBe(NOW + 3_600_000)
  })

  it.each([
    ["opaque", "not-a-jwt"],
    ["two segments", "a.b"],
    ["non-JSON payload", "a.@@@.c"],
    ["no exp", `${b64url({})}.${b64url({ sub: "u" })}.s`],
    ["string exp", `${b64url({})}.${b64url({ exp: "soon" })}.s`],
    ["empty", ""],
  ])("returns null for %s", (_label, token) => {
    expect(tokenExpiryMs(token)).toBeNull()
  })
})

describe("refreshDelayMs", () => {
  it("is REFRESH_LEAD_MS before expiry", () => {
    expect(refreshDelayMs(NOW + 60 * 60_000, NOW)).toBe(60 * 60_000 - REFRESH_LEAD_MS)
  })

  it("clamps to MIN_DELAY_MS when expiry is inside the lead window", () => {
    expect(refreshDelayMs(NOW + 2 * 60_000, NOW)).toBe(MIN_DELAY_MS)
  })

  it("is 0 for an already-expired token", () => {
    expect(refreshDelayMs(NOW - 1000, NOW)).toBe(0)
  })
})

describe("startTokenRefreshScheduler", () => {
  it("refreshes at exp - 5 min, not before", async () => {
    startTokenRefreshScheduler(jwt(NOW + 60 * 60_000))

    jest.advanceTimersByTime(55 * 60_000 - 1)
    expect(mockRefreshAccessToken).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1)
  })

  it("clamps a near-expiry token to 30 s", () => {
    startTokenRefreshScheduler(jwt(NOW + 2 * 60_000))

    jest.advanceTimersByTime(MIN_DELAY_MS - 1)
    expect(mockRefreshAccessToken).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1)
  })

  it("refreshes immediately when the token has already expired", () => {
    startTokenRefreshScheduler(jwt(NOW - 60_000))
    jest.advanceTimersByTime(0)
    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1)
  })

  it("reads the token from storage when none is passed", async () => {
    mockGetToken.mockResolvedValue(jwt(NOW + 10 * 60_000))
    startTokenRefreshScheduler()
    await Promise.resolve()
    await Promise.resolve()

    jest.advanceTimersByTime(5 * 60_000)
    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1)
  })

  it("re-schedules from the new token on every auth:token event", () => {
    startTokenRefreshScheduler(jwt(NOW + 60 * 60_000))

    // A refresh elsewhere publishes a token that lives 2 hours.
    window.dispatchEvent(
      new CustomEvent("auth:token", { detail: { token: jwt(NOW + 120 * 60_000) } }),
    )

    // The old 55-minute deadline must be gone...
    jest.advanceTimersByTime(55 * 60_000)
    expect(mockRefreshAccessToken).not.toHaveBeenCalled()
    // ...replaced by 115 minutes.
    jest.advanceTimersByTime(60 * 60_000)
    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1)
  })

  it("schedules nothing for an opaque token", () => {
    startTokenRefreshScheduler("opaque-access-token")
    jest.advanceTimersByTime(24 * 60 * 60_000)
    expect(mockRefreshAccessToken).not.toHaveBeenCalled()
  })

  it("a failed proactive refresh does not sign the user out", async () => {
    mockRefreshAccessToken.mockResolvedValue(null)
    startTokenRefreshScheduler(jwt(NOW + 6 * 60_000))

    jest.advanceTimersByTime(60_000)
    await Promise.resolve()
    await Promise.resolve()

    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1)
    expect(mockClearAuth).not.toHaveBeenCalled()
  })

  it("a rejected proactive refresh is swallowed (no unhandled rejection, no logout)", async () => {
    mockRefreshAccessToken.mockRejectedValue(new Error("network"))
    startTokenRefreshScheduler(jwt(NOW + 6 * 60_000))
    jest.advanceTimersByTime(60_000)
    await Promise.resolve()
    await Promise.resolve()
    expect(mockClearAuth).not.toHaveBeenCalled()
  })

  it("refreshes on return to a visible tab when inside the lead window", () => {
    startTokenRefreshScheduler(jwt(NOW + 60 * 60_000))
    // The tab sat in the background; its timer was throttled and the clock
    // moved on to 3 minutes before expiry.
    jest.setSystemTime(NOW + 57 * 60_000)
    setVisibility("visible")
    expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1)
  })

  it("does not refresh on visibility change outside the lead window", () => {
    startTokenRefreshScheduler(jwt(NOW + 60 * 60_000))
    setVisibility("visible")
    expect(mockRefreshAccessToken).not.toHaveBeenCalled()
  })

  it("stop clears the timer and detaches listeners (sign-out)", () => {
    const stop = startTokenRefreshScheduler(jwt(NOW + 10 * 60_000))
    stop()

    jest.advanceTimersByTime(60 * 60_000)
    window.dispatchEvent(
      new CustomEvent("auth:token", { detail: { token: jwt(NOW + 61 * 60_000) } }),
    )
    jest.advanceTimersByTime(60 * 60_000)
    expect(mockRefreshAccessToken).not.toHaveBeenCalled()
  })
})
