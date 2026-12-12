/**
 * Bulk "Email invite to selected" — confirm, send one client at a time, then
 * list every outcome. Rendered by My Clients only while `useInviteEmails()` is
 * live, the same gate as the single-client button.
 */
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useBulkSendInviteEmails } from "@/hooks/practitioner/useClientInvites"
import type { BulkInviteOutcome } from "@/types/practitioner-invites"
import { bulkSkipReason, type BulkCandidate } from "./bulkInviteEligibility"

export interface BulkInviteEmailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The selected clients, in roster order. */
  selected: BulkCandidate[]
  emailedToday: ReadonlySet<string>
  /** Called once a run has finished, so the page can clear its selection. */
  onDone?: () => void
}

const ORDER: BulkInviteOutcome[] = ["sent", "already_sent", "no_email", "connected", "client_max", "failed", "daily_limit"]

export function BulkInviteEmailDialog({ open, onOpenChange, selected, emailedToday, onDone }: BulkInviteEmailDialogProps) {
  const { t } = useTranslation("practitionerPages")
  const { run, running } = useBulkSendInviteEmails()
  const [results, setResults] = useState<Record<string, BulkInviteOutcome> | null>(null)

  const { toSend, skipped } = useMemo(() => {
    const send: BulkCandidate[] = []
    const skip: Array<{ client: BulkCandidate; reason: "no_email" | "emailed_today" }> = []
    for (const c of selected) {
      const reason = bulkSkipReason(c, emailedToday)
      if (reason) skip.push({ client: c, reason })
      else send.push(c)
    }
    return { toSend: send, skipped: skip }
  }, [selected, emailedToday])

  const labels: Record<BulkInviteOutcome, string> = {
    sent: t("bulkInvite.sent", { defaultValue: "Emailed" }),
    already_sent: t("bulkInvite.alreadySent", { defaultValue: "Already emailed today" }),
    no_email: t("bulkInvite.noEmail", { defaultValue: "No email address" }),
    connected: t("bulkInvite.connected", { defaultValue: "Already connected" }),
    client_max: t("bulkInvite.clientMax", { defaultValue: "Already emailed the most invitations allowed" }),
    failed: t("bulkInvite.failed", { defaultValue: "Failed" }),
    daily_limit: t("bulkInvite.dailyLimit", { defaultValue: "Daily limit reached" }),
  }

  async function handleConfirm() {
    const acc: Record<string, BulkInviteOutcome> = {}
    setResults({})
    await run(
      toSend.map((c) => c.id),
      (id, outcome) => {
        acc[id] = outcome
        setResults({ ...acc })
      },
    )
    onDone?.()
  }

  function handleOpenChange(next: boolean) {
    if (running) return
    if (!next) setResults(null)
    onOpenChange(next)
  }

  const finished = results !== null && !running
  const rows: Array<{ client: BulkCandidate; result: BulkInviteOutcome }> = [
    ...skipped.map((s) => ({ client: s.client, result: (s.reason === "no_email" ? "no_email" : "already_sent") as BulkInviteOutcome })),
    ...toSend.filter((c) => results?.[c.id]).map((c) => ({ client: c, result: results![c.id] })),
  ]
  const counts = ORDER.map((r) => ({ r, n: rows.filter((x) => x.result === r).length })).filter((x) => x.n > 0)

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent data-testid="bulk-invite-dialog">
        {results === null ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {t("bulkInvite.confirmTitle", { count: toSend.length, defaultValue: "Email {{count}} invitation(s)?" })}
              </DialogTitle>
              <DialogDescription>
                {t("bulkInvite.confirmBody", {
                  defaultValue:
                    "Each person below receives an email from you via InspiresGenius and must accept it to connect. The email has no private link. Clients are emailed one at a time, and if you reach your daily limit the rest are not sent.",
                })}
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-64 space-y-3 overflow-y-auto text-sm">
              <div>
                <p className="font-medium">{t("bulkInvite.willEmail", { count: toSend.length, defaultValue: "Will be emailed ({{count}})" })}</p>
                <ul className="list-disc pl-5" data-testid="bulk-invite-will-email">
                  {toSend.map((c) => (
                    <li key={c.id}>{c.name}</li>
                  ))}
                </ul>
              </div>
              {skipped.length > 0 && (
                <div>
                  <p className="font-medium">{t("bulkInvite.willSkip", { count: skipped.length, defaultValue: "Skipped ({{count}})" })}</p>
                  <ul className="list-disc pl-5" data-testid="bulk-invite-skipped">
                    {skipped.map((s) => (
                      <li key={s.client.id}>
                        {s.client.name}: {labels[s.reason === "no_email" ? "no_email" : "already_sent"]}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                {t("inviteEmail.cancel", { defaultValue: "Cancel" })}
              </Button>
              <Button disabled={toSend.length === 0} data-testid="bulk-invite-confirm" onClick={handleConfirm}>
                {t("bulkInvite.confirm", { count: toSend.length, defaultValue: "Send {{count}} email(s)" })}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                {running
                  ? t("bulkInvite.sending", { defaultValue: "Sending invitations…" })
                  : t("bulkInvite.resultsTitle", { defaultValue: "Invitation results" })}
              </DialogTitle>
              <DialogDescription>
                {t("bulkInvite.resultsBody", {
                  defaultValue: "Each person who was emailed must accept the invitation before they are connected.",
                })}
              </DialogDescription>
            </DialogHeader>
            {running && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <div className="max-h-64 space-y-3 overflow-y-auto text-sm" data-testid="bulk-invite-results">
              {counts.map(({ r, n }) => (
                <div key={r}>
                  <p className="font-medium">
                    {labels[r]} ({n})
                  </p>
                  <ul className="list-disc pl-5">
                    {rows
                      .filter((x) => x.result === r)
                      .map((x) => (
                        <li key={x.client.id}>{x.client.name}</li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button disabled={!finished} onClick={() => handleOpenChange(false)}>
                {t("bulkInvite.close", { defaultValue: "Close" })}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default BulkInviteEmailDialog
