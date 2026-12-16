import { CONVERSATION_GAP_MS, splitConversations } from "../splitConversations"

const at = (min: number) => new Date(Date.UTC(2026, 0, 1, 9, 0) + min * 60_000).toISOString()
const u = (content: string, min?: number) => ({ role: "user" as const, content, ...(min === undefined ? {} : { createdAt: at(min) }) })
const a = (content: string, min?: number) => ({ role: "assistant" as const, content, ...(min === undefined ? {} : { createdAt: at(min) }) })

describe("splitConversations", () => {
  it("uses a 30 minute gap", () => {
    expect(CONVERSATION_GAP_MS).toBe(30 * 60 * 1000)
  })

  it("splits where the gap is MORE than 30 minutes, newest first, titled by the first question", () => {
    const out = splitConversations([
      u("First question", 0), a("A1", 1),
      u("Second question", 100), a("A2", 101), u("Follow up", 102), a("A3", 103),
    ])
    expect(out.map((c) => c.title)).toEqual(["Second question", "First question"])
    expect(out[0].messages).toHaveLength(4)
    expect(out[1].messages).toHaveLength(2)
    expect(out[0].startIndex).toBe(2)
  })

  it("keeps a gap of exactly 30 minutes together, splits at 31", () => {
    expect(splitConversations([u("a", 0), a("b", 30)])).toHaveLength(1)
    expect(splitConversations([u("a", 0), a("b", 31)])).toHaveLength(2)
  })

  it("never splits on messages without a usable time", () => {
    expect(splitConversations([u("a"), a("b"), u("c"), a("d")])).toHaveLength(1)
    expect(splitConversations([{ role: "user", content: "a", createdAt: "not a date" }, a("b", 500)])).toHaveLength(1)
  })

  it("handles an empty list and a conversation with no user turn", () => {
    expect(splitConversations([])).toEqual([])
    expect(splitConversations([a("hello", 0)])[0].title).toBe("")
  })

  it("documents the known limit: a New Chat inside the window merges into the previous one", () => {
    // Two separate chats 10 minutes apart look like one conversation in saved history.
    expect(splitConversations([u("chat one", 0), a("r", 1), u("chat two", 11), a("r", 12)])).toHaveLength(1)
  })
})
