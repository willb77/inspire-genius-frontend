/**
 * T22 — React hook around `streamMeridianChat` for the Meridian chat UI.
 *
 * Provides a mutate-style API: caller invokes `send({ message, sessionId })`,
 * the hook accumulates tokens into `streamingText` while the stream is in
 * flight, then sets `lastComplete` (with the final content + metadata) when
 * the `event: complete` frame arrives.
 *
 * Gracefully falls back: when the backend returns 404 STREAMING_DISABLED
 * (its flag is OFF), `lastError` is populated and `onFallback` (if supplied)
 * is invoked so the caller can switch to the non-streaming REST hook.
 *
 * `send()` resolves an `SSESendOutcome` and never rejects, so a caller
 * that needs to act on a failure (MeridianChat hands the same message to the
 * async-jobs path) must read the outcome — a `.catch` on it never fires.
 */
import { useCallback, useRef, useState } from "react"

import {
  streamMeridianChat,
  StreamingDisabledError,
  PreflightAsyncRedirectError,
  type PreflightAsyncRedirect,
  type StreamChatRequest,
  type StreamCompleteFrame,
  type StreamErrorFrame,
} from "@/services/agent/meridianChatStream"

export type UseMeridianSSEStreamOptions = {
  /** Called once when the server returns 404 STREAMING_DISABLED. */
  onFallback?: () => void
  /**
   * T22 option C — called once when the server's preflight check
   * redirects to async-jobs. The caller should switch to polling
   * `GET /v1/agents/chat/jobs/{redirect.jobId}` for the final result.
   */
  onAsyncRedirect?: (redirect: PreflightAsyncRedirect) => void
  /** Called for each token after it's appended to streamingText. */
  onToken?: (token: string) => void
  /** Called once when the stream completes. */
  onComplete?: (frame: StreamCompleteFrame) => void
  /** Called once when the stream errors (server-emitted error frame). */
  onError?: (frame: StreamErrorFrame) => void
}

/**
 * How one `send()` ended. Returned so the caller can decide what to do
 * next without re-deriving it from hook state that has not re-rendered yet.
 *
 * `producedOutput` is true once ANY token or the complete frame arrived:
 * the turn reached the user (at least partly) and must not be re-sent on
 * another transport, or the question would be answered twice.
 */
export type SSESendOutcome =
  | { status: "complete" }
  | { status: "aborted" }
  | { status: "redirect"; redirect: PreflightAsyncRedirect }
  | { status: "error"; error: Error; producedOutput: boolean }

export type UseMeridianSSEStreamResult = {
  /** Tokens accumulated so far for the in-flight stream. Resets per send(). */
  streamingText: string
  /** True while a stream is in flight. */
  isStreaming: boolean
  /** Last completed frame, or null if no stream has completed. */
  lastComplete: StreamCompleteFrame | null
  /** Last error encountered (server-emitted or transport). Null if none. */
  lastError: Error | null
  /** Last preflight async-redirect, or null if none. T22 option C. */
  lastAsyncRedirect: PreflightAsyncRedirect | null
  /**
   * Kick off a stream. Cancels any in-flight stream first. Never rejects:
   * every ending is reported in the resolved outcome (and in `lastError`).
   */
  send: (request: StreamChatRequest) => Promise<SSESendOutcome>
  /** Cancel the in-flight stream. */
  cancel: () => void
}

export function useMeridianSSEStream(
  options: UseMeridianSSEStreamOptions = {},
): UseMeridianSSEStreamResult {
  const [streamingText, setStreamingText] = useState("")
  const [isStreaming, setIsStreaming] = useState(false)
  const [lastComplete, setLastComplete] = useState<StreamCompleteFrame | null>(null)
  const [lastError, setLastError] = useState<Error | null>(null)
  const [lastAsyncRedirect, setLastAsyncRedirect] = useState<PreflightAsyncRedirect | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  const cancel = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsStreaming(false)
  }, [])

  const send = useCallback(
    async (request: StreamChatRequest): Promise<SSESendOutcome> => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setStreamingText("")
      setLastError(null)
      setIsStreaming(true)

      let producedOutput = false
      let completed = false
      let frameError: Error | null = null

      try {
        await streamMeridianChat(request, {
          signal: controller.signal,
          onToken: (frame) => {
            producedOutput = true
            setStreamingText((prev) => prev + frame.content)
            options.onToken?.(frame.content)
          },
          onComplete: (frame) => {
            producedOutput = true
            completed = true
            setLastComplete(frame)
            options.onComplete?.(frame)
          },
          onError: (frame) => {
            const err = new Error(frame.message)
            frameError = err
            setLastError(err)
            options.onError?.(frame)
          },
        })
        if (completed) return { status: "complete" }
        // The stream ended without a complete frame: either the server sent
        // an error frame, or the body simply stopped. Both are failures the
        // caller must be told about — an empty resolve here is what left the
        // "thinking" bubble spinning forever.
        const err = frameError ?? new Error("SSE stream ended without a response")
        if (!frameError) setLastError(err)
        return { status: "error", error: err, producedOutput }
      } catch (err) {
        if (err instanceof StreamingDisabledError) {
          options.onFallback?.()
          setLastError(err)
          return { status: "error", error: err, producedOutput }
        } else if (err instanceof PreflightAsyncRedirectError) {
          setLastAsyncRedirect(err.redirect)
          options.onAsyncRedirect?.(err.redirect)
          return { status: "redirect", redirect: err.redirect }
        } else if ((err as Error).name === "AbortError") {
          // User-initiated cancel — not an error to surface.
          return { status: "aborted" }
        } else {
          setLastError(err as Error)
          return { status: "error", error: err as Error, producedOutput }
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        setIsStreaming(false)
      }
    },
    [options],
  )

  return {
    streamingText,
    isStreaming,
    lastComplete,
    lastError,
    lastAsyncRedirect,
    send,
    cancel,
  }
}
