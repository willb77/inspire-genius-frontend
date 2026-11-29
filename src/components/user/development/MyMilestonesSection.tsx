/**
 * Milestones — the person's own roadmap, grouped by horizon.
 *
 * **Read-only unless the server says otherwise.** A milestone is written by a
 * coach in the Team Development Studio; the person can only move one on, and
 * only while the server's `between_session_tasks` switch reads on (G-1): a
 * "Start" / "Mark done" control per row, status only, backed by
 * `PATCH /v1/growth/me/milestones/{id}`. With the switch off, a 404 or a failed
 * switch read, no control is drawn at all: a button that cannot save is the
 * failure mode this lane has hit before (a `toast.success` with no mutation
 * behind it). A failed write is rendered with `role="alert"`; the row keeps the
 * status the server holds. The empty state says who can put a milestone here.
 *
 * Grouping uses `MILESTONE_HORIZON_ORDER` rather than the array order the
 * server happens to return, and a horizon with nothing in it is not rendered —
 * five empty lanes read as five things going wrong.
 */
import { Flag } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  MILESTONE_HORIZON_LABEL,
  MILESTONE_HORIZON_ORDER,
  MILESTONE_STATUS_LABEL,
} from "@/constants/development"
import apiErrorMessage from "@/lib/apiErrorMessage"
import { useMyMilestones, useUpdateMyMilestoneStatus } from "@/hooks/me/useMyDevelopment"
import { useBetweenSessionTasksEnabled } from "@/hooks/switches/useBetweenSessionTasksEnabled"
import { Button } from "@/components/ui/button"
import type { Milestone } from "@/types/development"
import SelfSection from "./SelfSection"
import { useTranslation } from "react-i18next"

function MilestoneRow({
  milestone,
  onMove,
  pending,
}: {
  milestone: Milestone
  /** Present only while the switch is on: the row then offers its controls. */
  onMove?: (status: "in_progress" | "done") => void
  pending?: boolean
}) {
  const { t } = useTranslation("studioUi")
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{milestone.title}</p>
        {milestone.status === "blocked" && milestone.blockedReason && (
          // Surfaced rather than reduced to the badge: "Blocked" without the
          // reason tells the person nothing they can do next.
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("user.developmentMyMilestonesSection.blocked", { defaultValue: "Blocked: {{blockedReason}}", blockedReason: milestone.blockedReason })}
          </p>
        )}
        {milestone.dueDate && (
          <p className="mt-0.5 text-xs text-muted-foreground">{t("user.developmentMyMilestonesSection.due", { defaultValue: "Due {{dueDate}}", dueDate: milestone.dueDate })}</p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={milestone.status === "done" ? "secondary" : "outline"}>
          {MILESTONE_STATUS_LABEL[milestone.status]}
        </Badge>
        {onMove && milestone.status === "planned" ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => onMove("in_progress")}>
            {t("user.developmentMyMilestonesSection.start", { defaultValue: "Start" })}
          </Button>
        ) : null}
        {onMove && milestone.status !== "done" ? (
          <Button size="sm" disabled={pending} onClick={() => onMove("done")}>
            {t("user.developmentMyMilestonesSection.markDone", { defaultValue: "Mark done" })}
          </Button>
        ) : null}
      </div>
    </li>
  )
}

export default function MyMilestonesSection() {
  const { t } = useTranslation("studioUi")
  const milestones = useMyMilestones()
  const rows = milestones.data ?? []
  const tasksOn = useBetweenSessionTasksEnabled()
  const move = useUpdateMyMilestoneStatus()

  return (
    <SelfSection
      id="my-milestones"
      title={t("user.developmentMyMilestonesSection.milestones", { defaultValue: "Milestones" })}
      icon={Flag}
      lead="Your roadmap — the checkpoints on the way to your goals, in the order they come."
      isLoading={milestones.isLoading}
      isError={milestones.isError}
      errorMessage={
        milestones.isError
          ? apiErrorMessage(milestones.error, "Please try again in a moment.")
          : undefined
      }
      onRetry={() => void milestones.refetch()}
      isEmpty={!milestones.isError && rows.length === 0}
      emptyHeadline="No milestones on your roadmap yet."
      emptyBody="Milestones are set with your coach, against one of your goals, in the Team Development Studio — there is no way to add one from this page. Ask for one in your next growth conversation and it will appear here."
    >
      <div className="space-y-4">
        {move.isError ? (
          <p
            role="alert"
            className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900"
          >
            {apiErrorMessage(
              move.error,
              "That didn't save. Nothing changed — try again in a moment.",
            )}
          </p>
        ) : null}
        {MILESTONE_HORIZON_ORDER.map((horizon) => {
          const inLane = rows
            .filter((m) => m.horizon === horizon)
            .sort((a, b) => a.sequence - b.sequence)
          if (inLane.length === 0) return null
          return (
            <div key={horizon} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {MILESTONE_HORIZON_LABEL[horizon]}
              </p>
              <ul className="space-y-2">
                {inLane.map((m) => (
                  <MilestoneRow
                    key={m.milestoneId}
                    milestone={m}
                    pending={move.isPending}
                    onMove={
                      tasksOn
                        ? (status) => move.mutate({ milestoneId: m.milestoneId, status })
                        : undefined
                    }
                  />
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </SelfSection>
  )
}
