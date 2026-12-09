/**
 * Home's PRISM reading, as a compact index.
 *
 * The long "My PRISM reading" tile is replaced by a heading, an intro
 * line and one row per section (name, plain count, strongest behaviour and,
 * when the backend supplies it, what that band means). Every row, and the
 * Open full reading button, opens the FULL reading in a dialog, sections
 * collapsed and the chosen one expanded, so every scale and the not-measured
 * note stay reachable.
 *
 * Section names and counts come from the same `useMyFullPrism` data (same
 * query key, so one request) and the same grouping the full reading uses.
 *
 * Anything other than a readable profile (loading, error, no report, a
 * conflicted profile) renders the full reading tile exactly as before, so those
 * states, including the conflict refusal, are unchanged.
 */
import { useState } from "react"
import { Brain, ChevronRight } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useMyFullPrism } from "@/hooks/me/useMyDevelopment"
import { withPrism } from "@/lib/withPrism"
import MyPrismReadingSection from "@/components/user/development/MyPrismReadingSection"
import { groupScales, QUADRANT_SECTION, strongestTrait } from "@/components/user/development/prismReadingGroups"

export default function HomePrismIndex() {
  const { t, i18n } = useTranslation("studioUi")
  const profile = useMyFullPrism()
  const data = profile.data ?? null
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<string | null>(null)

  const readable = !profile.isError && !!data && data.hasData && !data.isConflicted
  if (!readable || !data) return <MyPrismReadingSection />

  const quadrantCount = Object.keys(data.colours ?? {}).length
  const prefix = "user.developmentMyPrismReadingSection."
  const sections: { key: string; title: string; count: number; best: ReturnType<typeof strongestTrait> }[] = []
  if (quadrantCount > 0) {
    sections.push({
      key: QUADRANT_SECTION,
      title: t(prefix + "yourQuadrantMeans", { defaultValue: "Your quadrant means" }),
      count: quadrantCount,
      best: null,
    })
  }
  for (const [group, scales] of groupScales(data.scales ?? [])) {
    sections.push({ key: group, title: group, count: scales.length, best: strongestTrait(scales) })
  }

  const show = (key: string | null) => {
    setSection(key)
    setOpen(true)
  }
  // Plural form picked here (not via `count`) so the English fallback and the
  // per-language forms (pl/cs have few/many) resolve the same way everywhere.
  const scoreCount = (n: number) => {
    const cat = new Intl.PluralRules(i18n?.language || "en").select(n)
    return t(`${prefix}scoreCount_${cat}`, {
      count: n,
      defaultValue: n === 1 ? "{{count}} score" : "{{count}} scores",
    })
  }
  const heading = t(prefix + "behavioralMap", { defaultValue: "PRISM behavioral map" })

  return (
    <>
      <Card id="my-prism" className="shadow-sm scroll-mt-20" data-testid="home-prism-index">
        <CardHeader className="space-y-1 text-left">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Brain className="h-4 w-4" aria-hidden="true" />
            {withPrism(heading)}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {t(prefix + "indexIntro", { defaultValue: "How you prefer to think and work. Tap a section to read it." })}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="flex flex-col gap-2">
            {sections.map((s) => {
              const band = s.best?.scale.band
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => show(s.key)}
                    className="group flex w-full items-start justify-between gap-3 rounded-md border px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-medium break-words">{s.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {scoreCount(s.count)}
                        </span>
                      </span>
                      {s.best && (
                        <span className="mt-1 block text-xs">
                          {t(prefix + "strongest", { label: s.best.scale.label || s.best.scale.key, defaultValue: "Strongest: {{label}}" })}
                          <span className="font-medium"> · {Math.round(s.best.score)}</span>
                        </span>
                      )}
                      {band && (
                        <span className="mt-0.5 block text-xs text-muted-foreground" title={s.best?.scale.measures ?? undefined}>
                          <span className="font-medium text-foreground">{band.label}</span>
                          {band.meaning ? ` — ${band.meaning}` : ""}
                        </span>
                      )}
                    </span>
                    <ChevronRight
                      className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              )
            })}
          </ul>
          <Button size="sm" variant="outline" onClick={() => show(null)}>
            {t(prefix + "openFullReading", { defaultValue: "Open full reading" })}
          </Button>
        </CardContent>
      </Card>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {withPrism(t("user.developmentMyPrismReadingSection.myPrismReading", { defaultValue: "My PRISM reading" }))}
            </DialogTitle>
          </DialogHeader>
          <MyPrismReadingSection collapsible initialOpenSection={section} />
        </DialogContent>
      </Dialog>
    </>
  )
}
