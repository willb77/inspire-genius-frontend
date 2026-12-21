import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { ArrowRight } from "lucide-react"
import { ROUTES } from "@/constants/routes"
import { DIRECTION_SETTING_TOOLS } from "@/constants/vertical-subnav"
import { translateNavLabel } from "@/components/shared/layout/navLabels"
import { useVerticalAccess } from "@/verticals/core"

/**
 * HS-4 — the Tools group on Careers and Jobs: the interview tools that live in
 * Direction Setting. Fit a JD and Coaching are job-fit routes already on this
 * page in the shell's pill row (`FitNav`), so they are not repeated here.
 *
 * Labels and icons come from the same nav items the menu uses. A link shows
 * only for an account entitled to Direction Setting — the gate the route itself
 * enforces (`VerticalShell`) — so nothing here leads to a bounce home.
 */
const TOOL_ROUTES: string[] = [ROUTES.DIRECTION_SETTING.INTERVIEW, ROUTES.DIRECTION_SETTING.REHEARSE]

export default function CareersJobsTools({ inline = false }: { inline?: boolean } = {}) {
  const { t } = useTranslation("jobFitPages")
  const { t: tShell } = useTranslation("shellUi")
  const direction = useVerticalAccess("direction-setting")
  if (!direction.hasAccess) return null
  const tools = DIRECTION_SETTING_TOOLS.filter((item) => TOOL_ROUTES.includes(item.to))
  if (tools.length === 0) return null
  // CF-5 (3.5): in the band the same links draw as pills in the one row; same
  // gate, same destinations, same labels.
  if (inline) {
    return (
      <>
        {tools.map(({ to, icon: Icon, label }) => (
          <Link
            key={to}
            to={to}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-[#0F172A] transition-colors hover:border-[#0D9488]/50"
          >
            <Icon className="h-4 w-4 text-[#0D9488]" aria-hidden />
            {translateNavLabel(tShell, "items", label)}
          </Link>
        ))}
      </>
    )
  }
  return (
    <nav aria-label={t("jobFitHome.toolsLabel", "Tools")} className="space-y-2">
      <h2 className="text-sm font-semibold text-[#0F172A]">{t("jobFitHome.toolsLabel", "Tools")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {tools.map(({ to, icon: Icon, label }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 transition-colors hover:border-[#0D9488]/50"
          >
            <Icon className="h-5 w-5 text-[#0D9488]" aria-hidden />
            <span className="flex-1 text-sm font-semibold text-[#0F172A]">
              {translateNavLabel(tShell, "items", label)}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden />
          </Link>
        ))}
      </div>
    </nav>
  )
}
