/**
 * @jest-environment jsdom
 */
import { renderHook, act } from "@testing-library/react"
import { useSpeechDictation } from "../useSpeechDictation"

describe("useSpeechDictation", () => {
  const w = window as unknown as Record<string, unknown>
  beforeEach(() => {
    delete w.SpeechRecognition
    delete w.webkitSpeechRecognition
  })
  afterEach(() => {
    delete w.SpeechRecognition
    delete w.webkitSpeechRecognition
  })

  it("reports unsupported when the browser has no SpeechRecognition", () => {
    const { result } = renderHook(() => useSpeechDictation())
    expect(result.current.supported).toBe(false)
    expect(result.current.listening).toBe(false)
    // start() is a safe no-op when unsupported.
    act(() => result.current.start())
    expect(result.current.listening).toBe(false)
  })

  it("dictates final transcripts to onFinal and toggles listening when supported", () => {
    const instances: any[] = []
    class FakeRec {
      continuous = false
      interimResults = false
      lang = ""
      onresult: ((e: any) => void) | null = null
      onerror: (() => void) | null = null
      onend: (() => void) | null = null
      start() { /* started */ }
      stop() { this.onend?.() }
      constructor() { instances.push(this) }
    }
    w.SpeechRecognition = FakeRec as unknown

    const chunks: string[] = []
    const { result } = renderHook(() =>
      useSpeechDictation({ onFinal: (c) => chunks.push(c) }),
    )
    expect(result.current.supported).toBe(true)

    act(() => result.current.start())
    expect(result.current.listening).toBe(true)

    // Simulate a final speech result.
    act(() => {
      instances[0].onresult({
        resultIndex: 0,
        results: [{ 0: { transcript: "my answer" }, isFinal: true, length: 1 }],
      })
    })
    expect(chunks).toEqual(["my answer"])

    act(() => result.current.stop())
    expect(result.current.listening).toBe(false)
  })

  describe("onError", () => {
    function installFake() {
      type Fake = { onerror: ((e: { error?: string }) => void) | null }
      const instances: Fake[] = []
      class FakeRec {
        continuous = false
        interimResults = false
        lang = ""
        onresult: ((e: unknown) => void) | null = null
        onerror: ((e: { error?: string }) => void) | null = null
        onend: (() => void) | null = null
        start() { /* started */ }
        stop() { /* stopped */ }
        constructor() { instances.push(this) }
      }
      w.SpeechRecognition = FakeRec as unknown
      return instances
    }

    it.each(["not-allowed", "service-not-allowed", "audio-capture"])(
      "reports a fatal %s error once and stops listening",
      (code) => {
        const instances = installFake()
        const errors: string[] = []
        const { result } = renderHook(() => useSpeechDictation({ onError: (c) => errors.push(c) }))
        act(() => result.current.start())
        act(() => instances[0].onerror?.({ error: code }))
        expect(errors).toEqual([code])
        expect(result.current.listening).toBe(false)
      },
    )

    it("does not report transient errors such as no-speech", () => {
      const instances = installFake()
      const errors: string[] = []
      const { result } = renderHook(() => useSpeechDictation({ onError: (c) => errors.push(c) }))
      act(() => result.current.start())
      act(() => instances[0].onerror?.({ error: "no-speech" }))
      act(() => instances[0].onerror?.({ error: "network" }))
      expect(errors).toEqual([])
      expect(result.current.listening).toBe(true)
    })

    it("is optional: a fatal error without onError still stops listening", () => {
      const instances = installFake()
      const { result } = renderHook(() => useSpeechDictation())
      act(() => result.current.start())
      act(() => instances[0].onerror?.({ error: "not-allowed" }))
      expect(result.current.listening).toBe(false)
    })
  })
})
