import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { translateNavLabel } from "@/components/shared/layout/navLabels"
import { cn } from "@/lib/utils"
import { TALENT_STUDIO_EMBED_BASE, type TalentStudioEmbedPanel, type TalentStudioEmbedRole } from "./embedRebase"
import { useTalentStudioEmbedTabs } from "./useTalentStudioEmbedTabs"

/**
 * FE-TALENT — the tab strip that moves between Talent Studio's Overview and its
 * two embedded panels (Role Blueprints, Careers and Jobs). Every tab is under the
 * role's `.../talent-studio` prefix. On the Overview it leaves out Careers and Jobs (the menu
 * carries it). Renders nothing when the viewer has no
 * embedded tab (switch off, or not entitled to either vertical), so the
 * Overview page is exactly what it was.
 */
export default function TalentStudioEmbedTabs({
  role,
  active,
}: {
  role: TalentStudioEmbedRole
  /** The open panel; omitted on the Overview. */
  active?: TalentStudioEmbedPanel
}) {
  const { t } = useTranslation("shellUi")
  // FE-TS-MENU: Careers and Jobs is reached from the Talent Studio menu (and the
  // Overview's stage list), so the Overview page carries no link to it here. On
  // an embedded page (`active` set) the strip is unchanged, so the open panel
  // stays shown and the person can still get back to Overview / Role Blueprints.
  const tabs = useTalentStudioEmbedTabs(role).filter((tab) => active !== undefined || tab.panel !== "careers")
  if (tabs.length === 0) return null
  const tabClass = "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors"
  const state = (open: boolean) =>
    open ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
  return (
    <nav
      aria-label={t("talentStudio.embed.aria", { defaultValue: "Talent Studio panels" })}
      className="mx-auto flex w-full max-w-6xl flex-wrap gap-1 border-b border-border px-4 pt-4 md:px-6"
    >
      <Link
        to={TALENT_STUDIO_EMBED_BASE[role]}
        aria-current={active ? undefined : "page"}
        className={cn(tabClass, state(!active))}
      >
        {t("talentStudio.embed.overview", { defaultValue: "Overview" })}
      </Link>
      {tabs.map((tab) => (
        <Link
          key={tab.panel}
          to={tab.to}
          aria-current={tab.panel === active ? "page" : undefined}
          className={cn(tabClass, state(tab.panel === active))}
        >
          {translateNavLabel(t, "items", tab.label)}
        </Link>
      ))}
    </nav>
  )
}

