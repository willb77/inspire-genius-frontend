import { parseScheduleProposal, proposalToFormValues } from "../scheduleProposal"

const base = { version: 1, status: "ready", clientIds: ["a"], clients: [{ id: "a", name: "A" }], startsAt: "2026-12-01T10:00:00-05:00", durationMin: 45, spacingMin: null, topic: "T", notices: [] }

describe("scheduleProposal", () => {
  it("parses ready and incomplete, rejects off_topic, wrong version and junk", () => {
    expect(parseScheduleProposal({ schedule_proposal: base })?.clientIds).toEqual(["a"])
    expect(parseScheduleProposal({ schedule_proposal: { ...base, status: "incomplete" } })).not.toBeNull()
    expect(parseScheduleProposal({ schedule_proposal: { version: 1, status: "off_topic" } })).toBeNull()
    expect(parseScheduleProposal({ schedule_proposal: { ...base, version: 2 } })).toBeNull()
    expect(parseScheduleProposal(null)).toBeNull()
    expect(parseScheduleProposal({ schedule_proposal: "x" })).toBeNull()
  })
  it("maps to form values, with the start as local wall-clock time", () => {
    const v = proposalToFormValues(parseScheduleProposal({ schedule_proposal: base })!)
    expect(v).toMatchObject({ clientIds: ["a"], durationMin: 45, spacingMin: null, topic: "T" })
    expect(v.startsAt).toMatch(/^2026-12-0[12]T\d\d:\d\d$/)
  })
  it("leaves startsAt null when absent or invalid", () => {
    expect(proposalToFormValues(parseScheduleProposal({ schedule_proposal: { ...base, startsAt: null } })!).startsAt).toBeNull()
    expect(proposalToFormValues(parseScheduleProposal({ schedule_proposal: { ...base, startsAt: "nope" } })!).startsAt).toBeNull()
  })
})
