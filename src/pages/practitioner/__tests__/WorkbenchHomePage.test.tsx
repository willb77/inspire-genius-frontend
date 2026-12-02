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

describe("PractitionerWorkbenchHome — upcoming sessions and needs attention", () => {
  beforeEach(() => {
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

  it("falls back to null name and 'No date recorded' when unknown", () => {
    render(<PractitionerWorkbenchHome />)
    const row = captured!.upcoming.rows[1]
    expect(row.name).toBeNull()
    expect(row.meta).toBe("No date recorded")
  })

  it("builds the booked set from clientId", () => {
    render(<PractitionerWorkbenchHome />)
    expect(captured!.attention.rows.map((r) => r.id)).toEqual(["c2"])
    expect(captured!.attention.rows[0].name).toBe("Grace Hopper")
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
