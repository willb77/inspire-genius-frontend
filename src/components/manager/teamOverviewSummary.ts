import type { ManagerTeamPrismSummary } from "@/types/manager/team"

type Shape = ManagerTeamPrismSummary

function isCount(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0
}

/**
 * A response we can show without contradicting itself, or null.
 *
 * `distribution.withheld` is optional: it counts people who have a PRISM result
 * but have not shared it with this manager. When absent it is 0, so a response
 * without it is checked exactly as before. When present it must be a count, and
 * those people are part of `assessed_count` but of no colour:
 *   gold + green + blue + orange + withheld = assessed.
 */
export function readSummary(raw: unknown): Shape | null {
  const d = raw as Partial<Shape> | null | undefined
  if (!d || typeof d !== "object") return null
  const dist = d.distribution
  if (!dist || typeof dist !== "object") return null
  const { gold, green, blue, orange, none } = dist
  if (![d.total, d.assessed_count, d.not_assessed_count, gold, green, blue, orange, none].every(isCount)) {
    return null
  }
  const withheld = dist.withheld === undefined ? 0 : dist.withheld
  if (!isCount(withheld)) return null
  const assessed = d.assessed_count as number
  const notAssessed = d.not_assessed_count as number
  if (assessed + notAssessed !== d.total) return null
  if ((gold as number) + (green as number) + (blue as number) + (orange as number) + withheld !== assessed) return null
  if (none !== notAssessed) return null
  return d as Shape
}
