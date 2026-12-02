import { format } from "date-fns"
import type { ClientSummary } from "@/types/practitioner/coachClient"

/**
 * Walk F2: what a client's PRISM pill says, decided once for the roster
 * (Clients) and the practitioner Home list so the two cannot disagree.
 *
 * - `score`: ready with a number (fixtures, or a backend that sends one).
 * - `completed`: ready with no number. The roster carries no score, so a shared
 *   PRISM read as "None" before this.
 * - `not_shared`: the client has PRISM and has not shared it with you.
 * - `unavailable`: the server could not read it. A failure, never "None".
 * - `none`: no linked account, or no PRISM.
 */
export type PrismCellKind = "score" | "completed" | "in_progress" | "not_shared" | "unavailable" | "none"

export type PrismCell = {
  kind: PrismCellKind
  score: number | null
  /** "3 Dec 2026", or null when the server sent no (readable) date. */
  assessedOn: string | null
}

export function prismCellOf(
  client: Pick<ClientSummary, "prismStatus" | "prismScore" | "prismAssessedAt">,
): PrismCell {
  const none = { score: null, assessedOn: null }
  switch (client.prismStatus) {
    case "ready": {
      if (client.prismScore !== null) return { kind: "score", score: client.prismScore, assessedOn: null }
      const at = client.prismAssessedAt ? new Date(client.prismAssessedAt) : null
      const assessedOn = at && !Number.isNaN(at.getTime()) ? format(at, "d MMM yyyy") : null
      return { kind: "completed", score: null, assessedOn }
    }
    case "in_progress":
      return { kind: "in_progress", ...none }
    case "not_shared":
      return { kind: "not_shared", ...none }
    case "unavailable":
      return { kind: "unavailable", ...none }
    default:
      return { kind: "none", ...none }
  }
}
