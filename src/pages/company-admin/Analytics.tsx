import { useCallback, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import CompanyAdminLayout from "@/layouts/CompanyAdminLayout"
import { isHouseStyleOn } from "@/lib/house/areaSwitch"
import { CompanyAdminHub } from "./house/CompanyAdminHub"
import { ANALYTICS_HUB } from "./house/hubs"
import {
  EngagementChart,
  GoalsBreakdownChart,
  CostTrendChart,
  UtilizationAreaChart,
  type GoalsBreakdownDatum,
} from "@/components/analytics/charts"
import { Button } from "@/components/ui/button"
import { FileJson, FileSpreadsheet, Info } from "lucide-react"
import { toast } from "sonner"
import { useCompanyAnalytics as useCompanyAnalyticsHook } from "@/hooks/analytics/useAnalytics"

type DeptRow = { dept: string; engagement: number; training: number; prism: number }
const LICENSE_COLORS = ["#10B981", "#e5e7eb", "#3B5BFF"]

function download(content: string, name: string, type: string) {
  const b = new Blob([content], { type }); const u = URL.createObjectURL(b)
  const a = document.createElement("a"); a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u)
}

/** RM-5: with the company-admin house switch on, this page is the Analytics tab of the Analytics hub. */
function AnalyticsHubFrame({ children }: { children: ReactNode }) {
  return (
    <CompanyAdminHub hub={ANALYTICS_HUB} active="analytics">
      {children}
    </CompanyAdminHub>
  )
}

export default function CompanyAdminAnalytics() {
  const { t } = useTranslation("companyAdminPages")
  // House style (area `company-admin`): display only. Off, the page renders unchanged.
  const house = isHouseStyleOn("company-admin")
  const Frame = house ? AnalyticsHubFrame : CompanyAdminLayout
  const { data: analyticsData, isLoading, error, refetch } = useCompanyAnalyticsHook()

  const ad = analyticsData as {
    dept?: DeptRow[];
    engagement?: { month: string; pct: number }[];
    license?: GoalsBreakdownDatum[];
    costTrend?: { month: string; cost: number }[];
  } | undefined

  // No invented data: when the backend sends no series the chart shows its empty state.
  const DEPT = ad?.dept
  const ENGAGEMENT = ad?.engagement
  const LICENSE = ad?.license
  const COST_TREND = ad?.costTrend
  const noData = <p className="text-[13px] text-[#6b7280]">{t("analyticsNoData", { defaultValue: "No data yet." })}</p>

  const exportCSV = useCallback(() => { if (!DEPT?.length) { toast.info(t("analyticsNothingToExport", { defaultValue: "Nothing to export yet." })); return } download("dept,engagement,training,prism\n" + DEPT.map((d) => `${d.dept},${d.engagement},${d.training},${d.prism}`).join("\n"), "company-analytics.csv", "text/csv"); toast.success(t("analyticsExportedCsv", { defaultValue: "Exported CSV" })) }, [DEPT, t])
  const exportJSON = useCallback(() => { if (!DEPT?.length) { toast.info(t("analyticsNothingToExport", { defaultValue: "Nothing to export yet." })); return } download(JSON.stringify(DEPT, null, 2), "company-analytics.json", "application/json"); toast.success(t("analyticsExportedJson", { defaultValue: "Exported JSON" })) }, [DEPT, t])

  const errorString = error ? t("analyticsLoadFailed", { defaultValue: "Failed to load analytics data." }) : undefined

  return (
    <Frame>
      {/* Placeholder Data Notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
        <p className="text-[13px] text-amber-800">
          {t("analyticsNoDataNotice", { defaultValue: "Live department, engagement, license and cost-trend reporting is in progress. Charts stay empty until real data exists." })}
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 py-2 mb-4 text-[13px] text-[#EF4444]">
          {t("analyticsLoadFailed", { defaultValue: "Failed to load analytics data." })}
          <button onClick={() => void refetch()} className="underline ml-1 text-[#3B5BFF]">{t("retry", { defaultValue: "Retry" })}</button>
        </div>
      )}

      <div className="flex items-center justify-between mb-5">
        {house ? (
          // RM-5: inside the Analytics hub, the hub header names the page.
          <span />
        ) : (
        <div>
          <h1 className="text-xl font-bold text-[#111827]">{t("analyticsTitle", { defaultValue: "Company Analytics" })}</h1>
          <p className="text-[13px] text-[#6b7280]">{t("analyticsSubtitle", { defaultValue: "Organization-level engagement, training, and cost metrics." })}</p>
        </div>
        )}
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="gap-1" onClick={exportJSON}><FileJson className="w-4 h-4" />JSON</Button>
          <Button variant="outline" size="sm" className="gap-1" onClick={exportCSV}><FileSpreadsheet className="w-4 h-4" />CSV</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <EngagementChart
          title={t("analyticsDeptComparison", { defaultValue: "Department Comparison" })}
          data={DEPT}
          xKey="dept"
          valueKey="engagement"
          loading={isLoading}
          error={errorString}
          emptyState={noData}
          height={220}
        />

        <UtilizationAreaChart
          title={t("analyticsEngagementTrend", { defaultValue: "Company Engagement Trend" })}
          data={ENGAGEMENT}
          xKey="month"
          series={[{ key: "pct", label: t("analyticsEngagementPct", { defaultValue: "Engagement %" }), color: "#3B5BFF" }]}
          loading={isLoading}
          error={errorString}
          emptyState={noData}
          height={220}
        />

        <GoalsBreakdownChart
          title={t("analyticsLicenseUtilization", { defaultValue: "License Utilization" })}
          data={LICENSE}
          colors={LICENSE_COLORS}
          loading={isLoading}
          error={errorString}
          emptyState={noData}
          height={200}
        />

        <CostTrendChart
          title={t("analyticsCostPerUserTrend", { defaultValue: "Cost per User Trend" })}
          data={COST_TREND}
          xKey="month"
          primary={{ key: "cost", label: t("analyticsPerUser", { defaultValue: "$/user" }), color: "#EF4444" }}
          loading={isLoading}
          error={errorString}
          emptyState={noData}
          height={200}
        />
      </div>
    </Frame>
  )
}
