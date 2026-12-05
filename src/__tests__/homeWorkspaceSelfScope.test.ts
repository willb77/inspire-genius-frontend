/**
 * @jest-environment node
 *
 * HOME-5 — the Workspace Home can reach nothing member-scoped.
 *
 * `HomeWorkspace` looks like the Client Development Studio member page, and
 * the easy mistake is to pull in one of that page's pieces: a tab panel, the
 * dossier hook, the member-grounded Meridian panel. Every one of them is keyed
 * on a member id and calls a growth route that refuses a plain `user` their own
 * data (`assert_member_access` / `assert_member_coaching_access`) — and the
 * refusal would surface as an honest-looking empty tab, or worse, a 60-second
 * dossier compute on the landing page for anyone it admits.
 *
 * A behavioural test only sees the paths it happens to drive, so this walks
 * the static import graph from `pages/user/home/HomeWorkspace.tsx` and fails if
 * any reached module is member-scoped, or names a member-scoped call.
 */
import fs from "fs"
import path from "path"

const SRC = path.resolve(__dirname, "..")
const ENTRY = path.join(SRC, "pages", "user", "home", "HomeWorkspace.tsx")

const EXTS = [".ts", ".tsx", "/index.ts", "/index.tsx"]

function resolveImport(spec: string, fromFile: string): string | null {
  let base: string
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2))
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(fromFile), spec)
  else return null // a package
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base
  for (const ext of EXTS) {
    const p = base + ext
    if (fs.existsSync(p)) return p
  }
  return null
}

/** Value AND type imports, re-exports, and dynamic `import()`. */
const IMPORT_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,]+\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g

function reachableFrom(entry: string): Set<string> {
  const seen = new Set<string>()
  const stack = [entry]
  while (stack.length) {
    const file = stack.pop() as string
    if (seen.has(file)) continue
    seen.add(file)
    const text = fs.readFileSync(file, "utf-8")
    for (const m of text.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2]
      const target = resolveImport(spec, file)
      if (target && !seen.has(target)) stack.push(target)
    }
  }
  return seen
}

const rel = (f: string) => path.relative(SRC, f).split(path.sep).join("/")

/** Modules a self page must never load. */
function forbiddenModule(r: string): boolean {
  if (r.startsWith("hooks/manager/development/")) return true
  if (r.startsWith("pages/manager/development/")) return true
  if (r === "components/manager/development/MeridianDevelopmentPanel.tsx") return true
  if (r.startsWith("components/manager/development/tabs/")) {
    // The ONE Studio panel reused: it makes no calls and renders from props.
    return r !== "components/manager/development/tabs/BehavioralProfilePanel.tsx"
  }
  return false
}

/** Member-scoped calls, by name. Defining them is growthService's business. */
const FORBIDDEN_CALLS = [
  "getMemberDossier",
  "recomputeDossier",
  "useMemberDossier",
  "useRefreshDossier",
  "getDevelopmentGoals",
  "useDevelopmentGoals",
  "listCoachingNotes",
  "useMemberNotes",
  "getGapAnalysis",
  "useGapAnalysis",
  "getMilestones",
  "getCareerMatches",
  "getMemberFitMatches",
  "useMemberFitMatches",
  "getMemberFullPrism",
  "useMemberFullPrism",
  "getMemberChat",
  "postMemberChat",
  "useSharePlan",
  "requestStudentAccess",
]
const CALL_DEFINERS = new Set(["services/manager/development/growthService.ts"])

describe("HomeWorkspace's import graph", () => {
  const reached = reachableFrom(ENTRY)
  const reachedRel = [...reached].map(rel)

  it("is actually walked (positive controls)", () => {
    // Without these, a resolver that found nothing would pass everything below.
    for (const must of [
      "components/home/SelfBehavioralProfile.tsx",
      "components/manager/development/tabs/BehavioralProfilePanel.tsx",
      "hooks/prism/useMyPrism.ts",
      "hooks/me/useMyDevelopment.ts",
      "components/home/HomeMeridianTile.tsx",
      "components/home/HomeStudioPills.tsx",
      "components/profile/ProfilePills.tsx",
      "components/user/development/MyGapsSection.tsx",
    ]) {
      expect(reachedRel).toContain(must)
    }
    expect(reached.size).toBeGreaterThan(30)
  })

  it("reaches no member-scoped module", () => {
    expect(reachedRel.filter(forbiddenModule)).toEqual([])
  })

  it("names no member-scoped call anywhere it reaches", () => {
    const offenders: string[] = []
    for (const file of reached) {
      const r = rel(file)
      if (CALL_DEFINERS.has(r)) continue
      const text = fs.readFileSync(file, "utf-8")
      for (const name of FORBIDDEN_CALLS) {
        if (new RegExp(`\\b${name}\\b`).test(text)) offenders.push(`${r}: ${name}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it("the guard itself fires on the Studio page (negative control)", () => {
    // The real member page must trip both checks — otherwise they test nothing.
    const studio = reachableFrom(
      path.join(SRC, "pages", "manager", "development", "MemberDevelopmentWorkspace.tsx"),
    )
    expect([...studio].map(rel).some(forbiddenModule)).toBe(true)
    const text = fs.readFileSync(
      path.join(SRC, "pages", "manager", "development", "MemberDevelopmentWorkspace.tsx"),
      "utf-8",
    )
    expect(FORBIDDEN_CALLS.some((n) => new RegExp(`\\b${n}\\b`).test(text))).toBe(true)
  })
})
