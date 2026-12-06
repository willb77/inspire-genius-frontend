import { Compass, Eye, Flag, Layers, MessageCircle } from "lucide-react"
import { ROUTES } from "@/constants/routes"

/**
 * Goals Studio's house-style pill row (goals, S2b) — the five sections in order.
 *
 * ONE list for two readers (HOME-9, 2026-12-05): `GoalsStudioLayout` paints it
 * as the page's pill row (translated labels and live-session badges added
 * there), and the `user` workspace menu
 * lists it as the sub-links under My Goals (`getUserWorkspaceNavItems`), so the
 * menu cannot drift from the pills. `label` is the English default.
 */
export type GoalsStudioPill = {
  to: string
  label: string
  icon: typeof Compass
  end?: boolean
}

/**
 * GS-1: the compact pill row — three sections. Overview folds into My goals and
 * Discovery into Talk it through (their paths redirect, see `goalsHouseRoutes`).
 * Used ONLY while the `goals_compact_layout` server switch is on for the caller;
 * with it off every reader still gets `GOALS_STUDIO_HOUSE_PILLS`, unchanged.
 */
export const GOALS_STUDIO_COMPACT_PILLS: readonly GoalsStudioPill[] = [
  { to: ROUTES.MY_GOALS.BASE, label: "My goals", icon: Flag, end: true },
  { to: ROUTES.MY_GOALS.INTERVIEW, label: "Talk it through", icon: MessageCircle },
  { to: ROUTES.MY_GOALS.SHARING, label: "Who can see them", icon: Eye },
]

export const GOALS_STUDIO_HOUSE_PILLS: readonly GoalsStudioPill[] = [
  { to: ROUTES.MY_GOALS.BASE, label: "My goals", icon: Flag, end: true },
  { to: ROUTES.MY_GOALS.INTERVIEW, label: "Talk it through", icon: MessageCircle },
  { to: ROUTES.MY_GOALS.OVERVIEW, label: "Overview", icon: Compass },
  { to: ROUTES.MY_GOALS.DISCOVERY, label: "Discovery", icon: Layers },
  { to: ROUTES.MY_GOALS.SHARING, label: "Who can see them", icon: Eye },
]
