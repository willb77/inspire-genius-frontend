import type { ScheduleEntry } from "@/types/practitioner/coachClient"

/**
 * This client's bookings out of the practitioner's whole schedule (the route
 * returns every client's). Keyed on the client id, never the display name, and
 * an entry with no id belongs to nobody.
 */
export function bookingsForClient(entries: ScheduleEntry[], clientId: string): ScheduleEntry[] {
  return entries
    .filter((e) => !!e.clientId && e.clientId === clientId)
    .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())
}
