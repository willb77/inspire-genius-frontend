import type { FullPrismScale } from "@/types/development"

/** Section key of the quadrant-means block (the scale groups use their own name). */
export const QUADRANT_SECTION = "__quadrants"

export function groupScales(scales: FullPrismScale[]): [string, FullPrismScale[]][] {
  const byGroup = new Map<string, FullPrismScale[]>()
  for (const scale of scales) {
    const key = scale.group || "Other"
    const list = byGroup.get(key)
    if (list) list.push(scale)
    else byGroup.set(key, [scale])
  }
  return [...byGroup.entries()]
}
