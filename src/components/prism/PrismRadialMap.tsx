/**
 * PRISM Radial Map — the one shared PRISM behavioural map, rendered as
 * self-contained inline SVG, with a compact score panel under it.
 *
 * Reproduces PRISM's own circular map: four colour quadrants (Gold top-left,
 * Green top-right, Blue bottom-right, Red bottom-left), eight behaviour spokes,
 * grid rings at 35/65/75/100. Used by every PRISM map display: Home, the Prism
 * Data menu, the Lumen Self-Portrait and the Development Studio member page.
 *
 * Score panel (bottom right of the tile): one ROW per layer — Underlying,
 * Adaptive, Consistent — and one COLUMN per behaviour. A checkbox left of each
 * row draws/hides that layer's polygon; a "Show scores" toggle shows/hides the
 * numbers. DEFAULT: every layer that has data is drawn (a layer with no data is
 * a disabled row showing "—", never a guess). `adapted` / `consistent` are
 * optional, so a backend that does not send them yields an Underlying-only map.
 *
 * The SVG uses no external fonts/images/CSS, so it survives the print/PDF
 * export path unchanged — matching the agent-engine's `prism_map.py` contract.
 */
import { useState, type JSX } from "react"
import { useTranslation } from "react-i18next"
import { BEHAVIOUR_CONFIG, QUADRANT_CONFIG } from "@/constants/prism"
import type {
  PrismDimension,
  PrismDimensionId,
  PrismQuadrantId,
} from "@/types/development"
import { cn } from "@/lib/utils"
import { withPrism } from "@/lib/withPrism"

/** One of the four profile layers PRISM overlays on the map. */
type LayerKey = "underlying" | "adapted" | "consistent" | "blueprint"

const LAYER_STYLE: Record<
  LayerKey,
  { label: string; stroke: string; dash?: string; width: number }
> = {
  underlying: { label: "Underlying", stroke: "#E53E3E", width: 2.6 },
  adapted: { label: "Adaptive", stroke: "#7C3AED", dash: "8 5", width: 2.4 },
  consistent: { label: "Consistent", stroke: "#2B6CB0", width: 2.4 },
  blueprint: { label: "Blueprint", stroke: "#2F855A", width: 2.2 },
}

/** Quadrant rim colour (from the shared config) + a light centre for the fill gradient. */
const QUAD_FILL: Record<PrismQuadrantId, { rim: string; mid: string }> = {
  1: { rim: QUADRANT_CONFIG[1].color, mid: "#DFF3E6" }, // Green (top-right)
  2: { rim: QUADRANT_CONFIG[2].color, mid: "#DCEEFB" }, // Blue  (bottom-right)
  3: { rim: QUADRANT_CONFIG[3].color, mid: "#FBE0DF" }, // Red   (bottom-left)
  4: { rim: QUADRANT_CONFIG[4].color, mid: "#FBF3D3" }, // Gold  (top-left)
}

// Behaviour id → screen quadrant (matches the real map & BEHAVIOUR_CONFIG):
//   Green ids 1,2 → 0–90° (top-right)   Blue  ids 3,4 → 90–180° (bottom-right)
//   Red   ids 5,6 → 180–270° (bottom-left) Gold ids 7,8 → 270–360° (top-left)
const QUAD_SPAN: Record<PrismQuadrantId, [number, number]> = {
  1: [0, 90],
  2: [90, 180],
  3: [180, 270],
  4: [270, 360],
}

const IDS: PrismDimensionId[] = [1, 2, 3, 4, 5, 6, 7, 8]
const RINGS = [35, 65, 75, 100] as const

/**
 * ONE size for every placement (Home dialog, Prism Data menu, Studio member
 * page, Lumen Self-Portrait). Before this the wheel was 264px in one place and
 * up to 760px (taller than the screen) in another, so the numbers and the
 * checkboxes were either tiny or off the bottom of the dialog. The tile is at
 * most MAP_TILE_PX wide, and the wheel is also capped by the viewport height so
 * the wheel AND its score panel fit together without scrolling the wheel away.
 */
const MAP_TILE_PX = 540
const WHEEL_VIEWPORT_VH = 50
/**
 * Walk F4: 20 units of side gutter either side of the original 560-wide box, so
 * the behaviour labels outside the rim ("Supporting", start-anchored at the
 * right) are never cut off by the viewBox edge when the column is narrow. The
 * wheel stays centred (CX unchanged).
 */
const VIEWBOX_PAD_X = 20
const VIEWBOX_W = 560 + 2 * VIEWBOX_PAD_X
const VIEWBOX_H = 540
const VIEWBOX =`${-VIEWBOX_PAD_X} 0 ${VIEWBOX_W} ${VIEWBOX_H}`
/**
 * Wheel width = height x (viewBox width / height). With the ratio derived from
 * the viewBox, a height-capped wheel is exactly WHEEL_VIEWPORT_VH tall and the
 * drawn circle is the same size it was before the gutter was added.
 */
const WHEEL_ASPECT = (VIEWBOX_W / VIEWBOX_H).toFixed(4)

const CX = 280
const CY = 280
const R = 210

/** Behaviour id → angle (deg, clockwise from 12 o'clock). Two per 90° quadrant. */
function angleFor(id: PrismDimensionId): number {
  return (id - 1) * 45 + 22.5
}

function point(angleDeg: number, radius: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180
  return [CX + radius * Math.sin(a), CY - radius * Math.cos(a)]
}

function wedgePath(span: [number, number]): string {
  const [x0, y0] = point(span[0], R)
  const [x1, y1] = point(span[1], R)
  return `M ${CX} ${CY} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`
}

/** Score keyed by behaviour id for one layer, for O(1) polygon lookup. */
function byId(dims: PrismDimension[] | undefined): Map<PrismDimensionId, number> {
  const m = new Map<PrismDimensionId, number>()
  for (const d of dims ?? []) m.set(d.id, d.score)
  return m
}

function polygon(
  scores: Map<PrismDimensionId, number>,
  style: (typeof LAYER_STYLE)[LayerKey],
): JSX.Element[] {
  const pts: string[] = []
  const dots: JSX.Element[] = []
  for (const id of IDS) {
    const raw = scores.get(id) ?? 0
    const v = Math.max(0, Math.min(raw, 100))
    const [x, y] = point(angleFor(id), (R * v) / 100)
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
    dots.push(
      <circle key={`${style.label}-${id}`} cx={x} cy={y} r={3.2} fill={style.stroke} />,
    )
  }
  return [
    <polygon
      key={`${style.label}-poly`}
      points={pts.join(" ")}
      fill="none"
      stroke={style.stroke}
      strokeWidth={style.width}
      strokeDasharray={style.dash}
      strokeLinejoin="round"
    />,
    ...dots,
  ]
}

export type PrismRadialMapProps = {
  /** The primary (Underlying) layer — the 8 behaviours, score 0–100. Required. */
  underlying: PrismDimension[]
  /** Optional layers; their rows enable (and polygons draw) when supplied. */
  adapted?: PrismDimension[]
  consistent?: PrismDimension[]
  blueprint?: PrismDimension[]
  /**
   * @deprecated No effect. Every placement now uses the same size so the map
   * reads the same everywhere (Bill, 2026-12-01). Kept so existing callers
   * still compile.
   */
  compact?: boolean
}

/** Back-to-front, so the Underlying polygon sits on top. */
const DRAW_ORDER: LayerKey[] = ["blueprint", "consistent", "adapted", "underlying"]
/** The three rows of the score panel, in reading order. */
const ROW_ORDER = ["underlying", "adapted", "consistent"] as const

export function PrismRadialMap({
  underlying,
  adapted,
  consistent,
  blueprint,
}: PrismRadialMapProps): JSX.Element {
  const { t } = useTranslation("prismUi")
  const layers: Record<LayerKey, PrismDimension[] | undefined> = {
    underlying,
    adapted,
    consistent,
    blueprint,
  }
  const hasData = (k: LayerKey): boolean => (layers[k]?.length ?? 0) > 0
  // Default: every layer with data is drawn. State holds only the layers the
  // viewer has switched OFF, so data arriving later is drawn without a reset.
  const [hidden, setHidden] = useState<ReadonlySet<LayerKey>>(new Set())
  const [showScores, setShowScores] = useState(true)
  const drawn = DRAW_ORDER.filter((k) => hasData(k) && (k === "blueprint" || !hidden.has(k)))

  // Literal keys (not a template) so the prismUi key-usage guard can see them.
  const layerLabel = (k: LayerKey): string => {
    switch (k) {
      case "underlying":
        return t("radialMap.layer.underlying", { defaultValue: "Underlying" })
      case "adapted":
        return t("radialMap.layer.adapted", { defaultValue: "Adaptive" })
      case "consistent":
        return t("radialMap.layer.consistent", { defaultValue: "Consistent" })
      default:
        return LAYER_STYLE[k].label
    }
  }
  const toggleLayer = (k: LayerKey): void =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })

  return (
    <div
      className="mx-auto flex w-full flex-col gap-3"
      style={{ maxWidth: `${MAP_TILE_PX}px` }}
      data-testid="prism-map-tile"
    >
      <div
        className="mx-auto"
        style={{ width: `min(100%, calc(${WHEEL_VIEWPORT_VH}vh * ${WHEEL_ASPECT}))` }}
        data-testid="prism-radial-map"
      >
        <svg
          viewBox={VIEWBOX}
          width="100%"
          role="img"
          aria-label={t("radialMap.ariaLabel", {
            defaultValue:
              "PRISM behavioral map — radial wheel with your profile plotted across the eight behaviours.",
          })}
        >
          <defs>
            {IDS.filter((id) => id % 2 === 1).map((id) => {
              const q = BEHAVIOUR_CONFIG[id].quadrant as PrismQuadrantId
              const { rim, mid } = QUAD_FILL[q]
              return (
                <radialGradient id={`prism-quad-${q}`} key={q} cx="50%" cy="50%" r="75%">
                  <stop offset="0%" stopColor={mid} />
                  <stop offset="100%" stopColor={rim} />
                </radialGradient>
              )
            })}
          </defs>

          {/* Colour quadrant wedges */}
          {(Object.keys(QUAD_SPAN) as unknown as PrismQuadrantId[]).map((q) => (
            <path key={`wedge-${q}`} d={wedgePath(QUAD_SPAN[q])} fill={`url(#prism-quad-${q})`} />
          ))}

          {/* Quadrant boundary axes (white) */}
          {[0, 90, 180, 270].map((a) => {
            const [x, y] = point(a, R)
            return (
              <line key={`axis-${a}`} x1={CX} y1={CY} x2={x} y2={y} stroke="#FFFFFF" strokeWidth={2} />
            )
          })}

          {/* Grid rings + labels */}
          {RINGS.map((ring) => {
            const rr = (R * ring) / 100
            const solid = ring === 100
            return (
              <g key={`ring-${ring}`}>
                <circle
                  cx={CX}
                  cy={CY}
                  r={rr}
                  fill="none"
                  stroke={solid ? "#8A94A6" : "#4A5568"}
                  strokeWidth={1}
                  strokeDasharray={solid ? undefined : "4 4"}
                  opacity={0.7}
                />
                {!solid && (
                  <text x={CX + 4} y={CY - rr + 4} fontSize={11} fill="#2D3748">
                    {ring}
                  </text>
                )}
              </g>
            )
          })}

          {/* Behaviour labels just outside the rim */}
          {IDS.map((id) => {
            const [lx, ly] = point(angleFor(id), R + 22)
            const anchor = lx < CX - 12 ? "end" : lx > CX + 12 ? "start" : "middle"
            return (
              <text
                key={`label-${id}`}
                x={lx}
                y={ly}
                textAnchor={anchor}
                fontSize={14}
                fill="#1A202C"
              >
                {BEHAVIOUR_CONFIG[id].label}
              </text>
            )
          })}

          {/* Profile layer polygons (back-to-front) */}
          {drawn.map((k) => (
            <g key={`layer-${k}`} data-testid={`prism-layer-${k}`}>
              {polygon(byId(layers[k]), LAYER_STYLE[k])}
            </g>
          ))}
        </svg>
      </div>

      {/* Score panel — bottom right of the tile, as wide as the wheel so it
          lines up with it. Rows = layers, columns = the eight behaviours. It is
          also the text equivalent of the wheel. Column headings are set
          vertically so eight columns fit the tile width at a readable size. */}
      <div
        className="w-full rounded-md border bg-white/80 p-2 text-xs"
        data-testid="prism-score-panel"
      >
        <div className="mb-1.5 flex items-center justify-end">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-slate-700">
            <input
              type="checkbox"
              className="size-4 cursor-pointer accent-slate-700"
              checked={showScores}
              onChange={(e) => setShowScores(e.target.checked)}
              data-testid="prism-scores-toggle"
            />
            {t("radialMap.showScores", { defaultValue: "Show scores" })}
          </label>
        </div>
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">
            {withPrism(t("radialMap.tableCaption", { defaultValue: "PRISM 8-dimension scores (text equivalent of the radial map)." }))}
          </caption>
          <colgroup>
            <col style={{ width: "7.75rem" }} />
            {IDS.map((id) => (
              <col key={`col-${id}`} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="px-1 py-0.5 text-left font-medium text-slate-500">
                <span className="sr-only">{t("radialMap.colLayer", { defaultValue: "Layer" })}</span>
              </th>
              {IDS.map((id) => {
                const q = BEHAVIOUR_CONFIG[id].quadrant as PrismQuadrantId
                return (
                  <th
                    key={`h-${id}`}
                    scope="col"
                    className="h-[4.75rem] px-0 pb-1 align-bottom text-[11px] font-medium text-slate-700"
                    style={{ borderBottom: `3px solid ${QUADRANT_CONFIG[q].color}` }}
                    title={`${BEHAVIOUR_CONFIG[id].label} (${QUADRANT_CONFIG[q].label})`}
                  >
                    <span
                      className="mx-auto inline-block rotate-180 whitespace-nowrap"
                      style={{ writingMode: "vertical-rl" }}
                    >
                      {BEHAVIOUR_CONFIG[id].label}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {ROW_ORDER.map((k) => {
              const available = hasData(k)
              const scores = byId(layers[k])
              const label = layerLabel(k)
              return (
                <tr
                  key={`r-${k}`}
                  data-testid={`prism-row-${k}`}
                  title={available ? undefined : t("radialMap.notAvailable", { defaultValue: "Not available" })}
                  className={cn("border-b last:border-b-0", available ? undefined : "text-slate-400")}
                >
                  <th scope="row" className="px-1 py-1.5 text-left text-[13px] font-medium">
                    <label className={cn("inline-flex items-center gap-1.5", available && "cursor-pointer")}>
                      <input
                        type="checkbox"
                        className="size-4 cursor-pointer accent-slate-700 disabled:cursor-not-allowed"
                        checked={available && !hidden.has(k)}
                        disabled={!available}
                        onChange={() => toggleLayer(k)}
                        aria-label={t("radialMap.showLayer", { defaultValue: "Show {{layer}} on the map", layer: label })}
                        data-testid={`prism-layer-toggle-${k}`}
                      />
                      <span
                        className="inline-block h-0.5 w-4 shrink-0"
                        style={{
                          backgroundColor: LAYER_STYLE[k].dash ? "transparent" : LAYER_STYLE[k].stroke,
                          borderTop: LAYER_STYLE[k].dash ? `2px dashed ${LAYER_STYLE[k].stroke}` : undefined,
                        }}
                        aria-hidden="true"
                      />
                      {label}
                    </label>
                  </th>
                  {IDS.map((id) => {
                    const v = scores.get(id)
                    return (
                      <td key={`c-${k}-${id}`} className="px-0 py-1.5 text-center text-[13px] tabular-nums">
                        {!available ? "—" : showScores ? (v ?? "—") : ""}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
        {ROW_ORDER.some((k) => !hasData(k)) ? (
          // Say why a row is greyed out instead of leaving a silent dash: a
          // layer exists only where that person's report carries it.
          <p className="mt-1.5 text-[11px] text-slate-500" data-testid="prism-layers-missing">
            {ROW_ORDER.filter((k) => !hasData(k))
              .map((k) => `${layerLabel(k)}: ${t("radialMap.notAvailable", { defaultValue: "Not available" })}`)
              .join(" · ")}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export default PrismRadialMap
