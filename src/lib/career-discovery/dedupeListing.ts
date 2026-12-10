import type { LocalItem } from "@/lib/career-discovery/learningSection"

/** Lower-case, strip punctuation and collapse whitespace so "St. Mary's" and "st marys" match. */
export function normKey(s: string | null | undefined): string {
  return (s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

type SchoolLike = { id: number | null; name: string; city: string | null; state?: string | null }

/**
 * Display-time de-duplication of a school list: the same institution listed
 * twice becomes one row. Stable key: the institution id when present, else
 * normalized name + city + state. First occurrence wins, order is preserved.
 * Nothing is written anywhere; the server's list is untouched.
 */
export function dedupeSchools<T extends SchoolLike>(schools: readonly T[], fallbackState = ""): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const s of schools) {
    const key =
      s.id !== null && s.id !== undefined
        ? `id:${s.id}`
        : `n:${normKey(s.name)}|${normKey(s.city)}|${normKey(s.state ?? fallbackState)}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
  }
  return out
}

/**
 * Display-time de-duplication of training providers. Rows with the same
 * title + organisation + location are one provider; if they differ only by
 * credential (program) the credentials are joined under the one row.
 */
export function dedupeLocalItems(items: readonly LocalItem[]): LocalItem[] {
  const byKey = new Map<string, LocalItem>()
  for (const i of items) {
    const key = `${normKey(i.title)}|${normKey(i.organisation)}|${normKey(i.location)}`
    const prev = byKey.get(key)
    if (!prev) {
      byKey.set(key, { ...i })
      continue
    }
    const creds = [...(prev.credential ?? "").split(", "), i.credential ?? ""].filter((c) => !!c)
    const union = Array.from(new Map(creds.map((c) => [normKey(c), c])).values())
    prev.credential = union.length ? union.join(", ") : prev.credential
    prev.url = prev.url || i.url
    if (prev.cost === null || prev.cost === undefined || prev.cost === "") prev.cost = i.cost
  }
  return Array.from(byKey.values())
}
