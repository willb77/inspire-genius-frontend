/**
 * Goals Studio — the person's own goals surface, inside the platform chrome.
 *
 * Replaces the standalone "Summit" layout (its own dark sidebar, hex colours,
 * a "Goal Setting" pill and a "Back to Home" button) on 2026-09-04 (request:
 * "renamed to Goals Studio … the look and feel as the rest of the IG
 * platform"). The pages render inside the same shell every other studio uses,
 * under a studio header and a pill row for the six sections (Coaches was removed
 * 2026-11-19; its route redirects to My Goals). The Summit
 * agent and its routes are unchanged — only the surface is renamed and
 * re-chromed.
 *
 * Reached at /my/goals/* behind ProtectedRoute and open to every role, so the
 * chrome is chosen by the signed-in role rather than fixed to one layout: a
 * manager keeps the manager menu (with "Goals Studio" lit under Tools), a user
 * keeps My Workspace.
 */
import { Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Compass, Layers, Flag, Mic, Share2, Clock, Target } from "lucide-react";
import { GOALS_STUDIO_COMPACT_PILLS, GOALS_STUDIO_HOUSE_PILLS, type GoalsStudioPill } from "@/constants/goals-studio-nav";
import { useGoalsCompactLayoutEnabled } from "@/hooks/switches/useGoalsCompactLayoutEnabled";
import { cn } from "@/lib/utils";
import { ROUTES } from "@/constants/routes";
import UserLayout from "@/layouts/UserLayout";
import { useGoalSession, useSummitCategories } from "@/hooks/summit/useGoalSession";
import { isHouseStyleOn } from "@/lib/house/areaSwitch";
import { compactGoalsRedirectFor, houseGoalsRedirectFor } from "@/pages/summit/house/goalsHouseRoutes";
import JourneyLink from "@/pages/summit/components/JourneyLink";

type Section = { to: string; label: string; icon: typeof Compass; badge?: string; end?: boolean };

/**
 * Badges are derived from the live session, not fixed.
 *
 * They previously read "3/5", "4" and "6" for everybody — numbers belonging to
 * the wireframe's fictional user. A count you have not earned is worse than no
 * count: it tells a person who has done nothing that they are most of the way
 * through, and it never moves when they do the work.
 */
function sections(explored: number, total: number, goals: number, t: TFunction): Section[] {
  return [
    {
      to: ROUTES.MY_GOALS.BASE,
      label: t("layout.nav.myGoals", { defaultValue: "My Goals" }),
      icon: Flag,
      end: true,
      badge: goals > 0 ? String(goals) : undefined,
    },
    { to: ROUTES.MY_GOALS.INTERVIEW, label: t("layout.nav.interview", { defaultValue: "Interview" }), icon: Mic },
    { to: ROUTES.MY_GOALS.SHARING, label: t("layout.nav.sharing", { defaultValue: "Sharing" }), icon: Share2 },
    { to: ROUTES.MY_GOALS.OVERVIEW, label: t("layout.nav.overview", { defaultValue: "Overview" }), icon: Compass },
    {
      to: ROUTES.MY_GOALS.DISCOVERY,
      label: t("layout.nav.discovery", { defaultValue: "Discovery" }),
      icon: Layers,
      badge: total ? `${explored}/${total}` : undefined,
    },
    // PRISM lens, Progress and Documents used to be three pages of sample
    // data. They are one honest page now (Goals offering, Phase 3).
    { to: ROUTES.MY_GOALS.COMING_SOON, label: t("layout.nav.comingSoon", { defaultValue: "Coming soon" }), icon: Clock },
  ];
}

/**
 * House style (goals, S2b): the seven sections as five pills. Coaches and Coming
 * soon go; Overview and Discovery stay (restored 2026-11-27). Badges keep the same live-session
 * rule as above. Display only — the routes all stay registered.
 */
function houseSections(
  explored: number,
  total: number,
  goals: number,
  t: TFunction,
  pills: readonly GoalsStudioPill[] = GOALS_STUDIO_HOUSE_PILLS,
): Section[] {
  // The pill list itself is shared with the user workspace menu (HOME-9), so the
  // menu's My Goals sub-links cannot drift from these pills; badges stay here.
  const progress = total ? `${explored}/${total}` : undefined;
  const badgeFor: Record<string, string | undefined> = {
    [ROUTES.MY_GOALS.BASE]: goals > 0 ? String(goals) : undefined,
    [ROUTES.MY_GOALS.INTERVIEW]: progress,
    [ROUTES.MY_GOALS.DISCOVERY]: progress,
  };
  // Literal keys (summitPagesI18n forbids built ones); the shared list's
  // English label is the fallback for a route this map does not name.
  const labelFor: Record<string, string> = {
    [ROUTES.MY_GOALS.BASE]: t("layout.nav.houseMyGoals", { defaultValue: "My goals" }),
    [ROUTES.MY_GOALS.INTERVIEW]: t("layout.nav.houseTalk", { defaultValue: "Talk it through" }),
    [ROUTES.MY_GOALS.OVERVIEW]: t("layout.nav.overview", { defaultValue: "Overview" }),
    [ROUTES.MY_GOALS.DISCOVERY]: t("layout.nav.discovery", { defaultValue: "Discovery" }),
    [ROUTES.MY_GOALS.SHARING]: t("layout.nav.houseWho", { defaultValue: "Who can see them" }),
  };
  return pills.map((pill) => ({
    to: pill.to,
    label: labelFor[pill.to] ?? pill.label,
    icon: pill.icon,
    ...(pill.end ? { end: true } : {}),
    badge: badgeFor[pill.to],
  }));
}

export default function GoalsStudioLayout() {
  const { t } = useTranslation("summitPages");
  const { data: session } = useGoalSession();
  const categories = useSummitCategories(session);

  const { pathname } = useLocation();

  const explored = categories.filter((c) => c.status === "explored").length;
  // House style (goals, S2b), read at render time. OFF: today's seven pills
  // and every section renders where it is.
  const house = isHouseStyleOn("goals");
  // GS-1: the compact layout, ONLY when the `goals_compact_layout` server switch
  // says on for this caller. Loading, an error, a 404 (a tier whose engine lacks
  // the route) and off all read false, so everything below is today's shell.
  const compact = useGoalsCompactLayoutEnabled();
  const SECTIONS = compact
    ? houseSections(explored, categories.length, session?.goals?.length ?? 0, t, GOALS_STUDIO_COMPACT_PILLS)
    : (house ? houseSections : sections)(explored, categories.length, session?.goals?.length ?? 0, t);

  const redirectTo = compact ? compactGoalsRedirectFor(pathname) : house ? houseGoalsRedirectFor(pathname) : null;
  if (redirectTo) return <Navigate to={redirectTo} replace />;

  return (
    // The signed-in role's own chrome: UserLayout resolves it (RM-1/RM-2) — a
    // manager, company admin, practitioner or distributor gets their own menu,
    // a super-admin the super-admin menu, a user the user menu. This page chose
    // it itself until RM-9a (CSA docs/analysis/2026-11-26-rm-9-csa.md, monorepo).
    <UserLayout>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6" data-testid="goals-studio">
        <header className="mb-5 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Target className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">{t("layout.title", { defaultValue: "Goals Studio" })}</h1>
            <p className="text-sm text-muted-foreground">
              {t("layout.sub", { defaultValue: "Your goals, the conversation that surfaces them, and who gets to see them." })}
            </p>
          </div>
          {/* Direction Setting merge (B1): shown only to people who hold the journey.
              GS-1: gone from Goals Studio under the compact layout (My journey stays in
              the left menu and on Home). */}
          {!compact && <JourneyLink />}
        </header>

        <nav aria-label={t("layout.navLabel", { defaultValue: "Goals Studio sections" })} className="mb-6 flex flex-wrap gap-1.5">
          {SECTIONS.map((s) => (
            <NavLink
              key={s.to}
              to={s.to}
              end={s.end}
              className={({ isActive }) =>
                cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors",
                  isActive
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-border bg-card text-muted-foreground hover:border-primary/50",
                )
              }
            >
              <s.icon className="h-4 w-4" aria-hidden />
              {s.label}
              {s.badge && (
                <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                  {s.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* The interview used to live in a rail on the right of every page.
            It is its own page (Interview above): the voice-first panel needs
            the width, and goal-setting stays usable on a phone. */}
        <Outlet />
      </div>
    </UserLayout>
  );
}
