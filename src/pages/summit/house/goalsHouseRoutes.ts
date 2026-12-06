/**
 * House style, goals area (S2b) — which of the seven Goals Studio sections
 * survive as the three house-style pills, and where the other four go.
 *
 * Display only. Every route stays registered; with the `goals` switch OFF
 * nothing here is consulted and all seven sections render as today. With it
 * ON the layout shows three pills and sends the four folded paths on:
 *   - Coaches and Coming soon go, so they land on My goals.
 * Overview and Discovery were folded into the interview here until 2026-11-27,
 * when they were restored as pills (Discovery carries "Your why" and the
 * per-area summaries, which the interview does not show).
 */
import { ROUTES } from "@/constants/routes";

export const HOUSE_GOALS_REDIRECTS: Readonly<Record<string, string>> = {
  [ROUTES.MY_GOALS.COACHES]: ROUTES.MY_GOALS.BASE,
  [ROUTES.MY_GOALS.COMING_SOON]: ROUTES.MY_GOALS.BASE,
};

/** Where a folded section's path goes with the switch on, or null to stay. */
export function houseGoalsRedirectFor(pathname: string): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return HOUSE_GOALS_REDIRECTS[path] ?? null;
}

/**
 * GS-1: where the compact layout (`goals_compact_layout` ON) sends the folded
 * sections. Overview lands on My goals; Discovery on Talk it through, where its
 * progress now lives. Coaches and Coming soon go as in house style. Consulted
 * ONLY with the switch on: switch off (or a tier without the route) means no
 * redirect from Overview or Discovery, as today.
 */
export const COMPACT_GOALS_REDIRECTS: Readonly<Record<string, string>> = {
  ...HOUSE_GOALS_REDIRECTS,
  [ROUTES.MY_GOALS.OVERVIEW]: ROUTES.MY_GOALS.BASE,
  [ROUTES.MY_GOALS.DISCOVERY]: ROUTES.MY_GOALS.INTERVIEW,
};

export function compactGoalsRedirectFor(pathname: string): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return COMPACT_GOALS_REDIRECTS[path] ?? null;
}
