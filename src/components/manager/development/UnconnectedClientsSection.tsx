/**
 * TDS-U11b — the practitioner's clients who have not connected an account yet.
 *
 * growth-service sends these (U11a, switch `tds_practitioner_client_roster`)
 * as roster cards with no `memberId`. With no account there is no development
 * page, so each card says so plainly and opens nothing on its own. It offers
 * the client record (sessions, documents, follow-ups and PRISM import, keyed on
 * the client id); STUDIO-ACT P1/P3 add an in-place Invite (copy link, shown
 * once, no email; hidden unless the invites read is live) and Upload files.
 * STUDIO-ACT P4 puts "Email invite" first (token-free email, only while the
 * invite-email read is live) and keeps the copy link as the secondary action.
 * Without a live invites read, the My Clients link stays as it was. While the switch is off the server sends no such card and this
 * renders nothing.
 */
import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Link2, Loader2, Upload, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useClientInvites, useCreateClientInvite, useInviteEmails } from "@/hooks/practitioner/useClientInvites"
import { InviteEmailButton } from "@/components/practitioner/invites/InviteEmailButton"
import { inviteErrorMessage } from "@/services/practitioner-invites/clientInvites.service"
import { InviteLinkDialog } from "@/components/practitioner/invites/InviteLinkDialog"
import { ClientUploadDialog, type ClientUploadTarget } from "./ClientUploadDialog"
import { useUnconnectedClients } from "@/hooks/manager/development/useTeamDevelopmentRoster"
import { ROUTES } from "@/constants/routes"
import { cn } from "@/lib/utils"
import { useDevSkin } from "./skin"

export function UnconnectedClientsSection({ search = "" }: { search?: string }) {
  const { t: tp } = useTranslation("practitionerPages")
  const sk = useDevSkin()
  const { data } = useUnconnectedClients()
  // STUDIO-ACT P1: the same invite read and create My Clients uses. Off (or not
  // answered) hides the action; the card then offers the two links it always did.
  const invitesQ = useClientInvites()
  const createInvite = useCreateClientInvite()
  const invitesLive = invitesQ.data?.state === "live"
  const openInviteFor = useMemo(() => {
    const ids = new Set<string>()
    if (invitesQ.data?.state === "live") {
      for (const i of invitesQ.data.invites) if (i.status === "pending") ids.add(i.clientId)
    }
    return ids
  }, [invitesQ.data])
  // STUDIO-ACT P4: "Email invite" first while the email read is live; the copy
  // link stays as the secondary action. Off, the card is exactly P1's.
  const emailsQ = useInviteEmails()
  const emailsLive = invitesLive && emailsQ.data?.state === "live"
  const emailedToday = useMemo(() => {
    const ids = new Set<string>()
    if (emailsQ.data?.state === "live") {
      for (const e of emailsQ.data.emails) if (e.status === "sent" || e.status === "pending") ids.add(e.clientId)
    }
    return ids
  }, [emailsQ.data])
  const [issued, setIssued] = useState<{ path: string; label: string } | null>(null)
  const [invitingId, setInvitingId] = useState<string | null>(null)
  const [uploadFor, setUploadFor] = useState<ClientUploadTarget | null>(null)
  const q = search.trim().toLowerCase()
  const clients = (data ?? []).filter((c) => !q || c.name.toLowerCase().includes(q))
  if (clients.length === 0) return null

  function handleInvite(clientId: string, name: string) {
    setInvitingId(clientId)
    createInvite.mutate(clientId, {
      onSuccess: (res) => setIssued({ path: res.invitePath, label: name }),
      onError: (err) =>
        toast.error(
          inviteErrorMessage(err) ??
            tp("clients.inviteFailed", { defaultValue: "Could not create the invite link. Please try again." }),
        ),
      onSettled: () => setInvitingId(null),
    })
  }

  return (
    <section className="space-y-3" data-testid="unconnected-clients" aria-labelledby="unconnected-clients-heading">
      <h2 id="unconnected-clients-heading" className={cn("text-sm font-semibold", sk.text700)}>
        {tp("studioRoster.notConnectedHeading", {
          defaultValue: "Clients who have not connected an account ({{count}})",
          count: clients.length,
        })}
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {clients.map((c) => (
          <Card
            key={c.clientId}
            data-testid="unconnected-client-card"
            className={cn("flex flex-col gap-2 border-dashed p-4", sk.radius, sk.border200)}
          >
            <div className="flex items-start justify-between gap-2">
              {/* Walk F10: wrap the name instead of truncating it; tooltip for a very long one. */}
              <span
                data-testid="unconnected-client-name"
                title={c.name}
                className={cn("min-w-0 line-clamp-2 break-words text-sm font-semibold", sk.text900)}
              >
                {c.name}
              </span>
              <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", sk.border200, sk.text500)}>
                <UserX className="h-3 w-3" aria-hidden="true" />
                {tp("studioRoster.notConnected", { defaultValue: "Not connected yet" })}
              </span>
            </div>
            <p className={cn("text-xs", sk.text500)}>
              {tp("studioRoster.notConnectedBody", {
                defaultValue:
                  "{{name}} has no InspiresGenius account linked to you yet, so there is no development page to open. Invite them from My Clients.",
                name: c.name,
              })}
            </p>
            <div className="flex flex-wrap gap-3 text-xs font-medium">
              <Link
                to={ROUTES.PRACTITIONER.CLIENT_DETAIL.replace(":clientId", encodeURIComponent(c.clientId))}
                className="text-[#3B5BFF] hover:underline"
              >
                {tp("studioRoster.openClientRecord", { defaultValue: "Open client record" })}
              </Link>
              {invitesLive ? null : (
                <Link to={ROUTES.PRACTITIONER.CLIENTS} className="text-[#3B5BFF] hover:underline">
                  {tp("studioRoster.inviteFromMyClients", { defaultValue: "Invite from My Clients" })}
                </Link>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {emailsLive ? (
                <InviteEmailButton
                  clientId={c.clientId}
                  name={c.name}
                  // The roster card carries no address; a client with none gets the
                  // server's 422 ("no email address to invite") as a toast.
                  hasEmail
                  emailedToday={emailedToday.has(c.clientId)}
                />
              ) : null}
              {invitesLive ? (
                <Button
                  type="button"
                  variant={emailsLive ? "ghost" : "outline"}
                  size="sm"
                  data-testid="unconnected-client-invite"
                  disabled={invitingId !== null}
                  aria-label={
                    emailsLive
                      ? tp("inviteEmail.copyLinkAria", { name: c.name, defaultValue: "Copy link for {{name}}" })
                      : tp("clients.inviteAria", { name: c.name, defaultValue: "Invite {{name}}" })
                  }
                  onClick={() => handleInvite(c.clientId, c.name)}
                >
                  {invitingId === c.clientId ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Link2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  )}
                  {emailsLive
                    ? tp("inviteEmail.copyLink", { defaultValue: "Copy link" })
                    : tp("clients.invite", { defaultValue: "Invite" })}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="unconnected-client-upload"
                aria-label={tp("studioUpload.openAria", { name: c.name, defaultValue: "Upload files for {{name}}" })}
                onClick={() => setUploadFor({ clientId: c.clientId, name: c.name })}
              >
                <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {tp("studioUpload.open", { defaultValue: "Upload files" })}
              </Button>
            </div>
            {invitesLive && openInviteFor.has(c.clientId) ? (
              <p className={cn("text-[11px]", sk.text500)} data-testid="unconnected-client-replaces">
                {tp("studioRoster.replacesOpenLink", {
                  defaultValue: "A link is already open for this client. Inviting again replaces it, and the earlier link stops working.",
                })}
              </p>
            ) : null}
          </Card>
        ))}
      </div>
      <InviteLinkDialog invitePath={issued?.path ?? null} clientLabel={issued?.label ?? ""} onClose={() => setIssued(null)} />
      {uploadFor ? <ClientUploadDialog target={uploadFor} onClose={() => setUploadFor(null)} /> : null}
    </section>
  )
}

export default UnconnectedClientsSection
