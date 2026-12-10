import type { FitMatch } from "@/types/job-fit"

/** QW10 — how many roles the Careers and Jobs home shows before "Show all". */
export const MATCHES_PREVIEW_COUNT = 7

/**
 * QW10 — display only: the saved target role (if it is in the list) first, then
 * the rest in the order they arrived, cut to the preview count until "Show all".
 * Ranking and requests are untouched; the same rows exist, just folded.
 */
export function previewRows(rows: FitMatch[], targetJobIds: string[], showAll: boolean): FitMatch[] {
  const pinned = rows.filter((m) => targetJobIds.includes(m.jobId))
  const rest = rows.filter((m) => !targetJobIds.includes(m.jobId))
  const ordered = [...pinned, ...rest]
  return showAll ? ordered : ordered.slice(0, MATCHES_PREVIEW_COUNT)
}
