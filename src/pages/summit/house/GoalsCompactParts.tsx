/**
 * GS-2 (Goals consolidation): the two pieces of the old Overview page that My
 * goals absorbs under the compact layout (`goals_compact_layout` ON).
 *
 *  - `GoalsCompactProgress` — one slim row: "n of 5 areas explored" and where
 *    to carry on. Reads the SAME session query Overview and Talk it through
 *    read (`useGoalSession`, one `GET /session`, shared cache), so it adds no
 *    request and cannot disagree with them.
 *  - `GoalsBrainLine` — the old brain-map callout, as ONE line, shown only when
 *    its claim is true: the read succeeded, there is at least one goal, and every
 *    goal carries a PRISM alignment. Anything else renders nothing.
 *
 * The failure the progress row is written against (same as `GoalsProgressStrip`):
 * a person who has explored areas must never see what reads as a fresh start. A
 * failed read says it failed; it never shows zero. While loading it renders
 * nothing, because the page above already says it is reading.
 */
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Brain } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { useGoalSession, useSummitCategories } from "@/hooks/summit/useGoalSession";
import { brainClaimHolds } from "@/pages/summit/house/brainClaim";

export function GoalsCompactProgress() {
  const { t } = useTranslation("summitPages");
  const { data: session, isLoading, isError } = useGoalSession();
  const categories = useSummitCategories(session);

  if (isLoading) return null;

  // A failed BACKGROUND refetch keeps the last good read on screen; only a read
  // with nothing to show becomes the error line.
  if (isError && !session) {
    return (
      <p role="alert" className="text-[13.5px] text-[#13294B]/80" data-testid="goals-compact-progress-error">
        {t("progress.error", { defaultValue: "We couldn't read your progress just now. Nothing you've worked through has been lost." })}
      </p>
    );
  }

  if (categories.length === 0) return null;

  const explored = categories.filter((c) => c.status === "explored").length;
  const next = categories.find((c) => c.status !== "explored");
  const line = !next
    ? t("progress.allExplored", { defaultValue: "Every area is explored." })
    : next.status === "active"
      ? t("progress.carryingOn", { defaultValue: "Carrying on with {{label}}.", label: next.label })
      : t("progress.nextUp", { defaultValue: "Next up: {{label}}.", label: next.label });

  return (
    <section
      aria-label={t("progress.ariaLabel", { defaultValue: "Your progress" })}
      className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-border bg-card px-4 py-3 text-sm"
      data-testid="goals-compact-progress"
    >
      <span className="font-semibold text-foreground">
        {t("progress.areasExplored", { defaultValue: "{{explored}} of {{total}} areas explored", explored, total: categories.length })}
      </span>
      {next ? (
        <Link to={ROUTES.MY_GOALS.INTERVIEW} className="font-medium text-primary hover:underline">
          {line}
        </Link>
      ) : (
        <span className="text-muted-foreground">{line}</span>
      )}
    </section>
  );
}

export function GoalsBrainLine() {
  const { t } = useTranslation("summitPages");
  const { data: session, isLoading, isError } = useGoalSession();
  if (!brainClaimHolds(session?.goals ?? [], isLoading, isError)) return null;
  return (
    <p
      className="flex items-center gap-2 text-[13px] text-[#13294B]/80"
      data-testid="goals-brain-line"
    >
      <Brain className="h-3.5 w-3.5 flex-shrink-0 text-[#0E5F6B]" aria-hidden />
      {t("goalsCompact.brainLine", { defaultValue: "Every goal here is aligned to your brain map, with any stretch time-boxed." })}
    </p>
  );
}
