import { useCallback, useEffect, useRef, useState } from "react"
import { agentApi } from "@/lib/agentApi"
import { useAudioQueue } from "@/hooks/agents/useAudioQueue"
import { replyLanguage } from "@/lib/detectLanguage"
import { ttsLanguage } from "@/lib/voiceLanguage"
import { MERIDIAN_VOICE } from "@/hooks/useTTS"

/**
 * Spoken replies for the client-card panel, with transport controls.
 *
 * Same method as the full chat's finished-reply path (MeridianChat.speakText):
 * split the reply into sentences, POST each one to /v1/agents/voice/synthesize
 * in parallel, and enqueue the audio in document order on `useAudioQueue`.
 * DEBT: this duplicates that logic on purpose (no MeridianChat refactor in this
 * change); fold both onto one shared hook later.
 *
 * `stop()` is the single teardown: it invalidates the running speak(), aborts every
 * in-flight synthesis request and clears the queue. Cancel, New Chat, reopening a
 * saved conversation and a change of client all call it.
 */
const RETRY_BACKOFF_MS = [0, 500, 1500]

export function useReplyAudio(token: string) {
  const queue = useAudioQueue()
  const { enqueue, stop: stopQueue } = queue
  const abortRef = useRef<AbortController | null>(null)
  const runRef = useRef(0)
  const [synthesizing, setSynthesizing] = useState(false)

  const stop = useCallback(() => {
    runRef.current += 1
    try { abortRef.current?.abort() } catch { /* already settled */ }
    abortRef.current = null
    setSynthesizing(false)
    stopQueue()
  }, [stopQueue])

  const speak = useCallback(
    async (text: string) => {
      const reply = (text || "").trim()
      if (!reply) return
      const sentences = reply
        .replace(/([.!?;:])\s+/g, "$1\n")
        .split("\n")
        .map((s) => s.replace(/[*#_`~[\]]/g, "").trim())
        .filter((s) => s.length >= 3)
      if (sentences.length === 0) return

      // A new reply replaces whatever was still being read.
      stop()
      const run = runRef.current
      const controller = new AbortController()
      abortRef.current = controller
      const language = replyLanguage(reply, ttsLanguage())
      setSynthesizing(true)

      const synthOnce = (sentence: string): Promise<ArrayBuffer | null> =>
        agentApi
          .post(
            "/v1/agents/voice/synthesize",
            { text: sentence.slice(0, 4096), voice: MERIDIAN_VOICE, language },
            {
              headers: token ? { "access-token": token } : {},
              responseType: "arraybuffer",
              timeout: 30000,
              signal: controller.signal,
            },
          )
          .then((r): ArrayBuffer | null => (r.data && r.data.byteLength > 0 ? r.data : null))

      const synth = async (sentence: string): Promise<ArrayBuffer | null> => {
        for (let attempt = 0; attempt < RETRY_BACKOFF_MS.length; attempt++) {
          if (controller.signal.aborted) return null
          if (attempt > 0) await new Promise((r) => setTimeout(r, RETRY_BACKOFF_MS[attempt]))
          try {
            return await synthOnce(sentence)
          } catch (err) {
            if (controller.signal.aborted || (err as { code?: string })?.code === "ERR_CANCELED") return null
            const status = (err as { response?: { status?: number } })?.response?.status
            // 4xx will not recover; 5xx and network errors are retried.
            if (typeof status === "number" && status >= 400 && status < 500) return null
          }
        }
        return null
      }

      try {
        const pending = sentences.map((s) => synth(s))
        for (const p of pending) {
          const audio = await p
          // Cancelled or superseded while waiting: never enqueue into the next run's queue.
          if (runRef.current !== run || controller.signal.aborted) return
          if (audio) enqueue(audio)
        }
      } finally {
        if (runRef.current === run) {
          abortRef.current = null
          setSynthesizing(false)
        }
      }
    },
    [token, enqueue, stop],
  )

  // Leaving the page silences the panel.
  const stopRef = useRef(stop)
  stopRef.current = stop
  useEffect(() => () => stopRef.current(), [])

  return {
    speak,
    stop,
    pause: queue.pause,
    resume: queue.resume,
    skip: queue.skip,
    seekBy: queue.seekBy,
    unlock: queue.unlock,
    isPlaying: queue.isPlaying,
    isPaused: queue.isPaused,
    isAutoplayBlocked: queue.isAutoplayBlocked,
    queueLength: queue.queueLength,
    /** True while synthesis requests for the current reply are still running. */
    synthesizing,
  }
}
