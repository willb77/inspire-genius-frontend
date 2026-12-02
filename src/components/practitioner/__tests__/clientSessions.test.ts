import { upcomingSessions } from "../clientSessions"
import type { ScheduleEntry } from "@/types/practitioner/coachClient"

const entry = (id: string, startsAt: string): ScheduleEntry => ({
  id,
  clientId: "c1",
  clientName: "c1",
  startsAt,
  durationMin: 60,
  topic: "t",
})

// Walk F1: the same rule the client page's outcomes apply server-side —
// a booking is "date passed" when it starts before now, otherwise upcoming.
describe("upcomingSessions", () => {
  const NOW = new Date("2026-12-02T12:00:00Z")

  it("drops bookings that started before now and keeps one starting exactly now", () => {
    const out = upcomingSessions(
      [entry("past", "2026-12-01T10:00:00Z"), entry("now", "2026-12-02T12:00:00Z"), entry("just-past", "2026-12-02T11:59:00Z")],
      NOW,
    )
    expect(out.map((e) => e.id)).toEqual(["now"])
  })

  it("orders the remaining bookings soonest first", () => {
    const out = upcomingSessions(
      [entry("c", "2026-12-20T09:00:00Z"), entry("a", "2026-12-03T09:00:00Z"), entry("b", "2026-12-10T09:00:00Z")],
      NOW,
    )
    expect(out.map((e) => e.id)).toEqual(["a", "b", "c"])
  })

  it("does not claim an entry with no readable start time as upcoming", () => {
    expect(upcomingSessions([entry("blank", ""), entry("junk", "not a date")], NOW)).toEqual([])
  })

  it("does not mutate the input", () => {
    const input = [entry("b", "2026-12-10T09:00:00Z"), entry("a", "2026-12-03T09:00:00Z")]
    upcomingSessions(input, NOW)
    expect(input.map((e) => e.id)).toEqual(["b", "a"])
  })
})
