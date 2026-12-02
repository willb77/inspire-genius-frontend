import { prismCellOf } from "../prismCell"

// Walk F2: one reading of a client's PRISM for the roster and Home.
describe("prismCellOf", () => {
  const base = { prismScore: null as number | null, prismAssessedAt: null as string | null }

  it("ready with a score shows the score", () => {
    expect(prismCellOf({ ...base, prismStatus: "ready", prismScore: 82 })).toEqual({ kind: "score", score: 82, assessedOn: null })
  })

  it("ready with no score is completed, with the date when the server sent one", () => {
    expect(prismCellOf({ ...base, prismStatus: "ready", prismAssessedAt: "2026-11-20T10:00:00Z" })).toEqual({
      kind: "completed",
      score: null,
      assessedOn: "20 Nov 2026",
    })
    expect(prismCellOf({ ...base, prismStatus: "ready" }).kind).toBe("completed")
    expect(prismCellOf({ ...base, prismStatus: "ready" }).assessedOn).toBeNull()
    expect(prismCellOf({ ...base, prismStatus: "ready", prismAssessedAt: "garbage" }).assessedOn).toBeNull()
  })

  it.each([
    ["not_shared", "not_shared"],
    ["unavailable", "unavailable"],
    ["in_progress", "in_progress"],
    ["none", "none"],
  ] as const)("%s maps to %s", (status, kind) => {
    expect(prismCellOf({ ...base, prismStatus: status }).kind).toBe(kind)
  })
})
