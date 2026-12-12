/**
 * Where the DocHub document-search page lives for THIS tier, or "" when the tier has none.
 *
 * Deliberately NO default. DocHub search is deployed on dev only; a default here would point
 * staging-b and stable super-admins at dev's page, where their token is rejected (each tier's
 * search verifies against its OWN platform). Unset → the nav item is not rendered and the
 * launcher page says the tool is not available here. The dev value is injected by
 * .github/workflows/ci-deploy.yml; staging-b sets nothing, so it stays hidden there.
 */
export const DOCHUB_SEARCH_URL: string = (import.meta.env.VITE_DOCHUB_SEARCH_URL ?? "").trim()
