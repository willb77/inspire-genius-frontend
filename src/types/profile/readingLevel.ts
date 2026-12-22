/**
 * Reading level (`/v1/agents/me/reading-level`).
 *
 * 1 Grade 6 · 2 Grade 9 · 3 Grade 12 · 4 Undergraduate · 5 Postgraduate.
 * `null` means unset: replies are written the way they are today.
 */
export type ReadingLevelValue = 1 | 2 | 3 | 4 | 5

export type ReadingLevel = {
  level: ReadingLevelValue | null
  /** The server's platform switch. false → the control is not shown. */
  enabled: boolean
}

export type SaveReadingLevelIn = {
  level: ReadingLevelValue | null
}
