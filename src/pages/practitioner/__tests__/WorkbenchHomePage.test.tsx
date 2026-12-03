/**
 * @jest-environment jsdom
 */
import { render } from "@testing-library/react"
import type { WorkbenchConfig } from "@/components/workbench/types"
import PractitionerWorkbenchHome from "../WorkbenchHomePage"

jest.mock("@/layouts/PractitionerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

let captured: WorkbenchConfig | null = null
jest.mock("@/components/workbench/WorkbenchHome", () => ({
  WorkbenchHome: (config: WorkbenchConfig) => {
    captured = config
    return null
  },
}))

jest.mock("@/context/useAuth", () => ({ useAuth: () => ({ user: { fullName: "Dana Coach" } }) }))

const mockCredits = jest.fn()
// REAL shapes: ClientSummary (id, name) and ScheduleEntry (camelCase; the
// service copies the raw client_id into clientName). The earlier fixtures were
// snake_case, which is how the mismatch shipped.
let mockClients: unknown[] = []
let mockSchedule: unknown[] = []
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useCoachClients: () => ({ data: mockClients, isLoading: false, error: null, refetch: jest.fn() }),
  useCoachSchedule: () => ({ data: mockSchedule, isLoading: false, error: null, refetch: jest.fn() }),
  useCoachCredits: () => mockCredits(),
}))

function stat(key: string) {
  const s = captured?.stats.find((x) => x.key === key)
  if (!s) throw new Error(`no stat ${key}`)
  return s
}

describe("PractitionerWorkbenchHome — clients under management", () => {
  beforeEach(() => {
    captured = null
  })

  it("shows a real zero as 0, not as unavailable", () => {
    mockCredits.mockReturnValue({ data: { clientsUnderManagement: 0 } })
    render(<PractitionerWorkbenchHome />)
    expect(stat("under-management").value).toBe(0)
    expect(stat("under-management").hint).toBe("activated, linked clients")
  })

  it("shows the count it was given", () => {
    mockCredits.mockReturnValue({ data: { clientsUnderManagement: 7 } })
    render(<PractitionerWorkbenchHome />)
    expect(stat("under-management").value).toBe(7)
  })

  it("renders an unreported count as null with an honest hint", () => {
    mockCredits.mockReturnValue({ data: undefined })
    render(<PractitionerWorkbenchHome />)
    expect(stat("under-management").value).toBeNull()
    expect(stat("under-management").hint).toBe("count not available")
  })

  it("no longer carries a credits stat", () => {
    mockCredits.mockReturnValue({ data: { clientsUnderManagement: 0 } })
    render(<PractitionerWorkbenchHome />)
    expect(captured?.stats.some((s) => s.key === "credits")).toBe(false)
  })
})

// Fake only Date (not timers), so "now" is fixed and these tests do not rot as
// the calendar passes the fixture dates.
const ONLY_DATE = [
  "hrtime", "nextTick", "performance", "queueMicrotask", "requestAnimationFrame", "cancelAnimationFrame",
  "requestIdleCallback", "cancelIdleCallback", "setImmediate", "clearImmediate", "setInterval",
  "clearInterval", "setTimeout", "clearTimeout",
] as const
const NOW = new Date("2026-12-02T12:00:00")

describe("PractitionerWorkbenchHome — upcoming sessions and needs attention", () => {
  afterEach(() => jest.useRealTimers())
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: [...ONLY_DATE] })
    captured = null
    mockCredits.mockReturnValue({ data: undefined })
    mockClients = [
      { id: "c1", name: "Ada Lovelace" },
      { id: "c2", name: "Grace Hopper" },
    ]
    mockSchedule = [
      { id: "s1", clientId: "c1", clientName: "c1", startsAt: "2026-12-03T14:30:00", durationMin: 60, topic: "x" },
      { id: "s2", clientId: "zzz", clientName: "zzz", startsAt: "", durationMin: 60, topic: "y" },
    ]
  })

  it("resolves the name from the roster by clientId and reads startsAt", () => {
    render(<PractitionerWorkbenchHome />)
    const row = captured!.upcoming.rows[0]
    expect(row.name).toBe("Ada Lovelace")
    expect(row.meta).toBe("3 Dec 2026, 14:30")
    expect(row.badge).toBeUndefined()
  })

  it("falls back to a null name when the client is not on the roster", () => {
    mockSchedule = [
      { id: "s3", clientId: "zzz", clientName: "zzz", startsAt: "2026-12-04T09:00:00", durationMin: 60, topic: "y" },
    ]
    render(<PractitionerWorkbenchHome />)
    expect(captured!.upcoming.rows[0].name).toBeNull()
  })

  // Walk F1: the overview listed yesterday's session as upcoming while the
  // client page said "date passed". Upcoming = starts at or after now.
  it("lists only sessions that have not started, soonest first", () => {
    mockSchedule = [
      { id: "later", clientId: "c1", clientName: "c1", startsAt: "2026-12-09T10:00:00", durationMin: 60, topic: "x" },
      { id: "yesterday", clientId: "c2", clientName: "c2", startsAt: "2026-12-01T10:00:00", durationMin: 60, topic: "x" },
      { id: "undated", clientId: "c2", clientName: "c2", startsAt: "", durationMin: 60, topic: "x" },
      { id: "soon", clientId: "c2", clientName: "c2", startsAt: "2026-12-02T15:00:00", durationMin: 60, topic: "x" },
    ]
    render(<PractitionerWorkbenchHome />)
    expect(captured!.upcoming.rows.map((r) => r.id)).toEqual(["soon", "later"])
  })

  it("says there is nothing upcoming (not that nothing is booked) when every booking has passed", () => {
    mockSchedule = [
      { id: "yesterday", clientId: "c1", clientName: "c1", startsAt: "2026-12-01T10:00:00", durationMin: 60, topic: "x" },
    ]
    render(<PractitionerWorkbenchHome />)
    expect(captured!.upcoming.rows).toEqual([])
    expect(captured!.upcoming.emptyMessage).toBe("No upcoming sessions. Use the schedule to add one.")
  })

  it("keeps the 'nothing booked' message when the schedule is empty", () => {
    mockSchedule = []
    render(<PractitionerWorkbenchHome />)
    expect(captured!.upcoming.emptyMessage).toBe("No sessions are booked. Use the schedule to add one.")
  })

  it("builds the booked set from clientId", () => {
    render(<PractitionerWorkbenchHome />)
    expect(captured!.attention.rows.map((r) => r.id)).toEqual(["c2"])
    expect(captured!.attention.rows[0].name).toBe("Grace Hopper")
  })

  // Owner 2026-12-02 ("4 change"): a client whose only session is in the past
  // has no NEXT session booked, so they need attention. Booked = upcoming, by
  // the same upcomingSessions rule the list above uses.
  it("puts a client whose only session is in the past in Needs attention", () => {
    mockSchedule = [
      { id: "past", clientId: "c1", clientName: "c1", startsAt: "2026-11-25T10:00:00", durationMin: 60, topic: "x" },
      { id: "next", clientId: "c2", clientName: "c2", startsAt: "2026-12-10T10:00:00", durationMin: 60, topic: "x" },
    ]
    render(<PractitionerWorkbenchHome />)
    expect(captured!.attention.rows.map((r) => r.id)).toEqual(["c1"])
    expect(stat("attention").value).toBe(1)
  })

  it("keeps a client with a past AND a future session out of Needs attention", () => {
    mockSchedule = [
      { id: "past", clientId: "c1", clientName: "c1", startsAt: "2026-11-25T10:00:00", durationMin: 60, topic: "x" },
      { id: "next", clientId: "c1", clientName: "c1", startsAt: "2026-12-10T10:00:00", durationMin: 60, topic: "x" },
    ]
    render(<PractitionerWorkbenchHome />)
    expect(captured!.attention.rows.map((r) => r.id)).toEqual(["c2"])
  })

  it("treats a session starting exactly now as booked and one a minute ago as not", () => {
    mockSchedule = [
      { id: "now", clientId: "c1", clientName: "c1", startsAt: "2026-12-02T12:00:00", durationMin: 60, topic: "x" },
      { id: "just-past", clientId: "c2", clientName: "c2", startsAt: "2026-12-02T11:59:00", durationMin: 60, topic: "x" },
    ]
    render(<PractitionerWorkbenchHome />)
    expect(captured!.attention.rows.map((r) => r.id)).toEqual(["c2"])
    // And the upcoming list agrees on the same instant.
    expect(captured!.upcoming.rows.map((r) => r.id)).toEqual(["now"])
  })

  it("does not count an undated booking as a next session", () => {
    mockSchedule = [
      { id: "undated", clientId: "c1", clientName: "c1", startsAt: "", durationMin: 60, topic: "x" },
    ]
    render(<PractitionerWorkbenchHome />)
    expect(captured!.attention.rows.map((r) => r.id)).toEqual(["c1", "c2"])
  })

  it("reports the same Needs attention count as the list it shows", () => {
    mockClients = [
      { id: "c1", name: "Ada Lovelace" },
      { id: "c2", name: "Grace Hopper" },
      { id: "c3", name: "Alan Turing" },
    ]
    mockSchedule = [
      { id: "past1", clientId: "c1", clientName: "c1", startsAt: "2026-11-01T10:00:00", durationMin: 60, topic: "x" },
      { id: "past3", clientId: "c3", clientName: "c3", startsAt: "2026-12-01T10:00:00", durationMin: 60, topic: "x" },
      { id: "next2", clientId: "c2", clientName: "c2", startsAt: "2026-12-05T10:00:00", durationMin: 60, topic: "x" },
    ]
    render(<PractitionerWorkbenchHome />)
    expect(captured!.attention.rows.map((r) => r.id)).toEqual(["c1", "c3"])
    expect(stat("attention").value).toBe(captured!.attention.rows.length)
  })
})

describe("PractitionerWorkbenchHome — hero pills (FE-PRACT-MENU)", () => {
  beforeEach(() => {
    captured = null
    mockCredits.mockReturnValue({ data: undefined })
    mockClients = []
    mockSchedule = []
  })

  it("are Client roster, My Practice, Surveys, Reports, Open schedule, in that order, to the right routes", () => {
    render(<PractitionerWorkbenchHome />)
    expect(captured!.actions!.map((a) => `${a.label} -> ${a.to}`)).toEqual([
      "Client roster -> /practitioner/clients",
      "My Practice -> /practitioner/practice",
      "Surveys -> /surveys",
      "Reports -> /practitioner/analytics",
      "Open schedule -> /practitioner/schedule",
    ])
  })

  it("keeps Client roster as the one primary pill", () => {
    render(<PractitionerWorkbenchHome />)
    expect(captured!.actions!.filter((a) => a.variant === "primary").map((a) => a.label)).toEqual(["Client roster"])
  })
})
