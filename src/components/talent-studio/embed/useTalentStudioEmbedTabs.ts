import { useMemo } from "react"
import { useVerticalAccess } from "@/verticals/core"
import { useSavedJobsEnabled } from "@/hooks/job-fit/useSavedJobs"
import { CAREERS_AND_JOBS_LABEL } from "@/constants/vertical-subnav"
import { EMBED_SEGMENT, TALENT_STUDIO_EMBED_BASE, type TalentStudioEmbedPanel, type TalentStudioEmbedRole } from "./embedRebase"

export type TalentStudioEmbedTab = { panel: TalentStudioEmbedPanel; label: string; to: string }

export const EMBED_PANEL_LABEL: Record<TalentStudioEmbedPanel, string> = {
  blueprint: "Role Blueprints", // TS-1: "Job Blueprint" is a retired name (roleBlueprintsName.test)
  careers: CAREERS_AND_JOBS_LABEL,
}

/** The vertical each panel needs: the same entitlement as the page it embeds. */
export const EMBED_PANEL_VERTICAL = { blueprint: "job-blueprint", careers: "job-fit" } as const

/**
 * FE-TALENT — the embedded tabs this viewer has. Empty unless `job_fit_v2` is
 * on (loading, an error and off all read as "no tabs", as the Talent Studio
 * group itself does), and each tab needs the vertical entitlement the embedded
 * page needs. Both hooks are called unconditionally.
 */
export function useTalentStudioEmbedTabs(role: TalentStudioEmbedRole): TalentStudioEmbedTab[] {
  const jobFitV2 = useSavedJobsEnabled()
  const blueprint = useVerticalAccess(EMBED_PANEL_VERTICAL.blueprint).hasAccess
  const careers = useVerticalAccess(EMBED_PANEL_VERTICAL.careers).hasAccess
  return useMemo(() => {
    if (!jobFitV2) return []
    const base = TALENT_STUDIO_EMBED_BASE[role]
    const tabs: TalentStudioEmbedTab[] = []
    if (blueprint) tabs.push({ panel: "blueprint", label: EMBED_PANEL_LABEL.blueprint, to: `${base}/${EMBED_SEGMENT.blueprint}` })
    if (careers) tabs.push({ panel: "careers", label: EMBED_PANEL_LABEL.careers, to: `${base}/${EMBED_SEGMENT.careers}` })
    return tabs
  }, [jobFitV2, blueprint, careers, role])
}
