import type { TFunction } from "i18next"
import type { ClientOutcomes, OutcomeMetric } from "@/types/practitioner/outcomes"

/** How a metric reads: a figure, a quiet explanation, or a failure. */
export type MetricText = { tone: "value" | "muted" | "error"; text: string }

export type MetricKey = "prism" | "goals" | "milestones" | "learning" | "sessions" | "notes"

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
}

/**
 * The words for one metric. The state decides first, so a figure the client has
 * not shared reads "Not shared by this client" and never "0", and a failed read
 * reads as a failure. Only an "ok" state ever prints a number.
 */
export function describeMetric(
  t: TFunction,
  key: MetricKey,
  metric: OutcomeMetric<unknown>,
): MetricText {
  switch (metric.state) {
    case "not_shared":
      return { tone: "muted", text: t("outcomes.notShared", { defaultValue: "Not shared by this client" }) }
    case "not_linked":
      return { tone: "muted", text: t("outcomes.notConnected", { defaultValue: "Not connected yet" }) }
    case "unavailable":
      return { tone: "error", text: t("outcomes.unavailable", { defaultValue: "Could not be loaded" }) }
    case "none_yet":
      return { tone: "muted", text: t(`outcomes.none.${key}`, { defaultValue: NONE_YET[key] }) }
    case "ok":
      break
    default:
      // A state this build does not know is not a number either.
      return { tone: "error", text: t("outcomes.unavailable", { defaultValue: "Could not be loaded" }) }
  }
  const v = metric.value as Record<string, number | string> | null
  if (!v) return { tone: "error", text: t("outcomes.unavailable", { defaultValue: "Could not be loaded" }) }
  switch (key) {
    case "prism":
      return {
        tone: "value",
        text: t("outcomes.prismDone", { date: formatDate(String(v.assessedAt)), defaultValue: "Completed {{date}}" }),
      }
    case "goals":
      return {
        tone: "value",
        text: t("outcomes.goalsSet", {
          set: v.set, confirmed: v.confirmed, reviewed: v.reviewed,
          defaultValue: "{{set}} set ({{confirmed}} confirmed) · you have reviewed {{reviewed}}",
        }),
      }
    case "milestones":
      return { tone: "value", text: t("outcomes.milestonesDone", { done: v.done, total: v.total, defaultValue: "{{done}} of {{total}} done" }) }
    case "learning":
      return { tone: "value", text: t("outcomes.learningDone", { done: v.complete, total: v.total, defaultValue: "{{done}} of {{total}} complete" }) }
    case "sessions":
      return {
        tone: "value",
        text: t("outcomes.sessionsBooked", {
          past: v.bookedPast, upcoming: v.upcoming,
          defaultValue: "{{past}} booked, date passed · {{upcoming}} upcoming",
        }),
      }
    case "notes":
      return { tone: "value", text: t("outcomes.notesCount", { count: v.count, defaultValue: "{{count}}" }) }
  }
}

const NONE_YET: Record<MetricKey, string> = {
  prism: "No PRISM on file yet",
  goals: "No goals set yet",
  milestones: "No milestones yet",
  learning: "No learning plan yet",
  sessions: "No bookings yet",
  notes: "No notes yet",
}

export const METRIC_ROWS: { key: MetricKey; label: string }[] = [
  { key: "prism", label: "PRISM" },
  { key: "goals", label: "Goals" },
  { key: "milestones", label: "Milestones" },
  { key: "learning", label: "Learning items" },
  { key: "sessions", label: "Sessions" },
  { key: "notes", label: "Your notes" },
]

export function metricOf(c: ClientOutcomes, key: MetricKey): OutcomeMetric<unknown> {
  return c[key] as OutcomeMetric<unknown>
}
