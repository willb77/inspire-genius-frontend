import { useAuth } from "@/context/useAuth"
import { ROLES } from "@/constants/routes"
import { useHomeWorkspaceLayoutStatus } from "@/hooks/switches/useHomeWorkspaceLayoutEnabled"

/**
 * HOME-5 (Dec 2026 Home Workspace) — which Home a caller gets.
 *
 * The Workspace layout (`HomeWorkspace`, the self-scoped Client Development
 * Studio look) only when BOTH hold:
 *   - the caller's role is exactly `user`. The `home_workspace_layout` switch is
 *     evaluated per caller (tier-wide or the caller's org) and knows nothing
 *     about role, while `/home` is also where a super-admin lands; this keeps
 *     every other role on today's Home whatever the switch says;
 *   - the switch has SETTLED on "on". Loading, an error and "off" all render
 *     today's Home, so with the switch off nobody's page changes in any frame.
 *     The cost is a one-time swap on a switch-on tier while the (cached, five
 *     minute) answer is in flight.
 *
 * The HOME-1 profile pills moved under the same gate: they now live inside
 * `HomeWorkspace`, so today's Home renders exactly as it did before HOME-1 for
 * everyone it serves.
 */
export function useHomeWorkspaceSelected(): boolean {
  const { user } = useAuth()
  const status = useHomeWorkspaceLayoutStatus()
  const isUser = (user?.role ?? "").toLowerCase() === ROLES.USER
  return isUser && status === "on"
}
