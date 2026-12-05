/**
 * HOME-5 — the Behavioral Profile on the Workspace Home: the Client
 * Development Studio's own `BehavioralProfilePanel`, fed from the caller's
 * OWN PRISM (`GET /v1/growth/me/prism`, subject = the verified token).
 *
 * The panel itself makes no calls; it renders from a dossier-shaped
 * `BehavioralProfile`. The dossier is unreachable for a plain `user` (growth
 * `assert_member_access` refuses the member themselves), so the self read is
 * adapted into that shape here instead — `toSelfBehavioralProfile`.
 *
 * Three states are kept apart, as `PrismSelfMapContent` keeps them:
 *   - loading;
 *   - the read FAILED — said as a failure, never as "no PRISM";
 *   - no PRISM on file — a self-voiced invitation to request the survey. The
 *     panel's own empty state is NOT used: it is written for a coach ("This
 *     overlay is missing, which lowers reconciliation confidence").
 */
import type { JSX } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ROUTES } from "@/constants/routes"
import { useMyPrism } from "@/hooks/prism/useMyPrism"
import { BehavioralProfilePanel } from "@/components/manager/development/tabs/BehavioralProfilePanel"
import { withPrism } from "@/lib/withPrism"
import { toSelfBehavioralProfile } from "@/components/home/toSelfBehavioralProfile"

export interface SelfBehavioralProfileProps {
  /** The signed-in person's display name. */
  name: string
}

export function SelfBehavioralProfile({ name }: SelfBehavioralProfileProps): JSX.Element {
  const { t } = useTranslation("accountUi")
  const { t: tp } = useTranslation("prismUi")
  const { data, isLoading, isError } = useMyPrism(true)

  if (isLoading) {
    return (
      <div role="status" aria-busy="true" data-testid="self-behavioral-loading" className="space-y-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }
  if (isError) {
    return (
      <Card data-testid="self-behavioral-error">
        <CardContent className="py-10 text-center text-sm text-muted-foreground" role="alert">
          {tp("selfMap.error", { defaultValue: "Couldn't load your behavioral map. Please try again." })}
        </CardContent>
      </Card>
    )
  }
  const profile = data ? toSelfBehavioralProfile(data) : null
  if (!profile || !profile.coverage.prism) {
    return (
      <Card data-testid="self-behavioral-none">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="max-w-md text-sm text-muted-foreground">
            {withPrism(
              t("homeWorkspace.noPrismYet", {
                defaultValue: "No PRISM profile on file yet. Once your PRISM survey is done, your behavioral map appears here.",
              }),
            )}
          </p>
          <Button asChild size="sm" variant="outline">
            <Link to={ROUTES.PRISM_ASSESSMENT} data-testid="self-behavioral-request">
              {withPrism(t("profilePills.requestPrismSurvey", { defaultValue: "Request PRISM Survey" }))}
            </Link>
          </Button>
        </CardContent>
      </Card>
    )
  }
  return (
    <div data-testid="self-behavioral-profile">
      <BehavioralProfilePanel profile={profile} memberName={name} />
    </div>
  )
}

export default SelfBehavioralProfile
