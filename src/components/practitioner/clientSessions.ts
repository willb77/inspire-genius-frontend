import type { ScheduleEntry } from "@/types/practitioner/coachClient"

/**
 * This client's bookings out of the practitioner's whole schedule (the route
 * returns every client's). Keyed on the client id, never the display name, and
 * an entry with no id belongs to nobody.
 */
/**
 * The practitioner's UPCOMING bookings: start time at or after `now`, soonest
 * first. Same rule the client page's outcomes use server-side (a booking is
 * "date passed" when it starts before now, otherwise upcoming), so the overview,
 * the Schedule feed and the client page agree. The schedule route returns every
 * booking, past ones included; an entry with no readable start time is not
 * claimed as upcoming.
 */
export function upcomingSessions(entries: ScheduleEntry[], now: Date = new Date()): ScheduleEntry[] {
  const cutoff = now.getTime()
  return entries
    .filter((e) => {
      const at = new Date(e.startsAt).getTime()
      return !Number.isNaN(at) && at >= cutoff
    })
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
}

export function bookingsForClient(entries: ScheduleEntry[], clientId: string): ScheduleEntry[] {
  return entries
    .filter((e) => !!e.clientId && e.clientId === clientId)
    .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())
}
