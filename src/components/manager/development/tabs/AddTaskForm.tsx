/**
 * "Add task" — a between-session task for a client (G-1).
 *
 * A task is a roadmap milestone with a due date, optionally under one of the
 * client's goals. The parent draws this ONLY when the server's
 * `between_session_tasks` switch reads on, and never when the roadmap is not
 * shared with the viewer.
 *
 * A failure is rendered (`role="alert"`), never only toasted: the server
 * refuses a create it would not let the coach read back (no `development`
 * grant), and that must not look like a task that quietly went missing.
 */
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { ListPlus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { apiErrorMessage } from "@/lib/apiErrorMessage"
import { useCreateTask } from "@/hooks/manager/development/useMilestones"
import type { SummitGoal } from "@/types/development"
import { horizonForDueDate } from "./taskHorizon"
import { useDevSkin } from "../skin"
import { useTranslation } from "react-i18next"

const NO_GOAL = "none"

const taskSchema = z.object({
  title: z.string().trim().min(1, "Give the task a title").max(200, "Keep the title under 200 characters"),
  goalId: z.string(),
  dueDate: z
    .string()
    .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Enter a valid date"),
})
type TaskForm = z.infer<typeof taskSchema>

const TASK_ERROR = "That task didn't save. Nothing was added — try again in a moment."

export function AddTaskForm({
  memberId,
  memberName,
  goals,
}: {
  memberId: string
  memberName?: string
  goals: SummitGoal[]
}) {
  const { t } = useTranslation("managerPages")
  const sk = useDevSkin()
  const create = useCreateTask(memberId)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TaskForm>({
    resolver: zodResolver(taskSchema),
    defaultValues: { title: "", goalId: NO_GOAL, dueDate: "" },
  })

  async function onSubmit(data: TaskForm) {
    try {
      await create.mutateAsync({
        title: data.title,
        horizon: horizonForDueDate(data.dueDate),
        ...(data.goalId !== NO_GOAL ? { goalId: data.goalId } : {}),
        ...(data.dueDate ? { dueDate: new Date(`${data.dueDate}T00:00:00Z`).toISOString() } : {}),
      })
      const who = memberName ?? t("addTaskForm.theClient", { defaultValue: "the client" })
      toast.success(t("addTaskForm.taskAdded", { defaultValue: "Task added for {{who}}.", who }))
      reset()
    } catch {
      // The failure is rendered below from `create.error`.
    }
  }

  return (
    <Card data-testid="add-task-form">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <ListPlus className="h-4 w-4" aria-hidden="true" />
          {t("addTaskForm.addTask", { defaultValue: "Add task" })}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="space-y-3"
          aria-label={t("addTaskForm.addTask", { defaultValue: "Add task" })}
          onSubmit={handleSubmit(onSubmit)}
        >
          <div className="space-y-1">
            <label className={cn("text-xs font-medium", sk.text600)} htmlFor="task-title">
              {t("addTaskForm.task", { defaultValue: "Task" })}
            </label>
            <Input id="task-title" className="text-sm" {...register("title")} />
            {errors.title ? (
              <p className="text-xs text-red-600">{errors.title.message}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label className={cn("text-xs font-medium", sk.text600)} htmlFor="task-goal">
                {t("addTaskForm.goal", { defaultValue: "Goal" })}
              </label>
              <select
                id="task-goal"
                className={cn("block rounded-md border px-2 py-1.5 text-xs", sk.border200, sk.text700)}
                {...register("goalId")}
              >
                <option value={NO_GOAL}>
                  {t("addTaskForm.noParticularGoal", { defaultValue: "No particular goal" })}
                </option>
                {goals.map((g) => (
                  <option key={g.goalId} value={g.goalId}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className={cn("text-xs font-medium", sk.text600)} htmlFor="task-due">
                {t("addTaskForm.dueDate", { defaultValue: "Due date" })}
              </label>
              <Input id="task-due" type="date" className="h-8 text-xs" {...register("dueDate")} />
              {errors.dueDate ? (
                <p className="text-xs text-red-600">{errors.dueDate.message}</p>
              ) : null}
            </div>
            <Button type="submit" size="sm" disabled={create.isPending}>
              {create.isPending
                ? t("addTaskForm.adding", { defaultValue: "Adding…" })
                : t("addTaskForm.addTask", { defaultValue: "Add task" })}
            </Button>
          </div>
        </form>
        {create.isError ? (
          <p
            role="alert"
            className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900"
          >
            {apiErrorMessage(create.error, TASK_ERROR)}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
