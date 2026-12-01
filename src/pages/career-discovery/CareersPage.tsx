import { useTranslation } from "react-i18next"
import { Card, CardContent } from "@/components/ui/card"
import { discoveryErrorMessage, useDiscoveryCareers } from "@/hooks/career-discovery/useCareerDiscovery"
import { DiscoveryError, DiscoveryLoading, NoticeCard, StageHeader } from "./DiscoveryParts"
import { useDiscoveryContext } from "./discoveryContext"
import { withPrism } from "@/lib/withPrism"

export default function CareersPage() {
  const { t, i18n } = useTranslation("careerDiscoveryPages")
  const isEnglish = (i18n.language ?? "en").toLowerCase().startsWith("en")
  const { journey } = useDiscoveryContext()
  const { data, isLoading, isError, error } = useDiscoveryCareers(journey.mayProceed)
  if (isLoading) return <DiscoveryLoading label={t("careersLoading", "Ranking career areas")} />
  if (isError || !data) return <DiscoveryError message={discoveryErrorMessage(error)} />
  return (
    <div className="space-y-6">
      <StageHeader
        title={t("careersTitle", "Career areas")}
        lead={t(
          "careersLead",
          "Kinds of work ranked against how you're wired. Closer is a better natural fit — not the only thing you can do."
        )}
      />
      {data.families.length === 0 ? (
        <NoticeCard title={t("careersEmptyTitle", "Nothing to rank yet")}>
          {/* CC-1: the server's `note` is English-only copy; the translated key says the same thing. */}
          <p>{withPrism(t("careersEmptyBody", "Add your PRISM and your career areas will appear here."))}</p>
        </NoticeCard>
      ) : (
        <ol className="space-y-3">
          {data.families.map((f, i) => (
            <li key={f.family}>
              <Card>
                <CardContent className="flex items-center justify-between gap-3 p-4 text-sm">
                  <span className="font-medium">
                    {i + 1}. {f.family}
                  </span>
                  <span className="text-muted-foreground">{t("careersNaturalFit", { defaultValue: "{{percent}}% natural fit", percent: Math.round(f.affinity) })}</span>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      )}
      {/* CC-1: with a ranking, `note` is the server's fixed decision-support line, English only.
          It has no translation, so it is shown to English readers only; the lead above says the same in every language. */}
      {data.families.length > 0 && data.note && isEnglish ? (
        <p className="max-w-3xl text-xs text-muted-foreground">{data.note}</p>
      ) : null}
    </div>
  )
}
