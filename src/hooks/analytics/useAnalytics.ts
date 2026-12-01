import { useQuery } from "@tanstack/react-query"
import { getUserAnalytics, getManagerAnalytics, getCompanyAnalytics, getPractitionerAnalytics, getDistributorAnalytics, getPlatformAnalytics } from "@/services/analytics/analytics.service"

export function useUserAnalytics() {
  return useQuery({ queryKey: ["analytics-user"], queryFn: async () => { const r = await getUserAnalytics(); return r.data?.data } })
}
export function useManagerAnalytics() {
  return useQuery({ queryKey: ["analytics-manager"], queryFn: async () => { const r = await getManagerAnalytics(); return r.data?.data } })
}
const COMPANY_SNAKE_TO_CAMEL: Record<string, string> = {
  total_users: "totalUsers",
  active_users: "activeUsers",
  avg_prism_score: "avgPrismScore",
  training_completion: "trainingCompletion",
}

/**
 * dashboard-service answers in snake_case; consumers read camelCase. Map the four
 * known summary keys and pass anything else through untouched. A camelCase key
 * already present wins, so a backend that later aliases its output is not
 * double-mapped.
 */
export function normalizeCompanyAnalytics(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const mapped = COMPANY_SNAKE_TO_CAMEL[k]
    if (mapped === undefined) out[k] = v
    else if (!(mapped in (raw as Record<string, unknown>))) out[mapped] = v
  }
  return out
}

export function useCompanyAnalytics() {
  return useQuery({ queryKey: ["analytics-company"], queryFn: async () => { const r = await getCompanyAnalytics(); return normalizeCompanyAnalytics(r.data?.data) } })
}
export function usePractitionerAnalytics() {
  return useQuery({ queryKey: ["analytics-practitioner"], queryFn: async () => { const r = await getPractitionerAnalytics(); return r.data?.data } })
}
export function useDistributorAnalytics() {
  return useQuery({ queryKey: ["analytics-distributor"], queryFn: async () => { const r = await getDistributorAnalytics(); return r.data?.data } })
}
export function usePlatformAnalytics() {
  return useQuery({ queryKey: ["analytics-platform"], queryFn: async () => { const r = await getPlatformAnalytics(); return r.data?.data } })
}
