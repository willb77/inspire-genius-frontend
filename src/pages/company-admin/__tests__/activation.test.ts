import { buildActivationSlices, isActivityKnown, type Activation } from "../activation"

const labels = { active: "Active", notYet: "Not yet" }
const base: Activation = { members: 9, with_prism: 4, active_in_window: 6, not_yet_active: 3, window_days: 30 }

describe("buildActivationSlices", () => {
  it("maps active and not-yet-active counts to the two slices, in that order", () => {
    expect(buildActivationSlices(base, labels)).toEqual([
      { name: "Active", value: 6 },
      { name: "Not yet", value: 3 },
    ])
  })

  it("unknown activity yields no slices, never a zero-filled chart", () => {
    const unknown = { ...base, active_in_window: null, not_yet_active: null }
    expect(isActivityKnown(unknown)).toBe(false)
    expect(buildActivationSlices(unknown, labels)).toBeUndefined()
  })

  it("a real zero is kept: nobody active yet is a fact, not an unknown", () => {
    const none = { ...base, active_in_window: 0, not_yet_active: 9 }
    expect(isActivityKnown(none)).toBe(true)
    expect(buildActivationSlices(none, labels)?.[0]).toEqual({ name: "Active", value: 0 })
  })

  it("no members, or no activation at all, yields no slices", () => {
    expect(buildActivationSlices({ ...base, members: 0 }, labels)).toBeUndefined()
    expect(buildActivationSlices(undefined, labels)).toBeUndefined()
    expect(buildActivationSlices(null, labels)).toBeUndefined()
  })
})
