import type { ReactElement } from "react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { setHomeChoice, type HomeChoice } from "@/pages/user/home/homeChoice"

/**
 * HOME-9 (Dec 2026 Home Workspace) — the two-way control at the top of Home:
 * "New Home" / "Today's Home".
 *
 * Mounted ONLY where `home_workspace_layout` is on: inside `HomeWorkspace`
 * (which is only selected when it is) and in `HomeV2Today` when the caller
 * passes `showToggle`. With the switch off neither renders it, so nobody's
 * page changes. It is a pure control — it writes the per-browser choice and the
 * page and the sidebar follow through `useHomeChoice`.
 */
export function HomeVersionToggle({ current }: { current: HomeChoice }): ReactElement {
  const { t } = useTranslation("accountUi")
  const options: { value: HomeChoice; label: string }[] = [
    { value: "new", label: t("homeVersionToggle.newHome", { defaultValue: "New Home" }) },
    { value: "today", label: t("homeVersionToggle.todayHome", { defaultValue: "Today's Home" }) },
  ]
  return (
    <div className="flex justify-end">
      <div
        role="group"
        aria-label={t("homeVersionToggle.ariaLabel", { defaultValue: "Choose which Home to show" })}
        data-testid="home-version-toggle"
        className="inline-flex rounded-full border border-slate-200 bg-white p-0.5 text-xs"
      >
        {options.map(({ value, label }) => {
          const active = value === current
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              data-testid={`home-version-toggle-${value}`}
              onClick={() => setHomeChoice(value)}
              className={cn(
                "rounded-full px-3 py-1 font-medium transition-colors",
                active ? "bg-teal-600 text-white" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
