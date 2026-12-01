/**
 * FE-TALENT — one page that hosts an embedded vertical page inside Talent Studio.
 *
 * Mounted at `<role>/talent-studio/job-blueprint[/dna/:id]` and
 * `<role>/talent-studio/careers-jobs[/fit/:jobId|/pathway]` for manager,
 * practitioner and super-admin. `role` is set by the ROUTE (the chrome to draw),
 * never read from the signed-in user.
 *
 * Gates, all preserved from the pages it hosts:
 *   - `job_fit_v2` must be on. Loading shows a spinner; off or unreadable goes
 *     to the Talent Studio Overview (never a blank), as the group itself is
 *     absent from the menu with the switch off.
 *   - the vertical entitlement the hosted page needs (`job-blueprint` /
 *     `job-fit`), through the same `RequireVertical` the vertical's own shell
 *     uses, so an unentitled viewer lands where they do today (/home).
 */
import type { ReactNode } from "react"
import { Navigate } from "react-router-dom"
import WorkspaceLayout from "@/layouts/WorkspaceLayout"
import SuperAdminLayout from "@/layouts/SuperAdminLayout"
import LoadingSpinner from "@/components/LoadingSpinner"
import { RequireVertical } from "@/verticals/core"
import { useSavedJobsEnabledStatus } from "@/hooks/job-fit/useSavedJobs"
import TalentStudioEmbedTabs from "@/components/talent-studio/embed/TalentStudioEmbedTabs"
import TalentStudioEmbedBoundary from "@/components/talent-studio/embed/TalentStudioEmbedBoundary"
import {
  TALENT_STUDIO_EMBED_BASE,
  type TalentStudioEmbedPanel,
  type TalentStudioEmbedRole,
} from "@/components/talent-studio/embed/embedRebase"
import { EMBED_PANEL_VERTICAL } from "@/components/talent-studio/embed/useTalentStudioEmbedTabs"

function Chrome({ role, children }: { role: TalentStudioEmbedRole; children: ReactNode }) {
  return role === "super-admin" ? (
    <SuperAdminLayout>{children}</SuperAdminLayout>
  ) : (
    <WorkspaceLayout audience={role}>{children}</WorkspaceLayout>
  )
}

function Gated({ role, panel, children }: { role: TalentStudioEmbedRole; panel: TalentStudioEmbedPanel; children: ReactNode }) {
  const status = useSavedJobsEnabledStatus()
  if (status === "loading") return <LoadingSpinner />
  if (status === "off") return <Navigate to={TALENT_STUDIO_EMBED_BASE[role]} replace />
  return (
    <RequireVertical vertical={EMBED_PANEL_VERTICAL[panel]}>
      <TalentStudioEmbedTabs role={role} active={panel} />
      <div className="mx-auto w-full max-w-6xl px-4 py-4 md:px-6">
        <TalentStudioEmbedBoundary base={TALENT_STUDIO_EMBED_BASE[role]}>{children}</TalentStudioEmbedBoundary>
      </div>
    </RequireVertical>
  )
}

export default function TalentStudioEmbedPage({
  role,
  panel,
  children,
}: {
  role: TalentStudioEmbedRole
  panel: TalentStudioEmbedPanel
  children: ReactNode
}) {
  return (
    <Chrome role={role}>
      <Gated role={role} panel={panel}>
        {children}
      </Gated>
    </Chrome>
  )
}
