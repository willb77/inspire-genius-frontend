/**
 * FE-TALENT — which vertical pages Talent Studio shows IN PLACE, and how an
 * address inside an embedded page is rebased so the person stays in Talent Studio.
 *
 * The embedded pages are the vertical pages themselves (not copies), and they
 * navigate with absolute `/vertical/...` paths. Rather than edit every one of
 * those pages, {@link rebaseIntoTalentStudio} rewrites the destinations that HAVE
 * an embedded form onto the Talent Studio prefix, and leaves every other address
 * untouched (so a destination with no embedded form still opens, exactly as it
 * does today, rather than breaking). The list of rewritten destinations is
 * {@link EMBED_REBASE_RULES} and nothing else.
 */
import type { UserRole } from "@/types/roles"

export type TalentStudioEmbedRole = Extract<UserRole, "super-admin" | "manager" | "practitioner">

export const TALENT_STUDIO_EMBED_BASE: Record<TalentStudioEmbedRole, string> = {
  "super-admin": "/super-admin/talent-studio",
  manager: "/manager/talent-studio",
  practitioner: "/practitioner/talent-studio",
}

/** The path segments under `<base>/` that hold an embedded panel. */
export const EMBED_SEGMENT = { blueprint: "job-blueprint", careers: "careers-jobs" } as const
export type TalentStudioEmbedPanel = keyof typeof EMBED_SEGMENT

/**
 * FE-TS-CJ-SUB — the pages under `<base>/careers-jobs/`. These are the Job Fit
 * vertical's own sub-menu pages (Pathway, Blueprint a role, Fit a JD, Coaching).
 * `blueprint` here is the JOB-FIT page /vertical/job-fit/blueprint; it is NOT
 * the Role Blueprints panel (`EMBED_SEGMENT.blueprint`, "job-blueprint").
 */
export const CAREERS_SUB_SEGMENT = { pathway: "pathway", blueprint: "blueprint", target: "target", coach: "coach" } as const

type Rule = { from: RegExp; to: (base: string, m: RegExpMatchArray) => string }

/** Vertical address -> embedded address. Anything not matched here leaves, as today. */
export const EMBED_REBASE_RULES: readonly Rule[] = [
  // Job Blueprint: creation, and the record it creates.
  { from: /^\/vertical\/job-blueprint\/authoring\/?$/, to: (b) => `${b}/${EMBED_SEGMENT.blueprint}` },
  { from: /^\/vertical\/job-blueprint\/dna\/([^/]+)\/?$/, to: (b, m) => `${b}/${EMBED_SEGMENT.blueprint}/dna/${m[1]}` },
  // Careers and Jobs: the home, and what its rows open. My fit / Growth areas
  // fold into the home when job_fit_v2 is on, which an embedded page requires.
  { from: /^\/vertical\/job-fit\/(?:home|matches|gaps)\/?$/, to: (b) => `${b}/${EMBED_SEGMENT.careers}` },
  { from: /^\/vertical\/job-fit\/fit\/([^/]+)\/?$/, to: (b, m) => `${b}/${EMBED_SEGMENT.careers}/fit/${m[1]}` },
  { from: /^\/vertical\/job-fit\/pathway\/?$/, to: (b) => `${b}/${EMBED_SEGMENT.careers}/${CAREERS_SUB_SEGMENT.pathway}` },
  // FE-TS-CJ-SUB: Blueprint a role, Fit a JD and Coaching.
  { from: /^\/vertical\/job-fit\/blueprint\/?$/, to: (b) => `${b}/${EMBED_SEGMENT.careers}/${CAREERS_SUB_SEGMENT.blueprint}` },
  { from: /^\/vertical\/job-fit\/target\/?$/, to: (b) => `${b}/${EMBED_SEGMENT.careers}/${CAREERS_SUB_SEGMENT.target}` },
  { from: /^\/vertical\/job-fit\/coach\/?$/, to: (b) => `${b}/${EMBED_SEGMENT.careers}/${CAREERS_SUB_SEGMENT.coach}` },
]

/** Rebase one pathname; the same string back when it has no embedded form. */
export function rebasePathname(pathname: string, base: string): string {
  for (const rule of EMBED_REBASE_RULES) {
    const m = pathname.match(rule.from)
    if (m) return rule.to(base, m)
  }
  return pathname
}

type PathLike = { pathname?: string; search?: string; hash?: string }

/** Rebase a react-router `To` (string or partial path), keeping search and hash. */
export function rebaseTo<T extends string | PathLike>(to: T, base: string): T {
  if (typeof to === "string") {
    const cut = to.search(/[?#]/)
    const path = cut === -1 ? to : to.slice(0, cut)
    const rest = cut === -1 ? "" : to.slice(cut)
    const next = rebasePathname(path, base)
    return (next === path ? to : `${next}${rest}`) as T
  }
  if (!to.pathname) return to
  const next = rebasePathname(to.pathname, base)
  return (next === to.pathname ? to : { ...(to as PathLike), pathname: next }) as T
}
