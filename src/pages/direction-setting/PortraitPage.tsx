import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ROUTES } from "@/constants/routes"
import { useRecordStageComplete } from "@/hooks/direction-setting/useJourney"
import { useDirectionPortrait } from "@/hooks/direction-setting/usePortrait"
import { useGoalsCompactLayoutEnabled } from "@/hooks/switches/useGoalsCompactLayoutEnabled"
import { DIRECTION_NARRATIVE_SOURCE } from "@/hooks/lumen/portraitNarrativeSource"
import {
  PortraitAnchorNote,
  PortraitCorroborating,
  PortraitDimensions,
  PortraitNoPrism,
  PortraitSkeleton,
} from "@/components/lumen/portrait"
import { SelfPortraitNarrative } from "@/pages/lumen/SelfPortraitNarrative"
import { SelfPortraitView } from "@/pages/lumen/SelfPortraitView"
import { ProvenanceNote } from "@/components/shared/ProvenanceNote"
import { withPrism } from "@/lib/withPrism"

/**
 * Stage 2 — "what am I actually like?"
 *
 * This is **Lumen's Self-Portrait, surfaced inside the journey** — the same
 * composed read, the same hook, the same narrative card. There is exactly one
 * portrait engine in the product and it lives in Lumen; a second one here would
 * drift within a release and start telling the same person two different things
 * about themselves.
 *
 * The sections themselves are shared components, for the same reason at one
 * level down: this page and Lumen's kept private copies of every constant and
 * every block of JSX, and those copies had already diverged in ways nobody
 * chose. What legitimately differs is voice and navigation, so this page passes
 * its own titles and hands `<Link>`s in as slots — the shared components must
 * stay router-free, because Lumen's tests render without one.
 *
 * **Composition matched to Lumen (2026-08-09).** This page briefly carried six
 * sections Lumen had dropped — the ask box, source coverage, the quadrant card,
 * the evidence block, the agree/pull-apart grid and the confidence badges. That
 * gap was a two-day accident of sequencing, not a decision, and it meant the two
 * routes onto the same portrait engine read as different products. Both now show
 * the same thing.
 *
 * The one piece of *journey* function that would otherwise have gone with the
 * source-coverage card is its "add what's missing" door back to Establish. That
 * is navigation, not a section, so it moves into the header rather than being
 * deleted — this page's job is to route onward, and Lumen's isn't.
 *
 * **Routes (GS-4, Dec 2026).** The portrait and its narrative are read from the
 * journey's own `direction-setting` routes, not Lumen's: those are gated on
 * `lumen`, which most accounts do not have, so this page used to error and
 * stage 2 never completed for them. Same composer on the server, same shape
 * here, so nothing below changed except where the data comes from. This is
 * ungated — it fixes a broken page.
 *
 * **Composition behind `goals_compact_layout`.** With the switch ON the body is
 * the shared `SelfPortraitView` — Brain Map beside the narrative, exactly what
 * Lumen's page and Career Discovery's "Who I am" show. With it OFF (or loading,
 * errored, or a 404) the composition above is untouched.
 *
 * There is no error page for "no PRISM yet". That is the normal state of a new
 * arrival, not a fault, and it gets an explanation and a door back to Establish.
 */

/** The nothing-on-file state. Explained, with a door — never an error. */
function NothingYet() {
  const { t } = useTranslation("directionPages")
  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">{t("portrait.whatYouReActuallyLike", "What you're actually like")}</h1>
      </header>
      <Card className="border-dashed">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t("portrait.nothingToReadFromYet", "Nothing to read from yet")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            {t("portrait.thisPageReadsBackWhat", "This page reads back what your assessments, résumé and bio say about how you work. We don't have any of those on file yet, so there's nothing honest to show you here.")}
          </p>
          <p>
            {t("portrait.addingAnyOneOfThem", "Adding any one of them is enough to get a first read — a résumé on its own produces a genuine portrait, just a less corroborated one.")}
          </p>
          <Button asChild>
            <Link to={ROUTES.DIRECTION_SETTING.ESTABLISH}>
              {t("portrait.tellUsAboutYouFirst", "Tell us about you first")}
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

export default function PortraitPage() {
  const { t } = useTranslation("directionPages")
  const { data: portrait, isLoading, isError } = useDirectionPortrait()
  const compact = useGoalsCompactLayoutEnabled()

  // Stage 2 is done when there is a portrait to read. `NothingYet` below is the
  // no-PRISM case — a correct render of nothing, which is not an outcome.
  useRecordStageComplete("2", Boolean(portrait))

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <PortraitSkeleton testId="ds-portrait-loading" />
      </div>
    )
  }

  // A genuine transport failure is worth saying out loud — but softly, and
  // without implying anything the user did caused it.
  if (isError) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            {t("portrait.weCouldnTPutYour", "We couldn't put your portrait together just now. Refresh to try again — nothing you've added has been lost.")}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!portrait) return <NothingYet />

  const noPrismAction = (
    <Button asChild variant="outline" size="sm">
      <Link to={ROUTES.DIRECTION_SETTING.ESTABLISH}>
        {withPrism(t("portrait.requestOrUploadPrism", "Request or upload PRISM"))}
      </Link>
    </Button>
  )

  return (
    <div className="space-y-6 p-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">{t("portrait.whatYouReActuallyLike", "What you're actually like")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t("portrait.hereSWhatWeCan", "Here's what we can see so far — how you tend to work, and what sits underneath that. It's a mirror to think with, not a verdict on you.")}
        </p>
        {/* The journey's door back to Establish. It used to hang off the
            source-coverage card; that card is gone, the door still matters. */}
        <Button asChild variant="outline" size="sm">
          <Link to={ROUTES.DIRECTION_SETTING.ESTABLISH}>{t("portrait.addWhatSMissing", "Add what's missing")}</Link>
        </Button>
      </header>

      {/* Provenance, shown ALWAYS — see ProvenanceNote. */}
      <ProvenanceNote sources={portrait.sources ?? {}} className="max-w-3xl" />

      {compact ? (
        <SelfPortraitView
          portrait={portrait}
          source={DIRECTION_NARRATIVE_SOURCE}
          noPrismTitle={t("portrait.whatThisIsBuiltOn", "What this is built on so far")}
          noPrismAction={noPrismAction}
          corroboratingTitle={t("portrait.theOtherInstrumentsWeRead", "The other instruments we read")}
        />
      ) : (
        <>
          <SelfPortraitNarrative portrait={portrait} showAsk={false} source={DIRECTION_NARRATIVE_SOURCE} />

          {!portrait.prism ? (
            <PortraitNoPrism title={t("portrait.whatThisIsBuiltOn", "What this is built on so far")} headline={portrait.headline}>
              {noPrismAction}
            </PortraitNoPrism>
          ) : (
            <PortraitDimensions
              prism={portrait.prism}
              title={t("portrait.whatSitsUnderneathThat", "What sits underneath that")}
            />
          )}

          <PortraitCorroborating
            instruments={portrait.corroborating}
            title={t("portrait.theOtherInstrumentsWeRead", "The other instruments we read")}
          />

          <PortraitAnchorNote />
        </>
      )}
    </div>
  )
}
