import { AlertCircle, Globe, Loader2, LogIn, MapPin } from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { useUserActivity } from "@/hooks/audit/useUserActivity"
import type { LoginMethodCounts } from "@/services/audit/userActivity.service"

/** What the dialog needs to know about the row it was opened from. The last
 *  three are optional: callers that only have an id (the org member drawer)
 *  still work and simply get no account summary. */
export type ActivityUser = {
  id: string
  name?: string
  email?: string
  role?: string
  /** User Management status: "Active" | "Deactivated" | "Awaiting". */
  status?: string
  /** Lower-cased invitation status from the listing. */
  invitationStatus?: string
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: ActivityUser | null
}

const STATUS_STYLES: Record<string, string> = {
  Active: "bg-green-100 text-green-700 border-transparent",
  Deactivated: "bg-red-100 text-red-700 border-transparent",
  Awaiting: "bg-yellow-100 text-yellow-700 border-transparent",
}

const INVITATION_LABELS: Record<string, { label: string; className: string }> = {
  invitation_sent: { label: "Sent", className: "bg-yellow-100 text-yellow-700 border-transparent" },
  pending: { label: "Pending", className: "bg-yellow-100 text-yellow-700 border-transparent" },
  accepted: { label: "Accepted", className: "bg-green-100 text-green-700 border-transparent" },
  expired: { label: "Expired", className: "bg-red-100 text-red-700 border-transparent" },
}

const METHOD_LABELS: Record<string, string> = {
  password: "Password",
  magic_link: "Magic link",
}

/** "Unknown" rather than "Password": a row with no recorded method is not
 *  evidence of one. Every legacy `login` row, and every sign-in before the
 *  method was stored, lands here. */
function methodLabel(method: string | null | undefined): string {
  if (!method) return "Unknown"
  return METHOD_LABELS[method] ?? method
}

const LOGIN_ACTIONS = new Set(["auth.user.login", "login"])

function eventTitle(action: string, method: string | null | undefined): string {
  if (LOGIN_ACTIONS.has(action)) {
    return method ? `Signed in — ${methodLabel(method).toLowerCase()}` : "Signed in"
  }
  return action
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  })
}

function methodSummary(m: LoginMethodCounts): string {
  const parts: string[] = []
  if (m.password) parts.push(`Password ${m.password}`)
  if (m.magic_link) parts.push(`Magic link ${m.magic_link}`)
  if (m.other) parts.push(`Other ${m.other}`)
  if (m.unrecorded) parts.push(`Method not recorded ${m.unrecorded}`)
  return parts.length ? parts.join(" · ") : "—"
}

/**
 * Per-user activity for User Management → Action → Activity.
 *
 * Three states are kept distinct on purpose, because collapsing them is how
 * this surface would end up lying:
 *
 *   - LOADING            — nothing is claimed yet.
 *   - ERROR              — we could not read the record. NOT rendered as "no
 *                          activity", which would assert this account has never
 *                          been used.
 *   - "Never signed in"  — a real, loaded answer with zero logins.
 *
 * Location is shown as "Not recorded" rather than derived from the IP. There is
 * no geo column in `audit_logs` on either tier, and inferring a city from an
 * address would mean adding a geo-IP dependency and presenting a guess as a fact.
 */
export function UserActivityDialog({ open, onOpenChange, user }: Props) {
  const { data, isLoading, isError, error } = useUserActivity(open ? user?.id ?? null : null)
  const invitation = user?.invitationStatus ? INVITATION_LABELS[user.invitationStatus] : undefined
  // Only claimed once the sign-in history has actually loaded: before that we
  // do not know whether they have signed in, and a failed read must not read
  // as "has signed in".
  const invitationLagging =
    !!data &&
    data.loginCount > 0 &&
    !!user?.invitationStatus &&
    user.invitationStatus !== "accepted" &&
    !!invitation

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* max-h + overflow are load-bearing, not cosmetic.
        *
        * Found in the browser on 2026-08-29: for a user with a full activity
        * list the dialog measured 1514px in a 779px viewport with
        * `max-height: none` and `overflow: visible`, and the PAGE could not
        * scroll (scrollHeight === clientHeight). The top 368px — the entire
        * "Last sign-in" panel, which is the reason this dialog exists — was
        * rendered above the viewport and unreachable by any means.
        *
        * jsdom has no layout, so every unit test passed. Only a real browser
        * could catch this, and only against a user with enough history to
        * overflow — the first user I opened had three events and looked fine. */}
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Activity</DialogTitle>
          <DialogDescription>
            {user?.name || user?.email || "User"} — sign-in history and recent audited events.
          </DialogDescription>
        </DialogHeader>

        {user && (user.status || user.invitationStatus || user.role) && (
          <section aria-label="Account" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border p-3 text-sm">
            {user.role && (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Role</span>
                <span className="font-medium">{user.role}</span>
              </div>
            )}
            {user.status && (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Account</span>
                <Badge variant="secondary" className={STATUS_STYLES[user.status] ?? "bg-gray-200 text-gray-700 border-transparent"}>
                  {user.status}
                </Badge>
              </div>
            )}
            {invitation && (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Invitation</span>
                <Badge variant="secondary" className={invitation.className}>
                  {invitation.label}
                </Badge>
              </div>
            )}
          </section>
        )}

        {invitationLagging && data && (
          <p role="status" className="rounded-md border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-900">
            This person has signed in {data.loginCount} {data.loginCount === 1 ? "time" : "times"},
            but the Invitation badge still reads {invitation?.label}. Sign-ins now mark the
            invitation Accepted automatically; this one has not been updated yet.
          </p>
        )}

        {isLoading && (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading activity…
          </div>
        )}

        {isError && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <div>
              <div className="font-medium text-destructive">Could not load activity</div>
              <div className="text-muted-foreground">
                {(error as Error)?.message ?? "The audit record could not be read."} This is not
                a statement that the user has no activity.
              </div>
            </div>
          </div>
        )}

        {data && (
          <div className="space-y-5">
            <section className="rounded-md border p-3">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                <LogIn className="h-4 w-4 text-sky-600" /> Last sign-in
              </div>
              {data.lastLogin ? (
                <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">Date / time</dt>
                  <dd>{formatWhen(data.lastLogin.at)}</dd>

                  <dt className="text-muted-foreground">IP address</dt>
                  <dd className="flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                    {data.lastLogin.ipAddress ?? (
                      /* The legacy bare `login` action never records an IP
                       * (dev: 127 rows, 0 with an address) while
                       * `auth.user.login` always does (349 of 349). When the
                       * newest row is a legacy one this said "not captured"
                       * for someone whose address was on file minutes earlier
                       * — 8 of 40 users with any login history. We now show
                       * the address we hold AND the sign-in it belongs to,
                       * rather than either hiding it or misattributing it. */
                      <span className="text-muted-foreground">
                        Not captured for this sign-in
                        {data.lastKnownIp && (
                          <>
                            {" — most recent recorded address "}
                            <span className="font-medium text-foreground">
                              {data.lastKnownIp.ipAddress}
                            </span>
                            {" ("}
                            {formatWhen(data.lastKnownIp.at)}
                            {")"}
                          </>
                        )}
                      </span>
                    )}
                  </dd>

                  <dt className="text-muted-foreground">Location</dt>
                  <dd className="flex items-center gap-1.5 text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />
                    Not recorded
                  </dd>

                  <dt className="text-muted-foreground">Device</dt>
                  <dd className="truncate" title={data.lastLogin.userAgent ?? undefined}>
                    {data.lastLogin.userAgent ?? (
                      <span className="text-muted-foreground">Not captured</span>
                    )}
                  </dd>

                  <dt className="text-muted-foreground">Method</dt>
                  <dd>{methodLabel(data.lastLogin.authMethod)}</dd>

                  <dt className="text-muted-foreground">Total sign-ins</dt>
                  <dd>{data.loginCount}</dd>

                  {data.loginsLast30Days !== undefined && (
                    <>
                      <dt className="text-muted-foreground">Last 30 days</dt>
                      <dd>{data.loginsLast30Days}</dd>
                    </>
                  )}

                  {data.firstLogin?.at && (
                    <>
                      <dt className="text-muted-foreground">First sign-in</dt>
                      <dd>{formatWhen(data.firstLogin.at)}</dd>
                    </>
                  )}

                  {data.loginMethods && (
                    <>
                      <dt className="text-muted-foreground">Sign-in methods</dt>
                      <dd>{methodSummary(data.loginMethods)}</dd>
                    </>
                  )}
                </dl>
              ) : (
                <div className="text-sm text-muted-foreground">
                  Never signed in.
                </div>
              )}
              {!data.locationRecorded && (
                <p className="mt-2.5 border-t pt-2 text-xs text-muted-foreground">
                  Location is not stored. The audit log records an IP address only — no
                  geographic lookup is performed, so no city or country is inferred.
                </p>
              )}
            </section>

            <section>
              <div className="mb-2 text-sm font-medium">Recent activity</div>
              {data.activity.length === 0 ? (
                <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                  No audited events recorded for this user.
                </div>
              ) : (
                <ul className="divide-y rounded-md border">
                  {data.activity.map((e) => (
                    <li key={e.id} className="flex items-baseline justify-between gap-3 p-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="font-medium">{eventTitle(e.action, e.authMethod)}</div>
                        {e.description && (
                          <div className="truncate text-xs text-muted-foreground">{e.description}</div>
                        )}
                      </div>
                      <div className="shrink-0 text-right text-xs text-muted-foreground">
                        <div>{formatWhen(e.at)}</div>
                        {e.ipAddress && <div>{e.ipAddress}</div>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default UserActivityDialog
