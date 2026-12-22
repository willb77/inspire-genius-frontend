/**
 * Reading level slider (D-15, package P3).
 *
 * Five stops from "Simple" (Grade 6) to "Complex" (Postgraduate), saved
 * against the signed-in person on the agent engine. Unset means replies are
 * written the way they are today; "Use default" returns to that.
 *
 * Honest gating: the control renders ONLY when the server answers with
 * `enabled: true`. While loading, on a 404 (backend not deployed), on any
 * error, or with the platform switch off, it renders nothing — so the page
 * around it is exactly what it was before this existed, and nobody is offered
 * a setting that would do nothing.
 *
 * Saves on commit (pointer release / key press), never per drag tick. A failed
 * save snaps the slider back to what the server holds and says so.
 */
import { useState, type JSX } from "react"
import { useTranslation } from "react-i18next"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Slider } from "@/components/ui/slider"
import { useReadingLevel, useSaveReadingLevel } from "@/hooks/profile/useReadingLevel"
import { cn } from "@/lib/utils"
import type { ReadingLevelValue } from "@/types/profile/readingLevel"

const MIN = 1
const MAX = 5
/** Where the thumb rests while no level is set. The label says "Default", not this stop's name. */
const UNSET_POSITION: ReadingLevelValue = 3

const LEVEL_DEFAULTS: Record<ReadingLevelValue, string> = {
  1: "Grade 6",
  2: "Grade 9",
  3: "Grade 12",
  4: "Undergraduate",
  5: "Postgraduate",
}

function toLevel(n: number | undefined): ReadingLevelValue | null {
  if (typeof n !== "number" || !Number.isFinite(n)) return null
  const r = Math.round(n)
  return r >= MIN && r <= MAX ? (r as ReadingLevelValue) : null
}

export interface ReadingLevelSliderProps {
  /** `inline` sits in a toolbar row; `card` is a Settings section. */
  layout?: "inline" | "card"
  className?: string
}

export function ReadingLevelSlider({ layout = "inline", className }: ReadingLevelSliderProps): JSX.Element | null {
  const { t } = useTranslation("accountUi")
  const query = useReadingLevel()
  const save = useSaveReadingLevel()
  // The stop being dragged / saved; null = show what the server holds.
  const [draft, setDraft] = useState<ReadingLevelValue | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (query.data?.enabled !== true) return null

  const saved = query.data.level
  const shown = draft ?? saved
  const levelName = (lvl: ReadingLevelValue) =>
    t(`readingLevel.level${lvl}`, { defaultValue: LEVEL_DEFAULTS[lvl] })
  const currentName = shown ? levelName(shown) : t("readingLevel.default", { defaultValue: "Default" })
  const title = t("readingLevel.title", { defaultValue: "Reading level" })

  const persist = (level: ReadingLevelValue | null) => {
    setError(null)
    save.mutate(
      { level },
      {
        onSuccess: () => setDraft(null),
        onError: () => {
          setDraft(null)
          setError(
            t("readingLevel.saveFailed", {
              defaultValue: "Could not save your reading level. It has not changed.",
            }),
          )
        },
      },
    )
  }

  const onCommit = (values: number[]) => {
    const level = toLevel(values[0])
    if (level === null) return
    if (level === saved) {
      setDraft(null)
      return
    }
    setDraft(level)
    persist(level)
  }

  const control = (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {layout === "inline" ? (
          <span className="text-sm font-medium text-muted-foreground">{title}</span>
        ) : null}
        <span className="text-xs text-muted-foreground" aria-hidden="true">
          {t("readingLevel.simple", { defaultValue: "Simple" })}
        </span>
        <Slider
          className={layout === "inline" ? "w-32 sm:w-40" : "w-full max-w-xs"}
          min={MIN}
          max={MAX}
          step={1}
          value={[shown ?? UNSET_POSITION]}
          onValueChange={(v) => {
            const level = toLevel(v[0])
            if (level !== null) setDraft(level)
          }}
          onValueCommit={onCommit}
          disabled={save.isPending}
          thumbProps={{
            "aria-label": title,
            "aria-valuetext": currentName,
          }}
          data-testid="reading-level-slider"
        />
        <span className="text-xs text-muted-foreground" aria-hidden="true">
          {t("readingLevel.complex", { defaultValue: "Complex" })}
        </span>
        <span className="text-sm font-semibold" data-testid="reading-level-current">
          {currentName}
        </span>
        <button
          type="button"
          className="text-xs text-primary underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
          onClick={() => persist(null)}
          disabled={saved === null || save.isPending}
        >
          {t("readingLevel.useDefault", { defaultValue: "Use default" })}
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )

  if (layout === "card") {
    return (
      <Card className={cn("shadow-sm", className)} data-testid="reading-level-card">
        <CardHeader className="text-left">
          <CardTitle className="text-lg font-semibold">{title}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t("readingLevel.description", {
              defaultValue: "How simply or richly Meridian writes its replies to you.",
            })}
          </p>
        </CardHeader>
        <CardContent className="text-left">{control}</CardContent>
      </Card>
    )
  }

  return (
    <div className={className} data-testid="reading-level-inline">
      {control}
    </div>
  )
}

export default ReadingLevelSlider
