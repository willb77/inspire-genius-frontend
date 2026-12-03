import { latestPrismHasScores } from "@/lib/prism/latestPrismHasScores"

describe("latestPrismHasScores (walk F5)", () => {
  it("no document means no scores, whatever the payload says", () => {
    expect(latestPrismHasScores({ has_scores: true }, false)).toBe(false)
    expect(latestPrismHasScores(null, false)).toBe(false)
    expect(latestPrismHasScores(undefined, false)).toBe(false)
  })

  it("has_scores false: a document only", () => {
    expect(latestPrismHasScores({ has_scores: false }, true)).toBe(false)
  })

  it("has_scores true: scores", () => {
    expect(latestPrismHasScores({ has_scores: true }, true)).toBe(true)
  })

  it("absent or null: today's reading (a document means results)", () => {
    expect(latestPrismHasScores({}, true)).toBe(true)
    expect(latestPrismHasScores({ has_scores: null }, true)).toBe(true)
    expect(latestPrismHasScores(null, true)).toBe(true)
  })
})
