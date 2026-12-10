import { useEffect, useState } from "react"
import { NavLink, useLocation } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { CalendarRange, ChevronDown } from "lucide-react"
import { translateNavLabel } from "@/components/shared/layout/navLabels"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import { CAREER_DISCOVERY_TOOLS } from "@/constants/vertical-subnav"
import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"
import { useDiscoveryJourney, useDiscoveryStatus } from "@/hooks/career-discovery/useCareerDiscovery"
import { costSearch, recallCost } from "./lastCost"
import { discoveryMenu, isProfileMerged } from "@/lib/career-discovery/profileSection"

const DEGREE_PLAN_ENTRY = {
  to: ROUTES.CAREER_DISCOVERY.DEGREE_PLAN,
  icon: CalendarRange,
}

/**
 * House style (career-education): the studio's own page menu.
 *
 * Same entries as today, plus two fixes from the usability review:
 * - "Degree plan" gets an entry, after Education paths, whenever the server
 *   has Education paths switched on (the same test the plan page itself uses).
 *   Before, it could only be found after choosing a program.
 * - "Cost and payback" opens the last school and path looked at in this tab,
 *   instead of always landing on "Pick a school first".
 *
 * QW3 (My Journey review): the sidebar section already lists these destinations
 * and the phase strip sits above, so the always-open pill row is folded into one
 * small "All steps" menu. Nothing is removed: Degree plan (not in the sidebar)
 * and the remembered-school Cost link stay reachable from it.
 *
 * The journey and status reads are the shell's own queries (same keys), so this
 * makes no extra server call. The sidebar menu is not changed here.
 */
export function HouseDiscoveryNav() {
  const { t } = useTranslation("careerDiscoveryPages")
  const { t: tShell } = useTranslation("shellUi")
  const DEGREE_PLAN: NavItemDef = { ...DEGREE_PLAN_ENTRY, label: t("houseNavDegreePlan", "Degree plan") }
  const { pathname } = useLocation() // re-render on every move, so a just-opened cost is picked up
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])
  const status = useDiscoveryStatus()
  const journey = useDiscoveryJourney(status.data?.enabled === true)
  const educationOn =
    journey.data?.stages.some((s) => s.id === "education" && s.available) === true
  const lastCost = recallCost()

  const items: NavItemDef[] = []
  // JF-11: one "My profile" entry when the server folds Who I am into About me.
  for (const item of discoveryMenu(CAREER_DISCOVERY_TOOLS, isProfileMerged(journey.data?.stages))) {
    if (item.to === ROUTES.CAREER_DISCOVERY.COST && lastCost) {
      items.push({ ...item, to: item.to + costSearch(lastCost) })
    } else {
      items.push(item)
    }
    if (item.to === ROUTES.CAREER_DISCOVERY.EDUCATION && educationOn) items.push(DEGREE_PLAN)
  }

  return (
    <nav aria-label={t("shellNavLabel", "Career & Education Discovery")} className="relative mb-3 flex justify-end">
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group relative">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1 text-sm text-muted-foreground transition-colors hover:border-primary/50 [&::-webkit-details-marker]:hidden">
          {t("houseNavAllSteps", "All steps")}
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="absolute right-0 z-20 mt-1 flex w-64 flex-col gap-1 rounded-lg border bg-background p-2 shadow-md">
          {items.map(({ to, icon: Icon, label: rawLabel }) => (
            <NavLink
              key={rawLabel}
              to={to}
              end
              className={({ isActive }) =>
                cn(
                  "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors",
                  isActive
                    ? "bg-primary/10 font-medium text-primary"
                    : "text-muted-foreground hover:bg-muted"
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden />
              {translateNavLabel(tShell, "items", rawLabel)}
            </NavLink>
          ))}
        </div>
      </details>
    </nav>
  )
}
