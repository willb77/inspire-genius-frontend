/**
 * Who a bulk "Email invite" may include, decided from what the page already
 * has. "Connected" is not on the roster read, so it is not predicted here: a
 * connected client is refused by the server (409) and reported as such.
 */
export type BulkSkipReason = "no_email" | "emailed_today"

export interface BulkCandidate {
  id: string
  name: string
  email: string
}

export function bulkSkipReason(client: BulkCandidate, emailedToday: ReadonlySet<string>): BulkSkipReason | null {
  if (!client.email.trim()) return "no_email"
  if (emailedToday.has(client.id)) return "emailed_today"
  return null
}

export function eligibleIds(clients: readonly BulkCandidate[], emailedToday: ReadonlySet<string>): string[] {
  return clients.filter((c) => bulkSkipReason(c, emailedToday) === null).map((c) => c.id)
}
