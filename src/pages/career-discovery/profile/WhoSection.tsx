import { useEffect } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { ROUTES } from "@/constants/routes"
import {
  PortraitAnchorNote,
  PortraitCorroborating,
  PortraitDimensions,
  PortraitNoPrism,
} from "@/components/lumen/portrait"
import { ProvenanceNote } from "@/components/shared/ProvenanceNote"
import { SelfPortraitView } from "@/pages/lumen/SelfPortraitView"
import { DIRECTION_NARRATIVE_SOURCE } from "@/hooks/lumen/portraitNarrativeSource"
import { useGoalsCompactLayoutEnabled } from "@/hooks/switches/useGoalsCompactLayoutEnabled"
import {
  discoveryErrorMessage,
  useAdvanceDiscovery,
  useDiscoveryPortrait,
} from "@/hooks/career-discovery/useCareerDiscovery"
import { DiscoveryError, DiscoveryLoading, StageHeader } from "../DiscoveryParts"
import { useDiscoveryContext } from "../discoveryContext"
import { withPrism } from "@/lib/withPrism"

/**
 * Who I am — Lumen's Self-Portrait, the same engine and the same sections,
 * served through Discovery's own route so it needs no Lumen entitlement.
 *
 * Standalone it is the Who I am page, unchanged. `embedded` (JF-11) renders the
 * same content as a section of the one profile page: a second-level heading,
 * and a loading or failure state that stays inside the section. Either way the
 * "who" stage records itself exactly as before once PRISM is on file.
 *
 * **Behind `goals_compact_layout` (GS-4, Dec 2026):** with the switch ON the body
 * is the shared `SelfPortraitView` — the same Brain Map beside the narrative
 * that Self-Portrait and the journey's "Who I am" show — instead of the bar
 * chart. The portrait itself still comes from Discovery's own `/portrait`, so
 * the page needs no Lumen entitlement; only the narrative card reads the
 * `direction-setting` routes (Career Discovery has none), and if those refuse
 * the card says so softly while the portrait stands. Switch OFF, loading, error
 * or 404: the page is exactly as it was.
 */
export function WhoSection({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation("careerDiscoveryPages")
  const WHO_TITLE = t("whoTitle", "Who I am")
  const WHO_LEAD = t(
    "whoLead",
    "How you tend to work, from what's on file. A mirror to think with, not a verdict on you."
  )
  const { journey } = useDiscoveryContext()
  const compact = useGoalsCompactLayoutEnabled()
  const { data: portrait, isLoading, isError, error } = useDiscoveryPortrait(journey.mayProceed)
  const advance = useAdvanceDiscovery()
  const { mutate } = advance
  const done = journey.stageStatus.who === "complete"
  const hasPrism = Boolean(portrait?.prism)
  useEffect(() => {
    if (hasPrism && !done) mutate({ stageId: "who" })
  }, [hasPrism, done, mutate])

  const header = embedded ? (
    <header className="space-y-1">
      <h2 className="text-lg font-semibold">{WHO_TITLE}</h2>
      <p className="max-w-3xl text-sm text-muted-foreground">{WHO_LEAD}</p>
    </header>
  ) : (
    <StageHeader title={WHO_TITLE} lead={WHO_LEAD} />
  )

  if (isLoading) {
    return embedded ? (
      <section aria-label={WHO_TITLE} className="space-y-4">
        {header}
        <DiscoveryLoading label={t("whoLoading", "Loading your portrait")} />
      </section>
    ) : (
      <DiscoveryLoading label={t("whoLoading", "Loading your portrait")} />
    )
  }
  if (isError || !portrait) {
    return embedded ? (
      <section aria-label={WHO_TITLE} className="space-y-4">
        {header}
        <DiscoveryError message={discoveryErrorMessage(error)} />
      </section>
    ) : (
      <DiscoveryError message={discoveryErrorMessage(error)} />
    )
  }
  const noPrismAction = (
    <Button asChild variant="outline" size="sm">
      <Link to={ROUTES.PRISM_ASSESSMENT}>{withPrism(t("aboutPrismLink", "Take or check PRISM"))}</Link>
    </Button>
  )
  const body = (
    <>
      {header}
      <ProvenanceNote sources={portrait.sources ?? {}} className="max-w-3xl" />
      {compact ? (
        <SelfPortraitView
          portrait={portrait}
          source={DIRECTION_NARRATIVE_SOURCE}
          noPrismTitle={t("whoBuiltOn", "What this is built on so far")}
          noPrismAction={noPrismAction}
          corroboratingTitle={t("whoOtherInstruments", "The other instruments we read")}
        />
      ) : (
        <>
          {!portrait.prism ? (
            <PortraitNoPrism title={t("whoBuiltOn", "What this is built on so far")} headline={portrait.headline}>
              {noPrismAction}
            </PortraitNoPrism>
          ) : (
            <PortraitDimensions prism={portrait.prism} title={t("whoUnderneath", "What sits underneath that")} />
          )}
          <PortraitCorroborating instruments={portrait.corroborating} title={t("whoOtherInstruments", "The other instruments we read")} />
          <PortraitAnchorNote />
        </>
      )}
    </>
  )
  return embedded ? (
    <section aria-label={WHO_TITLE} className="space-y-6">
      {body}
    </section>
  ) : (
    <div className="space-y-6">{body}</div>
  )
}
