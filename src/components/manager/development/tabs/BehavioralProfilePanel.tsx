/**
 * Behavioral Profile tab — the PRISM radar (with its a11y text table).
 *
 * CliftonStrengths, DISC and Aura's cross-framework reconciliation were
 * removed from this tab by product decision (2026-12-03). The data, the
 * `assessments` grant and the backend are untouched; only the tiles went.
 * No client-side re-scoring — all numbers come from the dossier.
 */
import { Lock } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { BehavioralProfile } from "@/types/development"
import { useDevSkin } from "../skin"
import { useTranslation } from "react-i18next"
import { withPrism } from "@/lib/withPrism"
import { PrismRadialMap } from "@/components/prism/PrismRadialMap"

function InviteToAddCard({ framework, onInvite }: { framework: string; onInvite?: () => void }) {
  const { t } = useTranslation("managerPages")
  const sk = useDevSkin()
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-start gap-2 p-4">
        <div className={cn("text-sm font-medium", sk.text700)}>
          {onInvite ? t("behavioralProfilePanel.inviteToAdd", { defaultValue: "Invite to add {{framework}}", framework }) : t("behavioralProfilePanel.notOnFile", { defaultValue: "{{framework}} not on file", framework })}
        </div>
        <p className={cn("text-xs", sk.text500)}>{t("behavioralProfilePanel.notYetAssessedThisOverlay", { defaultValue: "Not yet assessed. This overlay is missing, which lowers reconciliation confidence." })}{onInvite ? null : t("behavioralProfilePanel.inspireGeniusCanTSend", { defaultValue: " InspiresGenius can't send an invite for this assessment yet." })}
        </p>
        {onInvite ? (
          <Button size="sm" variant="outline" onClick={onInvite}>{t("behavioralProfilePanel.sendInvite", { defaultValue: "Send invite" })}</Button>
        ) : null}
      </CardContent>
    </Card>
  )
}

export type BehavioralProfilePanelProps = {
  profile: BehavioralProfile
  onInvite?: (framework: "prism" | "clifton" | "disc") => void
  /** TDS-1b: the member holds a PRISM but has not shared it with this caller. */
  notShared?: boolean
  /** TDS-1b: no IG account, so nobody can answer a request. */
  noAccount?: boolean
  /** Ask the member for the `prism` category. Asking grants nothing. */
  onRequestAccess?: () => void
  requestPending?: boolean
  requestSent?: boolean
  memberName?: string
}

export function BehavioralProfilePanel({
  profile, onInvite, notShared, noAccount, onRequestAccess, requestPending, requestSent,
  memberName,
}: BehavioralProfilePanelProps) {
  const { t } = useTranslation("managerPages")
  const sk = useDevSkin()
  const { prism, coverage } = profile
  const who = memberName?.trim() || t("behavioralProfilePanel.thisMember", { defaultValue: "This member" })
  // TDS-1b. FIRST, before every other branch — and that order is the whole
  // point. The redaction empties `prism` while PRESERVING `coverage.prism`,
  // so without this the next branch down renders "Invite to complete PRISM"
  // at a member who completed it years ago and simply did not share it. That
  // sentence is both false and unfixable by its own call to action.
  if (notShared) {
    // `coverage.prism` survives the redaction ON PURPOSE — see
    // service.redact_prism_not_shared, which says so outright: whether a PRISM
    // EXISTS is not the secret. Read it here, or this state asserts a profile
    // that may not exist, telling a manager their report is withholding
    // something they never had and offering an ask nobody can satisfy.
    // Shipped without this check earlier today; with zero live `prism` grants
    // every member lands here, so every member without a PRISM got the claim.
    const onFile = coverage.prism
    return (
      <div className="space-y-6" data-testid="prism-state-not-shared">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <Lock className={cn("h-5 w-5", sk.text400)} aria-hidden="true" />
            <div className={cn("text-sm font-semibold", sk.text900)}>
              {onFile ? t("behavioralProfilePanel.notSharedWithYou", { defaultValue: "Not shared with you" }) : t("behavioralProfilePanel.nothingOnFileYet", { defaultValue: "Nothing on file yet" })}
            </div>
            <p className={cn("max-w-md text-sm", sk.text600)}>
              {onFile ? (
                <>{withPrism(t("behavioralProfilePanel.hasAPrismProfileOn", { defaultValue: "{{who}} has a PRISM profile on file but has not shared it with you. Nobody sees a behavioural profile by rank — they choose, person by person, from their own workspace. You can ask; asking grants nothing.", who }))}</>
              ) : (
                <>{withPrism(t("behavioralProfilePanel.hasNoPrismProfileOn", { defaultValue: "{{who}} has no PRISM profile on file, so there is nothing to share yet. Nobody sees a behavioural profile by rank; this stays empty until they complete PRISM and choose to share it.", who }))}</>
              )}
            </p>
            {!onFile ? (
              // No profile means no ask: a request to share something that
              // does not exist cannot be granted, and would read to the member
              // as their manager asking for a thing they never made.
              <p className={cn("text-sm", sk.text500)} data-testid="prism-state-none-on-file">{t("behavioralProfilePanel.thereIsNothingToAsk", { defaultValue: "There is nothing to ask for yet." })}</p>
            ) : noAccount ? (
              // Measured 2026-09-14: all seven Studio-added rows on staging-b
              // carry synthetic member_ids matching no account, and
              // consent/people.py finds a roster manager by `member_id =
              // :caller` — a synthetic id never equals a real sub. Offering
              // the ask here would report "Asked. They decide" for a request
              // no human can ever see.
              <p className={cn("text-sm", sk.text500)} data-testid="prism-state-no-account">{t("behavioralProfilePanel.hasNoInspiresGeniusAccount", { defaultValue: "{{who}} has no InspiresGenius account, so there is nobody to ask. A profile is shared by the person it describes.", who })}</p>
            ) : requestSent ? (
              <p className={cn("text-sm", sk.text500)} data-testid="prism-request-sent">{t("behavioralProfilePanel.askedDecidesAndDecliningCarries", { defaultValue: "Asked. {{who}} decides, and declining carries no consequence for them.", who })}</p>
            ) : onRequestAccess ? (
              <Button variant="outline" onClick={onRequestAccess} disabled={requestPending}>
                {requestPending ? t("behavioralProfilePanel.asking", { defaultValue: "Asking…" }) : t("behavioralProfilePanel.askToSeeThisProfile", { defaultValue: "Ask to see this profile" })}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* PRISM radar + text table */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className={cn("text-base", sk.heading)}>{withPrism(t("behavioralProfilePanel.prismBehavioralMap", { defaultValue: "PRISM behavioral map" }))}</CardTitle>
        </CardHeader>
        <CardContent>
          {coverage.prism && prism.length > 0 ? (
            <div data-testid="prism-radar">
              <PrismRadialMap
                underlying={prism}
                adapted={profile.prismAdapted}
                consistent={profile.prismConsistent}
              />
            </div>
          ) : (
            <InviteToAddCard framework="PRISM" onInvite={onInvite ? () => onInvite("prism") : undefined} />
          )}
        </CardContent>
      </Card>

    </div>
  )
}
