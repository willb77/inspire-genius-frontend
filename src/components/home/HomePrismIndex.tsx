/**
 * Home's PRISM reading, as a compact index.
 *
 * The long "My PRISM reading" tile is replaced by a heading, a "Show scores"
 * button and the reading's own sections with their counts. Every section, and
 * the Show scores button, opens the FULL reading in a dialog, sections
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
import { Brain } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useMyFullPrism } from "@/hooks/me/useMyDevelopment"
import { withPrism } from "@/lib/withPrism"
import MyPrismReadingSection from "@/components/user/development/MyPrismReadingSection"
import { groupScales, QUADRANT_SECTION } from "@/components/user/development/prismReadingGroups"

export default function HomePrismIndex() {
  const { t } = useTranslation("studioUi")
  const profile = useMyFullPrism()
  const data = profile.data ?? null
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<string | null>(null)

  const readable = !profile.isError && !!data && data.hasData && !data.isConflicted
  if (!readable || !data) return <MyPrismReadingSection />

  const quadrantCount = Object.keys(data.colours ?? {}).length
  const sections: { key: string; title: string; label: string }[] = []
  if (quadrantCount > 0) {
    sections.push({
      key: QUADRANT_SECTION,
      title: t("user.developmentMyPrismReadingSection.yourQuadrantMeans", { defaultValue: "Your quadrant means" }),
      label: t("user.developmentMyPrismReadingSection.valueCount", { defaultValue: "{{n}} values", n: quadrantCount }),
    })
  }
  for (const [group, scales] of groupScales(data.scales ?? [])) {
    sections.push({
      key: group,
      title: group,
      label: t("user.developmentMyPrismReadingSection.scaleCount", { defaultValue: "{{n}} scales", n: scales.length }),
    })
  }

  const show = (key: string | null) => {
    setSection(key)
    setOpen(true)
  }
  const heading = t("user.developmentMyPrismReadingSection.behavioralMap", { defaultValue: "PRISM behavioral map" })

  return (
    <>
      <Card id="my-prism" className="shadow-sm scroll-mt-20" data-testid="home-prism-index">
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 text-left">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Brain className="h-4 w-4" aria-hidden="true" />
            {withPrism(heading)}
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => show(null)}>
            {t("user.developmentMyPrismReadingSection.showScores", { defaultValue: "Show scores" })}
          </Button>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sections.map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => show(s.key)}
                  className="flex w-full items-baseline justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  <span className="min-w-0 truncate font-medium">{s.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{s.label}</span>
                </button>
              </li>
            ))}
          </ul>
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
