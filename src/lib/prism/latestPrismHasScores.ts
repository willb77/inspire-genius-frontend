/**
 * Walk F5: does `GET /v1/documents/latest-prism` prove real PRISM SCORES, or
 * only a PRISM document on file?
 *
 * The endpoint answers 200 for a bare report PDF with nothing parsed behind
 * it, and Home used to read any 200 as "Results are in". document-service now
 * sends `has_scores`:
 *  - `true`  → scores exist (a prism_results row or an authoritative assessment)
 *  - `false` → a document only
 *  - absent (an older document-service) or `null` (the check could not run)
 *    → keep the old reading, so nothing changes until the backend answers.
 *
 * Only a document can have scores here, so `hasReport` false is always false.
 *
 * Its own module, not beside `useLatestPrism`: several HomeV2 tests mock that
 * hook module wholesale, which would leave this helper undefined.
 */
export type LatestPrismScoresFact = {
  has_scores?: boolean | null
}

export function latestPrismHasScores(
  doc: LatestPrismScoresFact | null | undefined,
  hasReport: boolean,
): boolean {
  if (!hasReport) return false
  return doc?.has_scores !== false
}
