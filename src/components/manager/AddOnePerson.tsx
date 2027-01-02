import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useInviteOnePerson, inviteErrorMessage } from "@/hooks/manager/useInviteOnePerson"

const schema = z.object({
  first_name: z.string().trim().min(1, "First name is required"),
  last_name: z.string().trim().min(1, "Last name is required"),
  email: z.string().trim().email("Enter a valid email address"),
})
type FormValues = z.infer<typeof schema>

interface AddOnePersonProps {
  /** The manager's own email: the new person is put on their roster. */
  managerEmail?: string
}

/**
 * Add a single person to the manager's team. Role and organisation are not
 * fields: the server forces `user` and the manager's own organisation, so there
 * is nothing here to get wrong and nothing for a crafted request to widen.
 */
export function AddOnePerson({ managerEmail }: AddOnePersonProps) {
  const invite = useInviteOnePerson()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const onSubmit = handleSubmit((values) => {
    invite.mutate(
      { ...values, role: "user", manager_email: managerEmail || undefined },
      { onSuccess: () => reset() },
    )
  })

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-md border border-border p-4" noValidate>
      <div className="flex items-center gap-2 text-sm font-medium">
        <UserPlus className="h-4 w-4" aria-hidden />
        Add one person
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="add-one-first">First name</Label>
          <Input id="add-one-first" {...register("first_name")} aria-invalid={!!errors.first_name} />
          {errors.first_name && <p className="text-xs text-destructive">{errors.first_name.message}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="add-one-last">Last name</Label>
          <Input id="add-one-last" {...register("last_name")} aria-invalid={!!errors.last_name} />
          {errors.last_name && <p className="text-xs text-destructive">{errors.last_name.message}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="add-one-email">Email</Label>
          <Input id="add-one-email" type="email" {...register("email")} aria-invalid={!!errors.email} />
          {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
        </div>
      </div>
      {invite.error && (
        <p role="alert" className="text-sm text-destructive">
          {inviteErrorMessage(invite.error)}
        </p>
      )}
      <Button type="submit" size="sm" disabled={invite.isPending}>
        {invite.isPending ? "Sending…" : "Send invitation"}
      </Button>
    </form>
  )
}
