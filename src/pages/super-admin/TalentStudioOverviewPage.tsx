/**
 * /super-admin/talent-studio — Talent Studio Overview (TS-2) for the platform
 * owner. Thin layout wrapper around the shared body.
 */
import SuperAdminLayout from "@/layouts/SuperAdminLayout"
import TalentStudioEmbedTabs from "@/components/talent-studio/embed/TalentStudioEmbedTabs"
import TalentStudioOverviewBody from "@/components/talent-studio/TalentStudioOverviewBody"

export default function SuperAdminTalentStudioOverviewPage() {
  return (
    <SuperAdminLayout>
      {/* FE-TALENT: Role Blueprints / Careers and Jobs panels; nothing unless job_fit_v2 is on and the viewer is entitled. */}
      <TalentStudioEmbedTabs role="super-admin" />
      <TalentStudioOverviewBody role="super-admin" />
    </SuperAdminLayout>
  )
}
