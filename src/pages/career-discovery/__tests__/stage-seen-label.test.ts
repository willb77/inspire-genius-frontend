import { stateLabels, VIEWED_STAGE_IDS } from "../stageRoutes"
import type { TFunction } from "i18next"
import { readFileSync } from "fs"
import { join } from "path"

// Echo the default value so the test sees the copy the page ships.
const t = ((_k: string, d: string) => d) as unknown as TFunction

describe("stage badge copy (QW8)", () => {
  it.each(["who", "careers", "pays", "education", "cost", "plan"])(
    "%s reads Seen when complete",
    (id) => {
      expect(stateLabels(t, id).complete).toBe("Seen")
    }
  )

  it.each(["about", "goals", "alignment", "land"])("%s keeps Done (a saved fact)", (id) => {
    expect(stateLabels(t, id).complete).toBe("Done")
  })

  it("no stage id given keeps Done", () => {
    expect(stateLabels(t).complete).toBe("Done")
  })

  it("only the complete label differs; other states are unchanged", () => {
    const l = stateLabels(t, "plan")
    expect(l.not_started).toBe("Not started")
    expect(l.in_progress).toBe("In progress")
    expect(l.skipped).toBe("Skipped")
  })

  it("the viewed list is exactly the six on-view stages", () => {
    expect([...VIEWED_STAGE_IDS].sort()).toEqual(
      ["careers", "cost", "education", "plan", "pays", "who"].sort()
    )
  })

  it("the journey page passes the stage id to the label helper", () => {
    const src = readFileSync(join(__dirname, "..", "JourneyPage.tsx"), "utf8")
    expect(src).toContain("stateLabels(t, s.id)")
  })
})
