import { strongestTrait, NON_TRAIT_SCALE_KEYS } from "../prismReadingGroups"
import type { FullPrismScale } from "@/types/development"

const scale = (key: string, underlying: number): FullPrismScale => ({
  key,
  label: key,
  group: "G",
  scores: { Underlying: underlying },
})

describe("strongestTrait — canonical non-trait keys", () => {
  it("never previews SD Score, Skew or overall MT, even when the meaning fields are absent", () => {
    const best = strongestTrait([scale("sd_score", 99), scale("skew", 98), scale("overall_mt", 97), scale("innovating", 40)])
    expect(best?.scale.key).toBe("innovating")
  })

  it("returns null when only non-trait scales are present", () => {
    expect(strongestTrait([scale("sd_score", 10), scale("skew", 5)])).toBeNull()
  })

  it("lists exactly the rubric's three non-trait keys", () => {
    expect([...NON_TRAIT_SCALE_KEYS].sort()).toEqual(["overall_mt", "sd_score", "skew"])
  })
})
