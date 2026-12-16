import { act, renderHook } from "@testing-library/react"
import { useReplyAudio } from "../useReplyAudio"

const mockEnqueue = jest.fn()
const mockQueueStop = jest.fn()
jest.mock("@/hooks/agents/useAudioQueue", () => ({
  useAudioQueue: () => ({
    enqueue: mockEnqueue, stop: mockQueueStop, pause: jest.fn(), resume: jest.fn(), skip: jest.fn(),
    seekBy: jest.fn(), unlock: jest.fn(), isPlaying: false, isPaused: false, isAutoplayBlocked: false, queueLength: 0,
  }),
}))
jest.mock("@/hooks/useTTS", () => ({ MERIDIAN_VOICE: "shimmer" }))
jest.mock("@/lib/voiceLanguage", () => ({ ttsLanguage: () => "en" }))
jest.mock("@/lib/detectLanguage", () => ({ replyLanguage: () => "en" }))

type Call = { text: string; signal: AbortSignal; resolve: (b: ArrayBuffer) => void; reject: (e: unknown) => void }
const calls: Call[] = []
const mockPost = jest.fn()
let rejectOnAbort = true
jest.mock("@/lib/agentApi", () => ({
  agentApi: { post: (...a: unknown[]) => mockPost(...a) },
}))

const buf = (n: number) => new Uint8Array(n).fill(1).buffer
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

beforeEach(() => {
  calls.length = 0
  rejectOnAbort = true
  mockEnqueue.mockClear()
  mockQueueStop.mockClear()
  mockPost.mockImplementation((_url: string, body: { text: string }, cfg: { signal: AbortSignal }) =>
    new Promise((resolve, reject) => {
      calls.push({ text: body.text, signal: cfg.signal, resolve: (b) => resolve({ data: b }), reject })
      cfg.signal.addEventListener("abort", () => { if (rejectOnAbort) reject({ code: "ERR_CANCELED" }) })
    }),
  )
})

const REPLY = "First sentence here. Second sentence here. Third sentence here."

describe("useReplyAudio", () => {
  it("synthesizes each sentence and enqueues the audio in document order", async () => {
    const { result } = renderHook(() => useReplyAudio("tok"))
    let done: Promise<void> = Promise.resolve()
    act(() => { done = result.current.speak(REPLY) })
    await flush()
    expect(calls.map((c) => c.text)).toEqual(["First sentence here.", "Second sentence here.", "Third sentence here."])
    // Answer out of order: the queue must still receive 1, 2, 3.
    act(() => { calls[2].resolve(buf(3)); calls[0].resolve(buf(1)); calls[1].resolve(buf(2)) })
    await act(async () => { await done })
    expect(mockEnqueue.mock.calls.map((c) => (c[0] as ArrayBuffer).byteLength)).toEqual([1, 2, 3])
    expect(result.current.synthesizing).toBe(false)
  })

  it("stop() aborts every in-flight request, clears the queue and enqueues nothing afterwards", async () => {
    const { result } = renderHook(() => useReplyAudio("tok"))
    let done: Promise<void> = Promise.resolve()
    act(() => { done = result.current.speak(REPLY) })
    await flush()
    expect(result.current.synthesizing).toBe(true)
    mockQueueStop.mockClear()
    act(() => { result.current.stop() })
    expect(calls.every((c) => c.signal.aborted)).toBe(true)
    expect(mockQueueStop).toHaveBeenCalledTimes(1)
    await act(async () => { await done })
    expect(mockEnqueue).not.toHaveBeenCalled()
    expect(result.current.synthesizing).toBe(false)
  })

  it("a response that still arrives after stop() is never enqueued", async () => {
    rejectOnAbort = false // a transport that ignores the abort and delivers anyway
    const { result } = renderHook(() => useReplyAudio("tok"))
    let done: Promise<void> = Promise.resolve()
    act(() => { done = result.current.speak("Only one sentence here.") })
    await flush()
    act(() => { result.current.stop() })
    act(() => { calls[0].resolve(buf(9)) })
    await act(async () => { await done })
    expect(mockEnqueue).not.toHaveBeenCalled()
  })

  it("a new reply cancels the previous one's requests", async () => {
    const { result } = renderHook(() => useReplyAudio("tok"))
    act(() => { void result.current.speak("Old reply sentence here.") })
    await flush()
    const old = calls[0]
    act(() => { void result.current.speak("New reply sentence here.") })
    await flush()
    expect(old.signal.aborted).toBe(true)
    expect(calls[1].signal.aborted).toBe(false)
  })

  it("stops on unmount", async () => {
    const { result, unmount } = renderHook(() => useReplyAudio("tok"))
    act(() => { void result.current.speak("A reply sentence here.") })
    await flush()
    mockQueueStop.mockClear()
    unmount()
    expect(calls[0].signal.aborted).toBe(true)
    expect(mockQueueStop).toHaveBeenCalled()
  })
})
