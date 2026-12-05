import { useMemo } from "react"
import SidebarScaffold from "@/components/shared/layout/SidebarScaffold"
import LoadingSpinner from "@/components/LoadingSpinner"
import { useWorkspaceNavItems } from "@/components/layout/useVerticalLauncher"
import { roleNavItems } from "@/constants/navigation"
import { useAgentEngine } from "@/lib/agentApi"
import { useAuth } from "@/context/useAuth"
import { frameSections, useRoleMenuFrame } from "@/hooks/nav/useGatedNavItems"
import { isUserRole, type UserRole } from "@/types/roles"
import { VerticalShell, useVerticalAccess } from "@/verticals/core"
import LumenRequestAccess from "./LumenRequestAccess"

/**
 * Entitlement gate + shell for the Lumen vertical.
 *
 * The entitled path delegates entirely to Core's `VerticalShell` — it owns the
 * chrome, the role nav, and the page-view audit, and re-checks entitlement
 * itself. Nothing about Lumen's chrome is forked. (This deliberately does NOT
 * hand-roll the shared chrome: Core moved verticals off the legacy `AppShell`
 * onto `SidebarScaffold`, and a copy here would have to be re-fixed every time
 * Core's chrome moves again.)
 *
 * The one deliberate difference is the **unentitled** path. Core's
 * `RequireVertical` navigates to `/home`, which is right for a B2B vertical
 * reached from an in-app launcher — but Lumen is B2C, and a consumer who
 * followed a link to Lumen and landed silently on `/home` would reasonably
 * conclude the product doesn't exist. Build plan §7.3 asks for a "not enabled
 * yet / request access" state, and never a paywall.
 *
 * So this component branches before `VerticalShell` renders: unentitled users
 * get `LumenRequestAccess` inside the standard chrome — with their role nav, so
 * they have a way out — and entitled users get Core's shell untouched. Per the
 * vertical rules the patch lives here, not in Core. `useVerticalAccess` remains
 * the single source of entitlement truth, so the `lumen_dev_access` preview
 * override works exactly as it does for every other vertical.
 */
export default function LumenLayout() {
  const { user } = useAuth()
  const role: UserRole = isUserRole(user?.role) ? (user?.role as UserRole) : "user"
  const { hasAccess, isLoading } = useVerticalAccess("lumen")
  // RM-4: the request-access page shows the role's menu frame (own work, My
  // Workspace, Tools, footer), the same as every other page. Called before the
  // early returns so the hook order never depends on access. User and
  // super-admin get null here and keep the flat role list below.
  const frame = useRoleMenuFrame(role)
  // RM-9b (D-2): the user's list is the toggle-aware one Home shows.
  const agentEngineOn = useAgentEngine()
  // O-RM9BW-a: the flat list (user, super-admin) splices in the entitled
  // workspace verticals, the same way useVerticalPageSections and UserLayout
  // do — without it Career & Education Discovery and Careers and Jobs vanished
  // from this page's menu. Framed roles render navSections (their My Workspace
  // comes from the frame, already spliced) and are handed the bare list exactly
  // as before. Called before the early returns so hook order never varies.
  const baseItems = useMemo(() => roleNavItems(role, agentEngineOn), [role, agentEngineOn])
  const workspaceItems = useWorkspaceNavItems(baseItems)

  // Waiting matters: rendering "not enabled" before entitlement resolves would
  // tell entitled users they have no access, on every single load.
  if (isLoading) return <LoadingSpinner />

  if (!hasAccess) {
    const navSections = frameSections(frame) ?? undefined
    // HOME-6: an empty rail while the user's menu switch is loading.
    const navItems = navSections ? baseItems : frame.userMenu === "loading" ? [] : workspaceItems
    return (
      <SidebarScaffold navItems={navItems} navSections={navSections}>
        <LumenRequestAccess />
      </SidebarScaffold>
    )
  }

  return <VerticalShell vertical="lumen" />
}
