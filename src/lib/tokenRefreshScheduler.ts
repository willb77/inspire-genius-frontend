/**
 * Proactive access-token refresh.
 *
 * The 401 interceptor refreshes REACTIVELY — after a request has already
 * failed. That is fine for an axios call (it retries transparently) but not
 * for the surfaces that do not go through axios: the chat WebSocket replays
 * the token in its URL, and the SSE stream is a raw `fetch`. A magic-link
 * session's access token lives ~30-60 minutes, so a user who leaves the chat
 * open meets an expired token on the very next turn.
 *
 * This refreshes ahead of expiry instead: it reads the JWT `exp` claim (no
 * signature check — the server is the authority, this only picks a time),
 * schedules `refreshAccessToken()` REFRESH_LEAD_MS before it, and starts
 * over whenever a new token is published (`auth:token`).
 *
 * Three rules it keeps:
 *   - A failed proactive refresh NEVER signs the user out. The reactive path
 *     still owns that decision, on a real 401 — a flaky network a few
 *     minutes before expiry must not end a working session.
 *   - An opaque or malformed token (no readable `exp`) schedules nothing.
 *   - No cross-tab locking. `refreshAccessToken` is single-flight per tab;
 *     two tabs refreshing a few seconds apart is two requests, which is fine.
 *
 * Background tabs throttle timers, so a `visibilitychange` back to visible
 * re-checks the clock and refreshes immediately if inside the lead window.
 */
import { refreshAccessToken } from "@/lib/axios"
import { getToken } from "@/lib/storage"

/** Refresh this long before the token expires. */
export const REFRESH_LEAD_MS = 5 * 60 * 1000
/** Never schedule sooner than this from now (unless already expired). */
export const MIN_DELAY_MS = 30 * 1000

/** Decode the `exp` claim (ms since epoch) of a JWT, or null if unreadable. */
export function tokenExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null
  const parts = token.split(".")
  if (parts.length !== 3 || !parts[1]) return null
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/")
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4)
    const payload: unknown = JSON.parse(atob(padded))
    if (!payload || typeof payload !== "object") return null
    const exp = (payload as { exp?: unknown }).exp
    if (typeof exp !== "number" || !Number.isFinite(exp) || exp <= 0) return null
    return exp * 1000
  } catch {
    return null
  }
}

/**
 * Delay (ms from `now`) at which to refresh a token expiring at `expMs`:
 * REFRESH_LEAD_MS before expiry, clamped to at least MIN_DELAY_MS — except
 * that an already-expired token is refreshed immediately (0).
 */
export function refreshDelayMs(expMs: number, now: number = Date.now()): number {
  if (expMs <= now) return 0
  return Math.max(expMs - REFRESH_LEAD_MS - now, MIN_DELAY_MS)
}

let timer: ReturnType<typeof setTimeout> | null = null
let currentExpMs: number | null = null
let running = false

function clearTimer(): void {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

function fire(): void {
  clearTimer()
  // Success publishes `auth:token`, which reschedules from the new token.
  // Failure resolves null: do nothing — no logout, no retry storm. The
  // reactive interceptor handles the eventual 401.
  void refreshAccessToken().catch(() => null)
}

/** (Re)schedule from a token. Opaque/malformed token → nothing scheduled. */
export function scheduleFromToken(token: string | null | undefined): void {
  clearTimer()
  currentExpMs = tokenExpiryMs(token)
  if (currentExpMs === null) return
  timer = setTimeout(fire, refreshDelayMs(currentExpMs))
}

function onAuthToken(e: Event): void {
  const next = (e as CustomEvent<{ token?: string }>).detail?.token
  if (next) scheduleFromToken(next)
}

function onVisibilityChange(): void {
  if (typeof document === "undefined" || document.visibilityState !== "visible") return
  if (currentExpMs === null) return
  if (currentExpMs - Date.now() <= REFRESH_LEAD_MS) fire()
}

/**
 * Start the scheduler. Idempotent while running. Pass the token if the
 * caller has it; otherwise it is read from encrypted storage. Returns the
 * stop function (call on sign-out / unmount): it clears the timer and
 * detaches the listeners.
 */
export function startTokenRefreshScheduler(initialToken?: string | null): () => void {
  if (!running) {
    running = true
    window.addEventListener("auth:token", onAuthToken)
    document.addEventListener("visibilitychange", onVisibilityChange)
  }
  if (initialToken) {
    scheduleFromToken(initialToken)
  } else {
    try {
      void getToken()
        .then((t) => {
          if (running) scheduleFromToken(t)
        })
        .catch(() => undefined)
    } catch {
      // Storage unavailable: nothing to schedule; the reactive path remains.
    }
  }
  return stopTokenRefreshScheduler
}

export function stopTokenRefreshScheduler(): void {
  clearTimer()
  currentExpMs = null
  if (running) {
    running = false
    window.removeEventListener("auth:token", onAuthToken)
    document.removeEventListener("visibilitychange", onVisibilityChange)
  }
}
