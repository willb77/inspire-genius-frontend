/**
 * Where DocHub document search lives for THIS tier, or "" when the tier has none.
 *
 * Deliberately NO default. Each tier's DocHub verifies tokens against its OWN platform, so a
 * default would point one tier's super-admins at another tier's service, where their token is
 * rejected. Unset → the nav item is not rendered and the Document Search page says the tool is
 * not available here. The dev value is injected by .github/workflows/ci-deploy.yml; staging-b
 * (stable) sets its own in .env.staging-b.
 *
 * The variable has historically named the standalone page (`…/app`). Since the search runs
 * inside the SPA, only the API base is used — see `dochubApiBase`.
 */
export const DOCHUB_SEARCH_URL: string = (import.meta.env.VITE_DOCHUB_SEARCH_URL ?? "").trim()

/**
 * Self-serve upload defaults, used only when DocHub's /whoami omits them. The server's own
 * lists (whoami `uploads.types` / `uploads.maxBytes`) win, and the server re-checks both on
 * every upload; these client-side checks only save a round trip for an obviously wrong file.
 */
export const DOCHUB_UPLOAD_TYPES: readonly string[] = ["pdf", "docx", "xlsx", "pptx", "txt", "md", "csv"]
export const DOCHUB_UPLOAD_MAX_BYTES = 25 * 1024 * 1024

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
