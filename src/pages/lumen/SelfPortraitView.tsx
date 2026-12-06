import type { ReactNode } from "react"
import { useMyPrism } from "@/hooks/prism/useMyPrism"
import {
  PortraitAnchorNote,
  PortraitCorroborating,
  PortraitNoPrism,
} from "@/components/lumen/portrait"
import { PrismRadialMap } from "@/components/prism/PrismRadialMap"
import { BEHAVIOUR_CONFIG } from "@/constants/prism"
import type { PrismDimension, PrismDimensionId, PrismQuadrantId } from "@/types/development"
import type { PrismAnchor, PrismDimensionKey, SelfPortrait } from "@/types/lumen"
import type { PortraitNarrativeSource } from "@/hooks/lumen/portraitNarrativeSource"
import { cn } from "@/lib/utils"
import { SelfPortraitNarrative } from "./SelfPortraitNarrative"

const DIMENSION_IDS: Record<PrismDimensionKey, PrismDimensionId> = {
  innovating: 1,
  initiating: 2,
  supporting: 3,
  coordinating: 4,
  focusing: 5,
  delivering: 6,
  finishing: 7,
  evaluating: 8,
}

/** Anchor dimensions -> the wheel's layer shape, labels/quadrants from BEHAVIOUR_CONFIG. */
function toWheelLayer(prism: PrismAnchor): PrismDimension[] {
  const out: PrismDimension[] = []
  for (const [key, id] of Object.entries(DIMENSION_IDS) as [PrismDimensionKey, PrismDimensionId][]) {
    const score = prism.dimensions?.[key]
    if (score === undefined) continue
    out.push({
      id,
      label: BEHAVIOUR_CONFIG[id].label,
      score,
      quadrant: BEHAVIOUR_CONFIG[id].quadrant as PrismQuadrantId,
    })
  }
  return out
}

/**
 * The body of the Self-Portrait, shared by every page that shows it: the Brain
 * Map and the plain-language narrative side by side (2fr / 3fr from lg up,
 * stacked map-first below), the no-PRISM explanation, the corroborating
 * instruments and the anchor note.
 *
 * Extracted from `SelfPortrait` (GS-4, Dec 2026) so Lumen's page, the journey's
 * "Who I am" and Career Discovery's "Who I am" cannot drift into three
 * different pictures of one portrait. It renders no header, no heading and no
 * page padding: each page keeps its own voice and its own chrome and hands in
 * the portrait it already loaded. Router-free on purpose — Lumen's tests render
 * without one — so anything that needs a `<Link>` comes in as `noPrismAction`.
 *
 * Returns a fragment, so the host's own `space-y-*` still spaces its children.
 */
export function SelfPortraitView({
  portrait,
  source,
  noPrismTitle,
  noPrismAction,
  corroboratingTitle,
}: {
  portrait: SelfPortrait
  /** Which routes the narrative card reads; Lumen's when omitted. */
  source?: PortraitNarrativeSource
  noPrismTitle: string
  noPrismAction?: ReactNode
  corroboratingTitle: string
}) {
  // Adaptive and Consistent come from the growth service's own-PRISM read (the
  // same one Home uses); the portrait carries Underlying only. Read-only and
  // failure-tolerant: if it errors or has no layers, the map is Underlying-only.
  const myPrism = useMyPrism(true)
  const wheel = portrait.prism ? toWheelLayer(portrait.prism) : []
  const hasWheel = wheel.length > 0

  return (
    <>
      {/* Brain Map and "In plain language" side by side from lg up, stacked
          map-first below lg. `minmax(0, …)` columns and `min-w-0` cells so
          neither can widen the page. With no wheel the row stays one column
          and the narrative is full width. `showAsk={false}`: the question box
          is not part of this composition. */}
      <div
        data-testid="portrait-map-row"
        className={cn(
          "grid grid-cols-1 gap-4",
          hasWheel && "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start",
        )}
      >
        {hasWheel && (
          <div className="min-w-0" data-testid="portrait-map-cell">
            <PrismRadialMap underlying={wheel} adapted={myPrism.data?.adapted} consistent={myPrism.data?.consistent} />
          </div>
        )}
        <div className="min-w-0" data-testid="portrait-narrative-cell">
          <SelfPortraitNarrative portrait={portrait} showAsk={false} source={source} />
        </div>
      </div>

      {!portrait.prism ? (
        <PortraitNoPrism title={noPrismTitle} headline={portrait.headline}>
          {noPrismAction}
        </PortraitNoPrism>
      ) : null}

      <PortraitCorroborating instruments={portrait.corroborating} title={corroboratingTitle} />

      <PortraitAnchorNote />
    </>
  )
}
