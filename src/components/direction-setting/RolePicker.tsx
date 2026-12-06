import { useId } from "react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

export interface RolePickerRole {
  id: string
  label: string
}

export interface RolePickerProps {
  roles: readonly RolePickerRole[]
  /** The selected role's id. */
  value: string
  onChange: (id: string) => void
  /** Visible question, e.g. "Which role are you preparing for?". */
  label: string
  className?: string
}

/**
 * DS-1 — one compact role selector, in place of one pill per role.
 *
 * Shared so the pages that choose a role cannot drift in behaviour. It renders
 * NOTHING for fewer than two roles: a person with one match is not asked to
 * choose, exactly as the pills behaved. The visible question labels the control
 * (`aria-labelledby`), so a screen reader hears the question and the selected
 * role, as it did for the pills' heading plus `aria-pressed`.
 *
 * Presentation only: selecting calls `onChange`; whatever the page does on a
 * change (reset a generated guide, set a target) stays in the page.
 */
export function RolePicker({ roles, value, onChange, label, className }: RolePickerProps) {
  const labelId = useId()
  if (roles.length < 2) return null
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5", className)} data-testid="role-picker">
      <span id={labelId} className="text-sm font-medium">
        {label}
      </span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger size="sm" aria-labelledby={labelId} className="min-w-[14rem] max-w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {roles.map((r) => (
            <SelectItem key={r.id} value={r.id}>
              {r.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
