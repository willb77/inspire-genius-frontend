import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  discoveryErrorMessage,
  useDiscoveryLocalPays,
  useDiscoveryPays,
} from "@/hooks/career-discovery/useCareerDiscovery"
import { US_STATES, type LocalAreaPay } from "@/types/career-discovery"
import { DiscoveryError, DiscoveryLoading, PayRange, StageHeader } from "./DiscoveryParts"
import { useDiscoveryContext } from "./discoveryContext"

export default function PaysPage() {
  const { t } = useTranslation("careerDiscoveryPages")
  const { journey } = useDiscoveryContext()
  // F3: the chosen state lives in this page only. It is sent for the lookup and never stored.
  const [state, setState] = useState("")
  const { data, isLoading, isError, error } = useDiscoveryPays(journey.mayProceed)
  const offered = !!data?.localPay?.available
  const local = useDiscoveryLocalPays(state, journey.mayProceed && offered)
  if (isLoading) return <DiscoveryLoading label={t("paysLoading", "Loading pay ranges")} />
  if (isError || !data) return <DiscoveryError message={discoveryErrorMessage(error)} />
  const showLocal = offered && !!state
  const stateName = local.data?.localPay?.stateName || US_STATES.find((s) => s.value === state)?.label || state
  return (
    <div className="space-y-6">
      <StageHeader
        title={t("paysTitle", "What it pays")}
        lead={
          data.ranked
            ? t("paysLeadRanked", "Pay for your top career areas.")
            : t("paysLeadUnranked", "Pay across every career area — add your PRISM to rank them for you.")
        }
      />
      {offered ? (
        <label className="flex max-w-md flex-col gap-1 text-sm">
          <span className="font-medium">{t("payStateLabel", "Pay in your state (or any other state)")}</span>
          <select
            className="rounded-md border bg-background px-3 py-2"
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">{t("payChooseState", "Choose a state")}</option>
            {US_STATES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">
            {t("payStateNote", "Used only to look up pay. It isn't saved.")}
          </span>
        </label>
      ) : null}
      {showLocal && local.isError ? (
        <DiscoveryError
          message={t("payLocalFailed", "Pay in this state couldn't be loaded. The United States figures still stand.")}
        />
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {data.areas.map((a) => {
          const here = local.data?.areas.find((x) => x.family === a.family)?.local
          return (
            <Card key={a.family}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{a.family}</CardTitle>
              </CardHeader>
              <CardContent className={showLocal ? "space-y-3" : undefined}>
                {showLocal ? (
                  <p className="text-xs font-medium">{t("payUnitedStates", "United States")}</p>
                ) : null}
                <PayRange range={a.range} />
                {showLocal && !local.isError ? (
                  <LocalPay
                    stateName={stateName}
                    loading={local.isLoading}
                    loadingLabel={t("payLocalLoading", "Loading pay in {{state}}", { state: stateName })}
                    pay={here}
                  />
                ) : null}
              </CardContent>
            </Card>
          )
        })}
      </div>
      {data.note ? <p className="max-w-3xl text-xs text-muted-foreground">{data.note}</p> : null}
    </div>
  )
}

/** One area's pay in the chosen state: the range when there is one, and the server's note saying what it spans or why there is none. */
function LocalPay({
  stateName,
  loading,
  loadingLabel,
  pay,
}: {
  stateName: string
  loading: boolean
  loadingLabel: string
  pay: LocalAreaPay | null | undefined
}) {
  if (loading) return <p className="text-xs text-muted-foreground">{loadingLabel}</p>
  if (!pay) return null
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium">{stateName}</p>
      {pay.range ? <PayRange range={pay.range} /> : null}
      {pay.note ? <p className="text-xs text-muted-foreground">{pay.note}</p> : null}
    </div>
  )
}
