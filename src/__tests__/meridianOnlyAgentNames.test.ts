/**
 * @jest-environment node
 *
 * Meridian is the only voice a user meets; the specialist agents behind her
 * are named to the super-admin and to nobody else.
 *
 * A static guard over the source, because the failure is a quiet one: a new
 * branch in a chat header that prints `via {{agent}}` without the role check
 * passes every test that renders as a plain user with no agent in the reply.
 * The behavioural tests live in `meridianOnlySurfaces.test.tsx` and
 * `MeridianChat.test.tsx`; this file pins the shape so a future edit cannot
 * drop the check without a red test.
 */
import fs from "fs"
import path from "path"

const ROOT = path.resolve(__dirname, "..", "..")
const SRC = path.join(ROOT, "src")
const LOCALES = path.join(ROOT, "public", "locales")
const LANGS = ["en", "es", "fr", "it", "pt", "pl", "cs"]

const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), "utf8")

/** Every string value in a parsed locale file, with its dotted key. */
function values(node: unknown, prefix = ""): Array<[string, string]> {
  if (typeof node === "string") return [[prefix, node]]
  if (node && typeof node === "object") {
    return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
      values(v, prefix ? `${prefix}.${k}` : k),
    )
  }
  return []
}

/**
 * For each occurrence of `marker`, the nearest enclosing JSX conditional
 * opener before it (`{<cond> && (`) must test `showAgentNames`.
 * Returns the offending openers (empty = guarded). Throws if the marker is
 * absent, so a rename cannot make the guard vacuous.
 */
function unguarded(source: string, marker: string): string[] {
  const bad: string[] = []
  let idx = source.indexOf(marker)
  if (idx === -1) throw new Error(`marker not found: ${marker}`)
  while (idx !== -1) {
    const before = source.slice(0, idx)
    const openers = [...before.matchAll(/\{[^{}]*&&\s*\(/g)]
    const nearest = openers[openers.length - 1]?.[0] ?? "<none>"
    if (!nearest.includes("showAgentNames")) bad.push(nearest)
    idx = source.indexOf(marker, idx + marker.length)
  }
  return bad
}

describe("Meridian only — user-facing copy names no specialist", () => {
  for (const ns of ["managerPages", "summitPages"]) {
    it.each(LANGS)(`${ns}.json (%s) has no value naming Aura`, (lang) => {
      const json = JSON.parse(fs.readFileSync(path.join(LOCALES, lang, `${ns}.json`), "utf8"))
      const hits = values(json).filter(([, v]) => /\bAura\b/.test(v))
      expect(hits).toEqual([])
    })
  }

  it("GoalsPanel's English fallbacks name no specialist", () => {
    const src = read("components/manager/development/tabs/GoalsPanel.tsx")
    const defaults = [...src.matchAll(/defaultValue:\s*"([^"]*)"/g)].map((m) => m[1])
    expect(defaults.length).toBeGreaterThan(5)
    expect(defaults.filter((d) => /\bAura\b/.test(d))).toEqual([])
  })
})

describe("Meridian only — chat surfaces render specialist names behind the role check", () => {
  it("ChatWindowChatTab renders 'via {{agent}}' only under showAgentNames", () => {
    expect(unguarded(read("components/user/chat/ChatWindowChatTab.tsx"), 't("conversation.viaAgent"')).toEqual([])
  })

  it("ChatWindowChatTab's CollaborationBadge returns early without showAgentNames", () => {
    const src = read("components/user/chat/ChatWindowChatTab.tsx")
    const badge = src.slice(src.indexOf("function CollaborationBadge"))
    const body = badge.slice(0, badge.indexOf("return ("))
    expect(body).toMatch(/useCanSeeAgentNames\(\)/)
    expect(body).toMatch(/if \([^)]*!showAgentNames[^)]*\) return null/)
  })

  it("MeridianChat renders the consulted-agents label only under showAgentNames", () => {
    expect(unguarded(read("pages/user/MeridianChat.tsx"), "{consultedAgentsLabel}")).toEqual([])
  })

  it("MeridianChat renders 'via {{agent}}' only under showAgentNames", () => {
    expect(unguarded(read("pages/user/MeridianChat.tsx"), 't("meridian.viaAgent"')).toEqual([])
  })

  it("MeridianChat derives showAgentNames from the super-admin check", () => {
    expect(read("pages/user/MeridianChat.tsx")).toMatch(
      /const showAgentNames = canSeeAgentNames\(user\?\.role\)/,
    )
  })
})
