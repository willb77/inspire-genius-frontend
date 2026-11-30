import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Loader2, UserPlus } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useAcceptInviteForMe, useInvitesForMe } from "@/hooks/practitioner/useClientInvites"
import { inviteErrorMessage } from "@/services/practitioner-invites/clientInvites.service"

/**
 * STUDIO-ACT P4 (PI-5) — "Practitioner invitations", the visible accept step for
 * someone who ALREADY had an account when a practitioner emailed them.
 *
 * The invite email carries no link secret. A new account is connected at
 * sign-up by its verified email; an existing one sees the invitation here and
 * presses Accept, which links it by the same verified-email match. Nothing is
 * linked without that press.
 *
 * Renders nothing while the server says the feature is off, while loading, on a
 * failed read, or when there is nothing to accept — so for almost every account
 * Settings is unchanged.
 */
export default function PractitionerInvitationsCard() {
  const { t } = useTranslation("accountUi")
  const q = useInvitesForMe()
  const accept = useAcceptInviteForMe()

  const invites = q.data?.enabled ? q.data.invites : []
  if (invites.length === 0) return null

  function handleAccept(id: string) {
    accept.mutate(id, {
      onSuccess: (res) =>
        toast.success(
          t("practitionerInvitationsCard.accepted", {
            name: res.practitionerName,
            defaultValue: "You are now connected to {{name}}.",
          }),
        ),
      onError: (err) =>
        toast.error(
          inviteErrorMessage(err) ??
            t("practitionerInvitationsCard.failed", {
              defaultValue: "That invitation could not be accepted. It may have expired or already been used.",
            }),
        ),
    })
  }

  return (
    <Card className="shadow-sm" data-testid="practitioner-invitations-card">
      <CardHeader className="text-left">
        <CardTitle className="flex items-center gap-2 text-lg font-semibold">
          <UserPlus className="h-5 w-5" aria-hidden />
          {t("practitionerInvitationsCard.title", { defaultValue: "Practitioner invitations" })}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("practitionerInvitationsCard.body", {
            defaultValue:
              "A practitioner invited you by email. Accept to connect your account to theirs. They see only what you choose to share.",
          })}
        </p>
      </CardHeader>
      <CardContent className="space-y-2 text-left">
        {invites.map((inv) => (
          <div
            key={inv.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
            data-testid="practitioner-invitation"
          >
            <span className="text-sm">
              {t("practitionerInvitationsCard.invitedYou", {
                name: inv.practitionerName,
                defaultValue: "{{name}} invited you to work with them",
              })}
            </span>
            <Button
              type="button"
              size="sm"
              disabled={accept.isPending}
              aria-label={t("practitionerInvitationsCard.acceptAria", {
                name: inv.practitionerName,
                defaultValue: "Accept the invitation from {{name}}",
              })}
              onClick={() => handleAccept(inv.id)}
            >
              {accept.isPending && accept.variables === inv.id ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              ) : null}
              {t("practitionerInvitationsCard.accept", { defaultValue: "Accept" })}
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
