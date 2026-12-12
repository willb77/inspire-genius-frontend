/**
 * Where DocHub document search lives for THIS tier, or "" when the tier has none.
 *
 * Deliberately NO default. DocHub search is deployed on dev only; a default here would point
 * staging-b and stable super-admins at dev's service, where their token is rejected (each tier's
 * search verifies against its OWN platform). Unset → the nav item is not rendered and the
 * Document Search page says the tool is not available here. The dev value is injected by
 * .github/workflows/ci-deploy.yml; staging-b sets nothing, so it stays hidden there.
 *
 * The variable has historically named the standalone page (`…/app`). Since the search runs
 * inside the SPA, only the API base is used — see `dochubApiBase`.
 */
export const DOCHUB_SEARCH_URL: string = (import.meta.env.VITE_DOCHUB_SEARCH_URL ?? "").trim()

/**
 * The DocHub API base derived from VITE_DOCHUB_SEARCH_URL.
 *
 * The page (`GET /app`) and the API (`GET /whoami`, `GET /search`) share one host, so the
 * base is the configured URL with a trailing `/app` (and trailing slashes) removed. A value
 * that is already the bare API base (as the stable switch plans to set) passes through.
 * "" in → "" out, so an unset tier never builds a request.
 */
export function dochubApiBase(url: string): string {
  return url
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/app$/, "")
}
