import type { Milestone } from "@/types/development"

const DAY_MS = 86_400_000

/** The roadmap lane a due date falls in; no date reads as the nearest lane. */
export function horizonForDueDate(dueDate: string, now: Date = new Date()): Milestone["horizon"] {
  if (!dueDate) return "d30"
  const days = (Date.parse(dueDate) - now.getTime()) / DAY_MS
  if (days <= 30) return "d30"
  if (days <= 60) return "d60"
  if (days <= 90) return "d90"
  if (days <= 365) return "q"
  return "y_plus"
}
