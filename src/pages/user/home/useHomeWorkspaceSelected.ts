import { useHomeWorkspaceLayoutStatus } from "@/hooks/switches/useHomeWorkspaceLayoutEnabled"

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
  // HS-5: the New Home / Today's Home toggle is gone, so the switch alone
  // decides. A "today" choice stored in the browser by the old toggle is
  // deliberately ignored (and not deleted); /home/classic is the way to
  // classic Home.
  return useHomeWorkspaceLayoutStatus() === "on"
}
