import { format } from "date-fns"

/** The validated proposal the server stamps on the job's metadata (version 1). */
export type ScheduleProposal = {
  status: "ready" | "incomplete"
  clientIds: string[]
  clients: { id: string; name: string }[]
  notMatched: string[]
  ambiguous: string[]
  startsAt: string | null
  timezone: string | null
  durationMin: number | null
  spacingMin: number | null
  topic: string | null
  notices: string[]
}

export type ScheduleFormValues = {
  clientIds: string[]
  /** `datetime-local` value in the browser's zone, or null when not proposed. */
  startsAt: string | null
  durationMin: number | null
  spacingMin: number | null
  topic: string | null
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []
const posInt = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null

/** Read `schedule_proposal` off job metadata. Null for anything that is not a ready/incomplete v1 proposal. */
export function parseScheduleProposal(metadata: unknown): ScheduleProposal | null {
  const raw = (metadata as { schedule_proposal?: unknown } | null | undefined)?.schedule_proposal
  if (!raw || typeof raw !== "object") return null
  const p = raw as Record<string, unknown>
  if (p.version !== 1 || (p.status !== "ready" && p.status !== "incomplete")) return null
  const clients = Array.isArray(p.clients)
    ? p.clients.flatMap((c) => {
        const o = c as { id?: unknown; name?: unknown }
        return typeof o?.id === "string" && typeof o?.name === "string" ? [{ id: o.id, name: o.name }] : []
      })
    : []
  return {
    status: p.status,
    clientIds: strings(p.clientIds),
    clients,
    notMatched: strings(p.notMatched),
    ambiguous: strings(p.ambiguous),
    startsAt: typeof p.startsAt === "string" ? p.startsAt : null,
    timezone: typeof p.timezone === "string" ? p.timezone : null,
    durationMin: posInt(p.durationMin),
    spacingMin: posInt(p.spacingMin),
    topic: typeof p.topic === "string" && p.topic.trim() ? p.topic : null,
    notices: strings(p.notices),
  }
}

/** Map a proposal onto the existing create form's fields. The form's start field is local wall-clock time. */
export function proposalToFormValues(p: ScheduleProposal): ScheduleFormValues {
  let startsAt: string | null = null
  if (p.startsAt) {
    const d = new Date(p.startsAt)
    if (!Number.isNaN(d.getTime())) startsAt = format(d, "yyyy-MM-dd'T'HH:mm")
  }
  return {
    clientIds: p.clientIds,
    startsAt,
    durationMin: p.durationMin,
    spacingMin: p.spacingMin,
    topic: p.topic,
  }
}
