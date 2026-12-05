import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"
import { getUserWorkspaceNavItems } from "@/constants/navigation"
import { useGoalsCompactLayoutStatus } from "@/hooks/switches/useGoalsCompactLayoutEnabled"
import { useHomeWorkspaceLayoutStatus } from "@/hooks/switches/useHomeWorkspaceLayoutEnabled"
import { useHomeChoice } from "@/pages/user/home/homeChoice"

/**
 * HOME-6 (Dec 2026 Home Workspace) — which menu the `user` role gets.
 *
 * - `classic`: today's menu ({@link getUserNavItems} + workspace verticals).
 *   Every role other than `user` is always `classic`, and no switch request is
 *   sent for it (the switch is per caller, not per role, so the role gate has to
 *   live here).
 * - `workspace`: `home_workspace_layout` is ON for this user — the three-row
 *   menu ({@link userWorkspaceMenuItems}) with Settings / Help & Support
 *   pinned in the footer, and NO workspace-vertical splice.
 * - `loading`: the switch read has not settled. Callers render an empty rail —
 *   never the classic menu as a placeholder, so it cannot flash in and out.
 *
 * An error or a 404 reads `classic` (fail closed to today's menu).
 */
export type UserMenuMode = "classic" | "workspace" | "loading"

export function useUserMenuMode(role: string | null | undefined): UserMenuMode {
  const isUser = role === "user"
  const status = useHomeWorkspaceLayoutStatus(isUser)
  // HOME-9: choosing today's Home on the page also gives today's menu, so the
  // page and the sidebar never disagree. Per browser; see `homeChoice.ts`.
  const choice = useHomeChoice()
  if (!isUser) return "classic"
  if (status === "loading") return "loading"
  return status === "on" && choice !== "today" ? "workspace" : "classic"
}

let workspaceMenu: NavItemDef[] | null = null
let compactWorkspaceMenu: NavItemDef[] | null = null

/**
 * The workspace menu, built once and cached so memo identities stay stable.
 * Lazy rather than a module constant so nothing runs at import time: it is
 * only ever read in `workspace` mode.
 */
export function userWorkspaceMenuItems(compactGoals = false): NavItemDef[] {
  if (compactGoals) {
    compactWorkspaceMenu ??= getUserWorkspaceNavItems(true)
    return compactWorkspaceMenu
  }
  workspaceMenu ??= getUserWorkspaceNavItems()
  return workspaceMenu
}

/**
 * GS-1: the workspace menu, with My Goals' sub-links following the
 * `goals_compact_layout` switch. `active` is false outside `workspace` mode, so
 * no request is sent for a role that never shows this menu; off, loading, an
 * error or a 404 all give today's list.
 */
export function useUserWorkspaceMenu(active: boolean): NavItemDef[] {
  const compact = useGoalsCompactLayoutStatus(active) === "on"
  // Inactive: nothing is built, so a classic-mode render never touches the
  // workspace menu (it stays lazy, as it was before this hook).
  return active ? userWorkspaceMenuItems(compact) : EMPTY_MENU
}

/** The empty rail shown while the switch is loading (stable identity). */
export const EMPTY_MENU: NavItemDef[] = []
