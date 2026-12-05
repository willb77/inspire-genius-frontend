import { useHomeWorkspaceLayoutStatus } from "@/hooks/switches/useHomeWorkspaceLayoutEnabled"
import { useHomeChoice } from "@/pages/user/home/homeChoice"

/**
 * HOME-5 (Dec 2026 Home Workspace) — which Home a caller gets.
 *
 * The Workspace layout (`HomeWorkspace`, the self-scoped Client Development
 * Studio look) when the `home_workspace_layout` switch has SETTLED on "on" for
 * the caller (tier-wide or the caller's org). Loading, an error and "off" all
 * render today's Home, so with the switch off nobody's page changes in any
 * frame. The cost is a one-time swap on a switch-on tier while the (cached,
 * five minute) answer is in flight.
 *
 * Every role that lands on `/home` (HOME-7, owner 2026-12-05: "turn on the new
 * home page on dev for all users"). Until then it was role `user` only. The
 * left MENU is still role-gated (`useUserMenu`): other roles keep their own
 * menus; only the Home page body changes for them.
 *
 * The HOME-1 profile pills moved under the same gate: they now live inside
 * `HomeWorkspace`, so today's Home renders exactly as it did before HOME-1 for
 * everyone it serves.
 */
export function useHomeWorkspaceSelected(): boolean {
  // HOME-9: the switch OFFERS the Workspace layout; the person may still choose
  // today's Home (per browser). The choice only ever narrows what the switch
  // allows — it cannot turn the layout on where the switch is off.
  const status = useHomeWorkspaceLayoutStatus()
  const choice = useHomeChoice()
  return status === "on" && choice !== "today"
}
