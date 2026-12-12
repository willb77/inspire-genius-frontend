/**
 * HOME-5 / HS-2 (2026-12-08) — the Studio pill row on the Workspace Home
 * (Dec 2026 Home Workspace, IG_Home_Redesign_Plan §7).
 *
 *   Employment & Education · [Careers, Jobs & Salary] ·
 *   Practice a Role/Interview · Résumé Writer · More
 *   More: Self Portrait · My development · Document Library
 *
 * HS-2 trimmed the row to four pills plus a "More" menu so it fits at lg
 * without sideways scrolling. Goals Studio left the row (the menu's My Goals
 * reaches it) and so did Direction Setting (My Journey in the menu reaches it).
 * Careers, Jobs & Salary is new and shows under exactly the conditions the
 * menu shows the job-fit workspace vertical.
 *
 * Every pill reads the definition its destination already has, so a route or
 * a label is written down once:
 *   - Goals Studio, My development, Document Library, Role Play and Résumé
 *     Writer are the sidebar's own items (`navigation.ts`). Their text goes
 *     through `translateNavLabel`, so a pill and the menu row it mirrors say
 *     the same thing in every language.
 *   - "Practice a Role/Interview" is a label override on THIS pill only.
 *     `ROLE_PLAY_ITEM` stays "Role Play" in every role's menu (plan Q9).
 *   - Employment & Education is `/my/roadmap`, titled as that page titles itself.
 *   - Self Portrait is Home's existing quick action (`homeContent.ts`): Lumen
 *     entitlement and the force-disable lever, as today. Unlike today's quick
 *     action it does NOT say "isn't enabled for your account" while the
 *     entitlement read is still in flight — that sentence is false for an
 *     entitled user whose answer has not arrived.
 *   - Direction Setting appears under exactly the conditions the menu row does
 *     (`useWorkspaceVerticalItems`: the `workspace_direction_setting` switch on
 *     AND the account entitled) and is hidden, not greyed, otherwise — the
 *     menu's own rule for workspace verticals.
 *
 * No minor greying: the pills navigate, and the route-level MinorGate still
 * decides what a held minor sees there (/documents, /interview-practice). The
 * sidebar does not grey for minors either, so the two agree.
 */
import { useMemo, type ComponentType, type JSX, type SVGProps } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Briefcase, ChevronDown, Lock, Map as MapIcon } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CAREERS_AND_JOBS_PATH } from "@/constants/vertical-subnav"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import {
  DOCUMENT_LIBRARY_ITEM,
  MY_DEVELOPMENT_ITEM,
  RESUME_WRITER_ITEM,
  ROLE_PLAY_ITEM,
  WORKSPACE_ITEM_UNAVAILABLE_REASON,
} from "@/constants/navigation"
import { translateNavLabel } from "@/components/shared/layout/navLabels"
import { getVertical, useEnabledVerticals } from "@/verticals/core"
import {
  isVerticalForceDisabled,
  useWorkspaceVerticalItems,
} from "@/components/layout/useVerticalLauncher"
import { QUICK_ACTIONS } from "@/pages/user/home/homeContent"

type IconType = ComponentType<SVGProps<SVGSVGElement>>

export type StudioPill = {
  key: string
  label: string
  to: string
  icon: IconType
  /** Present when the pill is greyed: why, in words the person can act on. */
  lockedReason?: string
  state?: Record<string, unknown>
}

const PILL =
  "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition-colors"

const SELF_PORTRAIT = QUICK_ACTIONS.find((a) => a.key === "self-portrait")

/** HOME-8: "row" lays the pills out as one full-width row at lg and up. */
export type HomeStudioPillsVariant = "wrap" | "row"

/**
 * Per-pill classes added by the "row" variant: grow to share the width, never
 * shrink below the full label, one line, compact.
 *
 * HOME-8b: the first cut let pills shrink (`min-w-0`) and truncate, but the
 * row's min-content (every full label) still flowed up into the layout's
 * `flex-1` main column and widened the whole page past the viewport. Now the
 * row is `contain: inline-size` (its labels no longer size the page) and
 * scrolls sideways when the labels do not fit; when they do, they stretch.
 */
const ROW_PILL = "lg:flex-1 lg:shrink-0 lg:justify-center lg:gap-1.5 lg:px-2 lg:text-[12px] lg:whitespace-nowrap"

/** Row container classes (exported for the HOME-8b overflow test). */
export const ROW_NAV = "w-full lg:flex-nowrap lg:overflow-x-auto lg:[contain:inline-size]"

export interface HomeStudioPillsProps {
  className?: string
  /** Defaults to "wrap" (today's wrapping pill cloud). */
  variant?: HomeStudioPillsVariant
}

export function HomeStudioPills({ className, variant = "wrap" }: HomeStudioPillsProps): JSX.Element {
  const row = variant === "row"
  const { t } = useTranslation("accountUi")
  const { t: ts } = useTranslation("shellUi")
  const { t: tu } = useTranslation("userPages")
  const { t: td } = useTranslation("dashboard")
  const { data: entitled, isLoading: entitlementLoading } = useEnabledVerticals()
  const workspaceVerticals = useWorkspaceVerticalItems()

  const pills = useMemo((): StudioPill[] => {
    const nav = (key: string, item: typeof MY_DEVELOPMENT_ITEM, label?: string): StudioPill => ({
      key,
      to: item.to,
      icon: item.icon,
      label: label ?? translateNavLabel(ts, "items", item.label),
      ...(item.state ? { state: item.state } : {}),
    })

    const out: StudioPill[] = [
      {
        key: "employment-education",
        to: ROUTES.MY_ROADMAP,
        icon: MapIcon,
        label: tu("myRoadmap.title", "Employment and Education"),
      },
    ]

    // Careers, Jobs & Salary: the menu's job-fit workspace row, when the menu
    // would show it (hidden when absent, locked when disabled).
    const jfHome = getVertical("job-fit")?.homePath
    const jf = workspaceVerticals.find((v) => v.to === jfHome || v.to === CAREERS_AND_JOBS_PATH)
    if (jf) {
      out.push({
        key: "careers-jobs-salary",
        to: jf.to,
        icon: jf.icon ?? Briefcase,
        label: t("homeStudioPills.careersJobsSalary", { defaultValue: "Careers, Jobs & Salary" }),
        ...(jf.disabled ? { lockedReason: jf.disabledReason ?? WORKSPACE_ITEM_UNAVAILABLE_REASON } : {}),
      })
    }

    out.push(
      nav(
        "practice-role",
        ROLE_PLAY_ITEM,
        t("homeStudioPills.practiceRole", { defaultValue: "Practice a Role/Interview" }),
      ),
      nav("resume-writer", RESUME_WRITER_ITEM),
    )
    return out
  }, [t, ts, tu, workspaceVerticals])

  const more = useMemo((): StudioPill[] => {
    const nav = (key: string, item: typeof MY_DEVELOPMENT_ITEM): StudioPill => ({
      key,
      to: item.to,
      icon: item.icon,
      label: translateNavLabel(ts, "items", item.label),
      ...(item.state ? { state: item.state } : {}),
    })
    const out: StudioPill[] = []
    if (SELF_PORTRAIT) {
      const vertical = SELF_PORTRAIT.vertical
      const forcedOff = vertical !== null && isVerticalForceDisabled(vertical)
      const hasIt = vertical === null || (entitled ?? []).includes(vertical)
      const label = td(SELF_PORTRAIT.labelKey, { defaultValue: SELF_PORTRAIT.defaultLabel })
      const lockedReason = forcedOff
        ? WORKSPACE_ITEM_UNAVAILABLE_REASON
        : hasIt
          ? undefined
          : entitlementLoading
            ? t("homeStudioPills.checkingAccess", { defaultValue: "Checking your access…" })
            : t("homeStudioPills.selfPortraitNotEntitled", {
                defaultValue: "Self Portrait is part of Lumen, which isn't on your account.",
              })
      out.push({
        key: "self-portrait",
        to: SELF_PORTRAIT.to,
        icon: SELF_PORTRAIT.icon,
        label,
        ...(lockedReason ? { lockedReason } : {}),
      })
    }
    out.push(nav("my-development", MY_DEVELOPMENT_ITEM), nav("document-library", DOCUMENT_LIBRARY_ITEM))
    return out
  }, [t, ts, td, entitled, entitlementLoading])


  return (
    <nav
      data-testid="home-studio-pills"
      aria-label={t("homeStudioPills.ariaLabel", { defaultValue: "Studios" })}
      data-variant={variant}
      className={cn("flex flex-wrap gap-2", row && ROW_NAV, className)}
    >
      {pills.map(({ key, label, to, icon: Icon, lockedReason, state }) =>
        lockedReason ? (
          <span key={key} className={cn("inline-flex flex-col", row && "lg:flex-1 lg:shrink-0")}>
            <span
              data-testid={`home-studio-pill-${key}`}
              aria-disabled="true"
              title={lockedReason}
              aria-describedby={`home-studio-pill-${key}-reason`}
              className={cn(PILL, "cursor-not-allowed border-ig-line-soft bg-ig-muted text-ig-faint-2", row && ROW_PILL)}
            >
              <Icon className={cn("h-4 w-4", row && "shrink-0")} aria-hidden="true" />
              <span>{label}</span>
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span id={`home-studio-pill-${key}-reason`} className="sr-only">
              {lockedReason}
            </span>
          </span>
        ) : (
          <Link
            key={key}
            to={to}
            state={state}
            data-testid={`home-studio-pill-${key}`}
            title={row ? label : undefined}
            className={cn(PILL, "border-ig-line bg-ig-surface text-ig-ink hover:bg-ig-page", row && ROW_PILL)}
          >
            <Icon className={cn("h-4 w-4 text-ig-accent", row && "shrink-0")} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ),
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid="home-studio-pill-more"
            aria-label={t("homeStudioPills.more", { defaultValue: "More" })}
            className={cn(PILL, "border-ig-line bg-ig-surface text-ig-ink hover:bg-ig-page", row && ROW_PILL)}
          >
            <span>{t("homeStudioPills.more", { defaultValue: "More" })}</span>
            <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {more.map(({ key, label, to, icon: Icon, lockedReason, state }) =>
            lockedReason ? (
              <DropdownMenuItem
                key={key}
                disabled
                data-testid={`home-studio-more-${key}`}
                title={lockedReason}
                className="flex-col items-start gap-0.5"
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="sr-only">{lockedReason}</span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem key={key} asChild data-testid={`home-studio-more-${key}`}>
                <Link to={to} state={state}>
                  <Icon className="h-4 w-4 text-ig-accent" aria-hidden="true" />
                  {label}
                </Link>
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  )
}

export default HomeStudioPills
