import { useMemo } from "react"
import { useLocation } from "react-router-dom"
import { BookOpenText, Briefcase } from "lucide-react"
import { ROUTES } from "@/constants/routes"
import type { NavItemDef, NavSectionDef } from "@/components/shared/layout/SidebarScaffold"
import type { UserRole } from "@/types/roles"
import {
  TALENT_STUDIO_BLUEPRINT_PAGE_ROWS,
  TALENT_STUDIO_CAREERS_ROWS,
  TALENT_STUDIO_CAREERS_SUB_ROWS,
  TALENT_STUDIO_BLUEPRINT_TOOLS,
  TALENT_STUDIO_INTERVIEW_ROWS,
  TALENT_STUDIO_INTERVIEW_TOOLS,
  TALENT_STUDIO_JOB_DNA_ROWS,
  TALENT_STUDIO_OVERVIEW_ROWS,
  TALENT_STUDIO_RETAIN_ROW,
  TALENT_STUDIO_STAGE_ROWS,
  TALENT_STUDIO_TEAM_FIT_ROWS,
  TOOL_ITEMS_BY_ROLE,
} from "@/constants/navigation"
import { pathIsAt } from "@/components/shared/layout/navActive"
import { BROADCAST_SIDEBAR_SECTION } from "@/constants/sidebar-sections"
import { useVerticalLauncherSection } from "@/components/layout/useVerticalLauncher"
import { useBroadcastAccess } from "@/hooks/super-admin/useBroadcast"
import { useSavedJobsEnabled } from "@/hooks/job-fit/useSavedJobs"
import { TEAM_FIT_BUILD_ENABLED } from "@/constants/teamFit"
import { useVerticalAccess } from "@/verticals/core"
import { EMBED_PANEL_VERTICAL } from "@/components/talent-studio/embed/useTalentStudioEmbedTabs"
import { CAREERS_SUB_SEGMENT, EMBED_SEGMENT } from "@/components/talent-studio/embed/embedRebase"

/**
 * The ONE "Tools" section — super-admin only (2026-08-12, request).
 *
 * ## What this replaces
 *
 * Tool and vertical entries used to be assembled independently in four places,
 * and two of them rendered *two* groups each:
 *
 *   - `UnifiedLayout`          → "Tools" (TOOL_ITEMS_BY_ROLE) + "Verticals"
 *   - `UserLayout`             → launcher section (labelled "Tools") + Bio Capture
 *   - `SuperAdminLayout`       → launcher items + SUPER_ADMIN_TOOLS_SECTION
 *   - `useVerticalPageSections`→ launcher section (labelled "Tools")
 *
 * Two sections carrying the SAME label was not cosmetic. `SidebarScaffold` keys
 * sections by `key={section.label}`, so duplicate labels collided during
 * reconciliation and the second group only surfaced when a neighbouring section
 * was toggled — which is why Tools appeared to hide behind Administration.
 * Assembling the list once, here, is what makes that class of bug impossible
 * rather than merely fixed in the one layout that got patched.
 *
 * ## Order
 *
 * Bio Capture → the role's tool items → the vertical catalogue → Platform
 * Alerts. Utility surfaces first because they are things you *do*; the vertical
 * catalogue is a place you *browse*.
 *
 * ## Entitlement
 *
 * Vertical entries arrive from the launcher only when the user is entitled
 * (RM-3, 2026-11-25: hidden, not greyed), for super-admins too —
 * `useVerticalAccess` grants super-admin no bypass, so a row for an unentitled
 * vertical would be a link that bounces to /home via `VerticalShell`. The only
 * greyed vertical entry left is a force-disabled one the user IS entitled to
 * ("Temporarily unavailable"). The Talent Studio rows taken from a vertical
 * (Role Blueprints, Job DNA, Candidates, Insights, Retain) follow it: absent
 * when it is absent, greyed only when it is force-disabled.
 */

/** The single label. Exported so tests and layouts cannot drift from it. */
export const TOOLS_SECTION_LABEL = "Tools"

/**
 * Roles that see the Tools section. Super-admin only as of 2026-08-12.
 *
 * A set rather than an inline `role === "super-admin"` so the gate is greppable
 * and widening it later is a one-line edit in one file — the previous
 * arrangement required touching four layouts to change who saw what.
 */
export const TOOLS_SECTION_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  "super-admin",
  // 2026-08-31 (request): give managers and practitioners their tools back.
  //
  // This is the "one-line edit" the note above anticipated. Both roles already
  // had entries in TOOL_ITEMS_BY_ROLE — kept deliberately when the section was
  // narrowed to super-admin on 2026-08-12 — so until now those entries were
  // correct data that rendered nowhere. Adding items to TOOL_ITEMS_BY_ROLE
  // without widening this set is the trap: the nav constant reads right, its
  // tests pass, and the sidebar shows nothing.
  "manager",
  "practitioner",
])

export function canSeeToolsSection(role: UserRole): boolean {
  return TOOLS_SECTION_ROLES.has(role)
}

/**
 * Bio Capture is a tool, not a vertical, so it does not come from the registry.
 * It moved out of the flat workspace menu on 2026-08-04 and has lived at the top
 * of the Tools rollup since.
 */
const BIO_CAPTURE_ITEM: NavItemDef = {
  to: ROUTES.BIO_CAPTURE,
  icon: BookOpenText,
  // "Bio Capture Studio" since 2026-09-23 (request). Route unchanged.
  label: "Bio Capture Studio",
}

/**
 * Career Studio (2026-09-23, request): a Tools entry that holds the two
 * career verticals — Career Blueprint (the `job-blueprint` vertical, formerly
 * listed as "Job DNA") and Career Fit (`job-fit`, formerly "Job Fit"). Both
 * still come from the launcher, so their entitlement greying and lock reasons
 * are exactly what the flat catalogue would have shown; they are lifted out of
 * the catalogue and nested here instead of listed twice. The parent has no
 * page of its own (`to: ""`), so the row only opens and closes the group.
 *
 * Since 2026-10-18 (request) Career Fit is in every role's MAIN menu instead
 * (`job-fit` is in `WORKSPACE_VERTICALS`, which the launcher filters out of
 * this catalogue), so the group holds Career Blueprint alone. The job-fit
 * prefix is kept so that taking it back out of `WORKSPACE_VERTICALS` returns it
 * here rather than loose in the catalogue.
 */
export const CAREER_STUDIO_LABEL = "Career Studio"
const CAREER_STUDIO_PREFIXES = ["/vertical/job-blueprint", "/vertical/job-fit"] as const

function splitCareerStudio(items: NavItemDef[]): { group: NavItemDef | null; rest: NavItemDef[] } {
  const children: NavItemDef[] = []
  for (const prefix of CAREER_STUDIO_PREFIXES) {
    const hit = items.find((i) => i.to.startsWith(prefix))
    if (hit) children.push(hit)
  }
  if (children.length === 0) return { group: null, rest: items }
  const rest = items.filter((i) => !children.includes(i))
  return { group: { to: "", icon: Briefcase, label: CAREER_STUDIO_LABEL, children }, rest }
}

/**
 * JF-13 — Talent Studio (behind `job_fit_v2`). With the switch on, Career
 * Studio, the role's Job Blueprint, the Interview Studio group and Knowledge
 * Continuity Studio become ONE group, in two sections plus Knowledge
 * Continuity under them:
 *
 *   Job Blueprint · Career Blueprint · Interview Studio · Live Interview ·
 *   Knowledge Continuity Studio
 *
 * Only grouping moves: every child keeps its own route, label, entitlement
 * greying and lock reason. SidebarScaffold renders ONE level of children, so
 * Interview Studio's own child (Live Interview) is lifted up beside it rather
 * than nested a second level, where it would be unreachable. Vertical children
 * carry their route prefix as `activePrefix`, so the group opens on any page
 * inside them, as Knowledge Continuity's top-level row did.
 *
 * Off — the status read loading, failing or answering false — none of this
 * runs and the section is exactly today's.
 *
 * ## TS-2 — the rows in the order the work runs
 *
 * The group is assembled as STAGES, in {@link TALENT_STUDIO_STAGE_ORDER}:
 *
 *   overview    Overview (the role's own Talent Studio page)
 *   careers     Careers and Jobs (FE-TS-MENU; the embedded page, needs `job-fit`)
 *   roles       Role Blueprints · Job DNA (TS-5; manager only) · Role Blueprint Match
 *   candidates  Candidates (a page of the Role Blueprints vertical)
 *   interviews  the TS-3 rows, unchanged
 *   insights    Insights (the vertical's analytics page)
 *   teamFit     Team fit (TS-4a; manager and practitioner, see below)
 *   retain      Retain: Knowledge Continuity
 *
 * SidebarScaffold renders one flat level of children and has no heading row,
 * so a stage is expressed by position and by the row's own label; the stage
 * headings themselves are drawn on the Overview page, which reads the same
 * stages through {@link useTalentStudioStages}. The menu and the page cannot
 * disagree about what a role reaches, because there is one list.
 *
 * ## TS-4a — Team fit
 *
 * The one stage that is NOT just a regrouping of pages the role already had:
 * its page shows other people's data (the matches a team member has shared).
 * So it has a gate of its own, `teamFit`, which the callers set to
 * "`job_fit_v2` is on AND {@link TEAM_FIT_BUILD_ENABLED}". With either off the
 * stage is absent from the menu and from the Overview page. This is what the
 * browser offers, not a security boundary: the server decides per member what
 * the caller may read (growth-service, relationship and the member's grants).
 */
export const TALENT_STUDIO_LABEL = "Talent Studio"
const TALENT_STUDIO_BLUEPRINT_PREFIXES = CAREER_STUDIO_PREFIXES
const TALENT_STUDIO_BLUEPRINT_VERTICAL_PREFIX = TALENT_STUDIO_BLUEPRINT_PREFIXES[0]

export const TALENT_STUDIO_STAGE_ORDER = [
  "overview",
  "careers",
  "roles",
  "interviews",
  "teamFit",
  "candidates",
  "insights",
  "retain",
] as const
export type TalentStudioStageKey = (typeof TALENT_STUDIO_STAGE_ORDER)[number]
/**
 * `sub` (FE-TS-CJ-SUB): menu/Overview rows that follow the stage's own row(s)
 * and are NOT tabs of the stage (so the stage's tab strip and landing row are
 * unchanged). Only the careers stage has them.
 */
export type TalentStudioStage = { key: TalentStudioStageKey; rows: NavItemDef[]; sub?: NavItemDef[] }

function liftVertical(items: NavItemDef[], prefix: string): NavItemDef | null {
  const hit = items.find((i) => i.to.startsWith(prefix))
  return hit ? { ...hit, activePrefix: prefix } : null
}

/**
 * A page inside the Role Blueprints vertical, as a row. It takes the vertical
 * row's lock and reason, so it is greyed exactly when the vertical is (since
 * RM-3 that means force-disabled only: an unentitled vertical has no row, so
 * its pages have none either), and it is active on its own page (and the pages
 * under it) only.
 */
function blueprintPageRow(vertical: NavItemDef, page: NavItemDef): NavItemDef {
  return {
    ...page,
    activePrefix: page.to,
    ...(vertical.disabled ? { disabled: true } : {}),
    ...(vertical.disabledReason ? { disabledReason: vertical.disabledReason } : {}),
  }
}

/**
 * The stages of Talent Studio for one role, in order, each with the rows the
 * role has. A stage with no rows is left out. `folded` is the role tools that
 * moved into the group (so they leave the top level).
 */
function talentStudioStages(
  role: UserRole,
  roleTools: NavItemDef[],
  catalogue: NavItemDef[],
  teamFit: boolean,
  careers: boolean,
): { stages: TalentStudioStage[]; folded: Set<NavItemDef> } {
  const blueprintRole = roleTools.filter((i) => TALENT_STUDIO_BLUEPRINT_TOOLS.has(i))
  const interviewRole = roleTools.filter((i) => TALENT_STUDIO_INTERVIEW_TOOLS.has(i))
  // D-23: the Role Blueprints vertical's prefix also covers its Candidates and
  // Analytics pages, which have their own rows (stages) in this group; the
  // vertical's row must not light on them, or one page lights two rows.
  const ownedPages = [TALENT_STUDIO_BLUEPRINT_PAGE_ROWS.candidates.to, TALENT_STUDIO_BLUEPRINT_PAGE_ROWS.insights.to]
  const blueprintVerticals = TALENT_STUDIO_BLUEPRINT_PREFIXES.map((p) => liftVertical(catalogue, p))
    .filter((i): i is NavItemDef => i !== null)
    .map((i) => (i.to.startsWith(TALENT_STUDIO_BLUEPRINT_VERTICAL_PREFIX) ? { ...i, activeExcept: ownedPages } : i))
  const blueprintVertical = blueprintVerticals.find((i) => i.to.startsWith(TALENT_STUDIO_BLUEPRINT_VERTICAL_PREFIX))
  // Read here, not at module load: with the switch off this module reads no
  // Talent Studio constant at all, as before TS-2.
  const knowledge = liftVertical(catalogue, TALENT_STUDIO_RETAIN_ROW.to)
  const overview = TALENT_STUDIO_OVERVIEW_ROWS.find(([r]) => r === role)?.[1]
  // FE-TS-MENU: the embedded Careers and Jobs page. `careers` is the caller's
  // "job_fit_v2 on AND entitled to job-fit", the embed tab's own gate.
  const careersRow = careers ? TALENT_STUDIO_CAREERS_ROWS.find(([r]) => r === role)?.[1] : undefined
  const careersSub = careers ? TALENT_STUDIO_CAREERS_SUB_ROWS.find(([r]) => r === role)?.[1] : undefined
  const teamFitRow = teamFit ? TALENT_STUDIO_TEAM_FIT_ROWS.find(([r]) => r === role)?.[1] : undefined
  // TS-5: the manager's Job DNA page. Keyed to the role, and shown only beside
  // the Role Blueprints row, whose lock and reason it copies.
  const jobDnaPage = TALENT_STUDIO_JOB_DNA_ROWS.find(([r]) => r === role)?.[1]
  const jobDnaRow = blueprintVertical && jobDnaPage ? blueprintPageRow(blueprintVertical, jobDnaPage) : undefined

  const rows: Record<TalentStudioStageKey, NavItemDef[]> = {
    overview: overview ? [overview] : [],
    careers: careersRow ? [careersRow] : [],
    // Define the role first (the vertical, then the manager's list of role
    // benchmarks), then match people to it.
    roles: [...blueprintVerticals, ...(jobDnaRow ? [jobDnaRow] : []), ...blueprintRole],
    candidates: blueprintVertical
      ? [blueprintPageRow(blueprintVertical, TALENT_STUDIO_BLUEPRINT_PAGE_ROWS.candidates)]
      : [],
    // TS-3: the interview rows named by purpose. A group with no such rows
    // keeps the earlier shape: the page row, its own children beside it.
    interviews: interviewRole.flatMap((group) => {
      const { children: nested, ...studio } = group
      return TALENT_STUDIO_INTERVIEW_ROWS.find(([g]) => g === group)?.[1] ?? [studio, ...(nested ?? [])]
    }),
    insights: blueprintVertical
      ? [blueprintPageRow(blueprintVertical, TALENT_STUDIO_BLUEPRINT_PAGE_ROWS.insights)]
      : [],
    teamFit: teamFitRow ? [teamFitRow] : [],
    retain: knowledge ? [{ ...knowledge, label: TALENT_STUDIO_RETAIN_ROW.label }] : [],
  }
  return {
    stages: TALENT_STUDIO_STAGE_ORDER.map((key) => ({
      key,
      rows: rows[key],
      ...(key === "careers" && careersRow && careersSub ? { sub: careersSub } : {}),
    })).filter((s) => s.rows.length > 0),
    folded: new Set<NavItemDef>([...blueprintRole, ...interviewRole]),
  }
}

/**
 * Overview alone is not a group: with nothing to give an overview of, the
 * section stays as it is (the rule before TS-2, kept). Team fit does not make a
 * group by itself either: it is a stage of one, not a reason for one.
 */
function talentStudioGroupBuilt(stages: TalentStudioStage[]): boolean {
  return stages.some((s) => s.key !== "overview" && s.key !== "teamFit")
}

/**
 * RM-7 — a tab that is a page of a vertical. Vertical pages are not edited
 * (they carry the vertical's own sub-menu and are reached from outside Talent
 * Studio too), so such a tab LEAVES the stage page, like the Usage hub's "Cost
 * per coach" tab, and a stage row never lands on one while another tab is live.
 */
export function isVerticalTab(tab: Pick<NavItemDef, "to">): boolean {
  return tab.to.startsWith("/vertical/")
}

/**
 * RM-7 (2026-11-26, Bill's RM-D5) — the menu row for one stage.
 *
 * A stage of one page is that page's row under the stage's name (route, icon,
 * lock and active rule unchanged). A stage of several pages is a row that
 * lands on its first live tab that is not a vertical page, is active on every
 * one of its tabs (`activePaths`), and is greyed only when every tab is.
 */
export function talentStudioStageRow(stage: TalentStudioStage): NavItemDef {
  const { label, icon } = TALENT_STUDIO_STAGE_ROWS[stage.key]
  const tabs = stage.rows
  if (tabs.length === 1) return { ...tabs[0], label, icon }
  const live = tabs.filter((t) => !t.disabled)
  const landing = live.find((t) => !isVerticalTab(t)) ?? live[0] ?? tabs[0]
  return {
    to: landing.to,
    icon,
    label,
    activePaths: tabs.map((t) => t.activePrefix ?? t.to),
    ...(tabs.some((t) => t.activeExcept?.length) ? { activeExcept: tabs.flatMap((t) => t.activeExcept ?? []) } : {}),
    ...(live.length === 0 ? { disabled: true } : {}),
    ...(live.length === 0 && tabs[0].disabledReason ? { disabledReason: tabs[0].disabledReason } : {}),
  }
}

/** What a stage page's tab strip shows: the stage, its tabs and the open one. */
export type TalentStudioStageTabsView = {
  stage: TalentStudioStageKey
  label: string
  tabs: NavItemDef[]
  current: NavItemDef
}

/**
 * The stage whose tabs include `pathname`, when that stage has two or more tabs
 * and the group exists; `null` otherwise (a stage of one needs no strip).
 */
export function talentStudioStageTabs(
  stages: TalentStudioStage[],
  pathname: string,
): TalentStudioStageTabsView | null {
  if (!talentStudioGroupBuilt(stages)) return null
  for (const stage of stages) {
    if (stage.rows.length < 2) continue
    const current = stage.rows.find((t) => pathIsAt(pathname, t.to))
    if (current) return { stage: stage.key, label: TALENT_STUDIO_STAGE_ROWS[stage.key].label, tabs: stage.rows, current }
  }
  return null
}

/**
 * RM-7 — the tab strip for the page at `pathname`, for `role` (the role whose
 * chrome the page renders). Only with `job_fit_v2` on, exactly as the group:
 * loading, an error and false give `null`, so every page is today's.
 */
export function useTalentStudioStageTabs(role: UserRole, pathname: string): TalentStudioStageTabsView | null {
  const stages = useTalentStudioStages(role)
  const jobFitV2 = useSavedJobsEnabled()
  return useMemo(() => (jobFitV2 ? talentStudioStageTabs(stages, pathname) : null), [stages, jobFitV2, pathname])
}

/** {@link useTalentStudioStageTabs} for the page being shown. */
export function useTalentStudioStageTabsHere(role: UserRole): TalentStudioStageTabsView | null {
  const { pathname } = useLocation()
  return useTalentStudioStageTabs(role, pathname)
}

/**
 * A1 (2026-12-03) — "Blueprint a role": the one Careers and Jobs sub-page that
 * stays in Talent Studio when the rest of Careers and Jobs moves to the role's
 * workspace section. Matched by the embedded route's last two segments, which
 * every role's row shares (`<base>/careers-jobs/blueprint`).
 */
export function isTalentStudioBlueprintARoleRow(row: Pick<NavItemDef, "to">): boolean {
  return row.to.endsWith(`/${EMBED_SEGMENT.careers}/${CAREERS_SUB_SEGMENT.blueprint}`)
}

/**
 * A1 (2026-12-03) — for a role whose Talent Studio sits in its main menu
 * (manager, practitioner), the Careers and Jobs stage leaves the group:
 *
 *   - `children`: the group's rows without Careers and Jobs, Pathway, Fit a JD
 *     and Coaching, and with "Blueprint a role" as its own row straight after
 *     Overview. Every other stage keeps its place.
 *   - `workspace`: a "Careers and Jobs" row for the workspace section, the same
 *     row (route, lock, active rule) with Pathway, Fit a JD and Coaching as its
 *     children.
 *
 * Menu only: the stages (and so the Overview page and the stage tab strips) are
 * not touched, every route is unchanged, and the gate is the careers stage's
 * own (`job_fit_v2` AND the job-fit entitlement): no careers stage, no change.
 */
function splitCareersOut(stages: TalentStudioStage[]): { children: NavItemDef[]; workspace: NavItemDef | null } {
  const careers = stages.find((s) => s.key === "careers")
  if (!careers) {
    return { children: stages.flatMap((s) => [talentStudioStageRow(s), ...(s.sub ?? [])]), workspace: null }
  }
  const sub = careers.sub ?? []
  const blueprint = sub.filter(isTalentStudioBlueprintARoleRow)
  const moved = sub.filter((r) => !isTalentStudioBlueprintARoleRow(r))
  const rest = stages.filter((s) => s !== careers)
  const children: NavItemDef[] = []
  for (const s of rest) {
    children.push(talentStudioStageRow(s), ...(s.sub ?? []))
    if (s.key === "overview") children.push(...blueprint)
  }
  if (!rest.some((s) => s.key === "overview")) children.unshift(...blueprint)
  const row = talentStudioStageRow(careers)
  return { children, workspace: moved.length ? { ...row, children: moved } : row }
}

function withTalentStudio(
  role: UserRole,
  roleTools: NavItemDef[],
  catalogue: NavItemDef[],
  careersAccess: boolean,
  splitCareers: boolean,
): ToolGrouping {
  // Only reached with `job_fit_v2` on, so the build flags are all that is left.
  const { stages, folded } = talentStudioStages(role, roleTools, catalogue, TEAM_FIT_BUILD_ENABLED, careersAccess)
  // Overview alone is not a group: with nothing to give an overview of, the
  // section stays as it is (the rule before TS-2, kept). Team fit does not
  // make a group by itself either: it is a stage of one, not a reason for one.
  if (!talentStudioGroupBuilt(stages)) {
    return { roleTools, catalogue, talentStudio: null, careersWorkspace: null }
  }
  // RM-7: one row per stage; the stage's rows are its tabs. A1: on the main-menu
  // path (manager, practitioner) Careers and Jobs leaves the group.
  const split = splitCareers ? splitCareersOut(stages) : null
  const children = split
    ? split.children
    : stages.flatMap((s) => [talentStudioStageRow(s), ...(s.sub ?? [])])

  // Every tab leaves the loose catalogue, not only the rows the menu shows.
  const lifted = new Set(stages.flatMap((s) => s.rows).map((c) => c.to))
  const at = roleTools.findIndex((i) => folded.has(i))
  const keptTools = roleTools.filter((i) => !folded.has(i))
  const group: NavItemDef = { to: "", icon: Briefcase, label: TALENT_STUDIO_LABEL, children }
  const insertAt = at === -1 ? keptTools.length : at
  return {
    roleTools: [...keptTools.slice(0, insertAt), group, ...keptTools.slice(insertAt)],
    catalogue: catalogue.filter((i) => !lifted.has(i.to)),
    talentStudio: group,
    careersWorkspace: split?.workspace ?? null,
  }
}

/** The role tools and vertical catalogue for Tools, and the Talent Studio group
 *  inside the role tools when one was built (`null` otherwise). `careersWorkspace`
 *  is A1's Careers and Jobs row, taken out of that group, for the workspace
 *  section (`null` unless the group was split). */
type ToolGrouping = {
  roleTools: NavItemDef[]
  catalogue: NavItemDef[]
  talentStudio: NavItemDef | null
  careersWorkspace: NavItemDef | null
}

/**
 * TS-2 — the Talent Studio stages for this role: what the Overview page draws.
 * The same list the sidebar group is flattened from, so a stage or row the
 * role does not have in the menu is not on the page either.
 *
 * The stages that only regroup pages the role already reaches do not read
 * `job_fit_v2`: the switch decides whether the menu LINKS to this page. Team
 * fit (TS-4a) is the exception and does read it, exactly as the menu does,
 * because its page exists for the switched-on menu only.
 */
export function useTalentStudioStages(role: UserRole): TalentStudioStage[] {
  const launcherSection = useVerticalLauncherSection()
  const jobFitV2 = useSavedJobsEnabled()
  const careersAccess = useVerticalAccess(EMBED_PANEL_VERTICAL.careers).hasAccess
  return useMemo(() => {
    if (!canSeeToolsSection(role)) return []
    return talentStudioStages(
      role,
      TOOL_ITEMS_BY_ROLE[role] ?? [],
      launcherSection?.items ?? [],
      jobFitV2 && TEAM_FIT_BUILD_ENABLED,
      jobFitV2 && careersAccess,
    ).stages
  }, [role, launcherSection, jobFitV2, careersAccess])
}

/**
 * The consolidated Tools section, or `null` when this role does not get one.
 *
 * Closed by default again (Bill, 2026-10-12: "collapse the 'Tools' and other
 * menus … so they only show when the > is clicked"). This reverses the
 * 2026-08-12 request that kept it expanded. Two things in SidebarScaffold keep
 * it from feeling hidden this time: the group opens by itself on any page it
 * holds, and a group the user opens stays open (saved per browser).
 */
export function useToolsSection(role: UserRole): NavSectionDef | null {
  return useToolsAssembly(role, false).section
}

/**
 * RM-4 (2026-11-25) — roles whose Talent Studio group sits in their MAIN menu
 * (the role's own work), not in Tools. Hiring is a manager's and a
 * practitioner's own work. Super-admin keeps it in Tools.
 */
export const TALENT_STUDIO_MAIN_MENU_ROLES: ReadonlySet<UserRole> = new Set<UserRole>(["manager", "practitioner"])

export type ToolsParts = {
  /** The Tools section, without Talent Studio when it was lifted out. */
  section: NavSectionDef | null
  /** The Talent Studio group, for a role in {@link TALENT_STUDIO_MAIN_MENU_ROLES}
   *  when `job_fit_v2` built one; otherwise `null` (and Tools is unchanged). */
  talentStudio: NavItemDef | null
  /** A1 — the Careers and Jobs row (Pathway, Fit a JD and Coaching under it)
   *  for the role's workspace section, when `talentStudio` was built with a
   *  careers stage; otherwise `null`. */
  careersWorkspace: NavItemDef | null
}

/**
 * The Tools section and, for manager and practitioner, the Talent Studio group
 * lifted OUT of it, for the role's main menu (RM-4). The group is today's
 * object, rows and all; only where it renders changes. With `job_fit_v2` off
 * there is no group and Tools is exactly `useToolsSection(role)`. Every other
 * role gets `useToolsSection(role)` and `null`.
 */
export function useToolsParts(role: UserRole): ToolsParts {
  return useToolsAssembly(role, TALENT_STUDIO_MAIN_MENU_ROLES.has(role))
}

function useToolsAssembly(role: UserRole, liftTalentStudio: boolean): ToolsParts {
  // Hooks run unconditionally: the role gate is applied to the RESULT, never by
  // skipping a hook, or the hook order would change between roles.
  const launcherSection = useVerticalLauncherSection()
  const { data: broadcastAccess } = useBroadcastAccess()
  // JF-13: `job_fit_v2`, the same signal JF-8's menus read. Only a server
  // `true` is on; loading, an error and false all keep today's section.
  const jobFitV2 = useSavedJobsEnabled()
  const careersAccess = useVerticalAccess(EMBED_PANEL_VERTICAL.careers).hasAccess

  return useMemo(() => {
    if (!canSeeToolsSection(role)) return { section: null, talentStudio: null, careersWorkspace: null }

    const baseTools = TOOL_ITEMS_BY_ROLE[role] ?? []
    const launcherItems = launcherSection?.items ?? []
    // A1: Careers and Jobs leaves the group only where the group is lifted into
    // the main menu (manager, practitioner). Super-admin and user never lift.
    const grouping = jobFitV2
      ? withTalentStudio(role, baseTools, launcherItems, careersAccess, liftTalentStudio)
      : withCareerStudio(baseTools, launcherItems)
    const talentStudio = liftTalentStudio ? grouping.talentStudio : null
    const careersWorkspace = talentStudio ? grouping.careersWorkspace : null
    const roleTools = talentStudio ? grouping.roleTools.filter((i) => i !== talentStudio) : grouping.roleTools
    const { catalogue } = grouping

    const candidates: NavItemDef[] = [
      BIO_CAPTURE_ITEM,
      ...roleTools,
      ...catalogue,
      // Platform Alerts is access-gated by a DB allowlist the owner controls,
      // not by entitlement — so it is withheld entirely rather than greyed. A
      // non-allowlisted super-admin has no upgrade path to advertise.
      ...(broadcastAccess?.authorized ? BROADCAST_SIDEBAR_SECTION.items : []),
    ]

    // Dedupe by destination. A repeated `to` would render twice and
    // double-highlight when active. (The overlap this was written for — the
    // interview rehearsal page as both a Tools item and a workspace row — ended
    // on 2026-10-18 when it became "Role Play" in the main menu only.)
    const seen = new Set<string>()
    const items = candidates.filter((item) => {
      if (seen.has(item.to)) return false
      seen.add(item.to)
      return true
    })

    const section: NavSectionDef | null =
      items.length === 0 ? null : { label: TOOLS_SECTION_LABEL, items, defaultCollapsed: true }
    return { section, talentStudio, careersWorkspace }
  }, [role, launcherSection, broadcastAccess, jobFitV2, careersAccess, liftTalentStudio])
}

/** Today's Tools grouping (switch off): Career Studio just ahead of Interview Studio. */
function withCareerStudio(
  baseTools: NavItemDef[],
  launcherItems: NavItemDef[],
): ToolGrouping {
  const { group: careerStudio, rest: catalogue } = splitCareerStudio(launcherItems)
  const roleTools = [...baseTools]
  if (careerStudio) {
    // Career Studio sits just ahead of Interview Studio among the role tools
    // (Bio Capture → Team Development → Goals → Career → Interview …), or at
    // the end of them when the role has no Interview Studio entry.
    const at = roleTools.findIndex((i) => i.label === "Interview Studio")
    roleTools.splice(at === -1 ? roleTools.length : at, 0, careerStudio)
  }
  return { roleTools, catalogue, talentStudio: null, careersWorkspace: null }
}

export default useToolsSection
