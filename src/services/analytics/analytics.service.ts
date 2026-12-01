import { api } from "@/lib/axios"
import type { BaseApiResponse } from "@/types/api"

export function getUserAnalytics() {
  return api.get<BaseApiResponse<unknown>>("/v1/analytics/user")
}
export function getManagerAnalytics() {
  return api.get<BaseApiResponse<unknown>>("/v1/analytics/manager")
}
/**
 * Company-admin summary. Served by dashboard-service at `/api/company/analytics`.
 * It was `/v1/analytics/company`, which API Gateway routes to the observability
 * Lambda — that router only has `/user`, so every call 404'd.
 */
export function getCompanyAnalytics() {
  return api.get<BaseApiResponse<unknown>>("/api/company/analytics")
}
export function getPractitionerAnalytics() {
  return api.get<BaseApiResponse<unknown>>("/v1/analytics/practitioner")
}
export function getDistributorAnalytics() {
  return api.get<BaseApiResponse<unknown>>("/v1/analytics/distributor")
}
export function getPlatformAnalytics() {
  return api.get<BaseApiResponse<unknown>>("/v1/analytics/platform")
}
