/**
 * STUDIO-ACT P4 (PI-5) — "Email invite", the primary invite action for one client.
 *
 * Used on My Clients and on the Studio's unconnected-client cards (practitioner
 * mount only — both hosts are practitioner pages). The host renders it only
 * while `useInviteEmails()` is live, so with the email switch off nothing new
 * appears and "Copy link" stays the only invite action.
 *
 * The send asks first, naming the recipient. The email carries no link secret:
 * the client signs up (or signs in and accepts) with the address it went to.
 * After a send the row says so, and for 24 hours the action reads
 * "Already emailed today" (the server's per-client bound; a repeat answers
 * `already_sent` and mails nothing).
 */
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Check, Loader2, Mail } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useSendInviteEmail } from "@/hooks/practitioner/useClientInvites"
import { inviteErrorMessage } from "@/services/practitioner-invites/clientInvites.service"
import { cn } from "@/lib/utils"

export interface InviteEmailButtonProps {
  clientId: string
  name: string
  /** False when the client has no email address. */
  hasEmail: boolean
  /** A pending or sent email to this client inside the last 24 hours. */
  emailedToday: boolean
  className?: string
}

type LastOutcome = "sent" | "failed" | null

export function InviteEmailButton({ clientId, name, hasEmail, emailedToday, className }: InviteEmailButtonProps) {
  const { t } = useTranslation("practitionerPages")
  const send = useSendInviteEmail()
  const [confirming, setConfirming] = useState(false)
  const [last, setLast] = useState<LastOutcome>(null)

  const already = emailedToday || last === "sent"

  function handleConfirm() {
    setConfirming(false)
    send.mutate(clientId, {
      onSuccess: (res) => {
        if (res.outcome === "failed") {
          setLast("failed")
          toast.error(t("inviteEmail.failed", { name, defaultValue: "The invitation email to {{name}} could not be sent. Please try again." }))
          return
        }
        setLast("sent")
        toast.success(
          res.outcome === "already_sent"
            ? t("inviteEmail.alreadyToast", { name, defaultValue: "{{name}} was already emailed an invitation today." })
            : t("inviteEmail.sentToast", { name, defaultValue: "Invitation emailed to {{name}}." }),
        )
      },
      onError: (err) => {
        setLast("failed")
        toast.error(
          inviteErrorMessage(err) ??
            t("inviteEmail.failed", { name, defaultValue: "The invitation email to {{name}} could not be sent. Please try again." }),
        )
      },
    })
  }

  return (
    // Stop clicks here (the button AND the dialog, which React bubbles through its
    // portal) from reaching a clickable host row, such as My Clients' row link.
    <div className={cn("flex flex-col items-start gap-1", className)} onClick={(e) => e.stopPropagation()}>
      <Button
        type="button"
        size="sm"
        className="min-h-9"
        data-testid="invite-email-button"
        disabled={!hasEmail || already || send.isPending}
        title={hasEmail ? undefined : t("clients.inviteNeedsEmail", { defaultValue: "Add an email address to invite this client" })}
        aria-label={
          already
            ? t("inviteEmail.alreadyAria", { name, defaultValue: "{{name}} was already emailed today" })
            : t("inviteEmail.aria", { name, defaultValue: "Email an invitation to {{name}}" })
        }
        onClick={() => setConfirming(true)}
      >
        {send.isPending ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
        ) : already ? (
          <Check className="mr-1.5 h-4 w-4" aria-hidden="true" />
        ) : (
          <Mail className="mr-1.5 h-4 w-4" aria-hidden="true" />
        )}
        {already
          ? t("inviteEmail.already", { defaultValue: "Already emailed today" })
          : t("inviteEmail.button", { defaultValue: "Email invite" })}
      </Button>
      {last === "sent" ? (
        <span role="status" className="text-[11px] text-[#065F46]" data-testid="invite-email-sent">
          {t("inviteEmail.sent", { defaultValue: "Invitation emailed" })}
        </span>
      ) : last === "failed" ? (
        <span role="alert" className="text-[11px] text-[#dc2626]" data-testid="invite-email-failed">
          {t("inviteEmail.failedShort", { defaultValue: "Email not sent. Try again." })}
        </span>
      ) : null}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("inviteEmail.confirmTitle", { name, defaultValue: "Email an invitation to {{name}}?" })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("inviteEmail.confirmBody", {
                name,
                defaultValue:
                  "{{name}} will get one email from you via InspiresGenius, with replies coming to you. It has no private link: they sign up, or sign in and accept, with the address you have on file. You can email each client once a day.",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("inviteEmail.cancel", { defaultValue: "Cancel" })}</AlertDialogCancel>
            <AlertDialogAction data-testid="invite-email-confirm" onClick={handleConfirm}>
              {t("inviteEmail.confirm", { defaultValue: "Send email" })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default InviteEmailButton
