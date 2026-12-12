import axios, { isAxiosError } from "axios"
import { getToken } from "@/lib/storage"
import { DOCHUB_SEARCH_URL, dochubApiBase } from "@/constants/dochub"

/**
 * DocHub document search, called from inside the SPA.
 *
 * DocHub has its OWN HTTP API (`ig-{env}-dochub-search`), so it gets its own axios instance —
 * and deliberately WITHOUT the shared `attachInterceptors`. Those interceptors would send the
 * platform `access-token` header to a third host and, on a DocHub 401, run the platform's
 * refresh/logout flow for a service that is not the platform. DocHub instead expects the
 * caller's access token in the `x-ig-token` header, which it forwards to the platform's own
 * GET /v1/me and requires the super-admin role (same trust model as AssetOpen.tsx).
 *
 * The token is read per request with getToken() from @/lib/storage — the accessor the main
 * axios interceptor uses. secureStorage.ts is a different, incompatible scheme and silently
 * returns null. The token only ever travels in that request header: never in a URL, a query
 * parameter, a query key, an error message or a log line.
 */
export const dochubApi = axios.create({ timeout: 20_000 })

export interface DocHubSearchParams {
  q?: string
  category?: string
  type?: string
  author?: string
  /** YYYY-MM-DD, inclusive lower bound on the document date. */
  since?: string
  /** YYYY-MM-DD, inclusive upper bound on the document date. */
  until?: string
}

export interface DocHubResult {
  name: string
  path: string
  category: string
  type: string
  author: string
  date: string | null
  score: number
  /** Present only when the tier has a repository link base configured. */
  url?: string
}

export interface DocHubWhoami {
  email: string
}

/**
 * Every way a DocHub call can fail, each with its own honest message on the page.
 * `unconfigured` — this tier has no DocHub; `no-session` — no token in storage;
 * `expired` — 401; `forbidden` — 403; `verify-unavailable` — 503 while checking the session;
 * `index-unavailable` — 503 because the index is not uploaded/readable on this tier;
 * `network` — no response at all (offline, DNS, CORS); `server` — anything else.
 */
export type DocHubErrorKind =
  | "unconfigured"
  | "no-session"
  | "expired"
  | "forbidden"
  | "verify-unavailable"
  | "index-unavailable"
  | "network"
  | "server"

export class DocHubError extends Error {
  readonly kind: DocHubErrorKind
  readonly status?: number

  constructor(kind: DocHubErrorKind, message: string, status?: number) {
    super(message)
    this.name = "DocHubError"
    this.kind = kind
    this.status = status
  }
}

function apiBase(): string {
  return dochubApiBase(DOCHUB_SEARCH_URL)
}

/**
 * Map a thrown request to a DocHubError. The original AxiosError is dropped on purpose: its
 * `config.headers` carries the token, and nothing downstream should be able to log it.
 */
function toDocHubError(err: unknown): DocHubError {
  if (err instanceof DocHubError) return err
  if (isAxiosError(err)) {
    const res = err.response
    if (!res) return new DocHubError("network", "Document Search could not be reached.")
    const status = res.status
    const body = (res.data ?? {}) as { error?: unknown }
    const detail = typeof body.error === "string" ? body.error : ""
    if (status === 401) return new DocHubError("expired", "Session expired.", status)
    if (status === 403) return new DocHubError("forbidden", "Super-admin access required.", status)
    if (status === 503) {
      return /index/i.test(detail)
        ? new DocHubError("index-unavailable", "The search index is not available.", status)
        : new DocHubError("verify-unavailable", "Could not verify your session.", status)
    }
    return new DocHubError("server", detail || `Request failed (${status}).`, status)
  }
  return new DocHubError("server", "Unexpected error.")
}

async function dochubGet<T>(path: string, params?: Record<string, string>): Promise<T> {
  const baseURL = apiBase()
  if (!baseURL) throw new DocHubError("unconfigured", "Document Search is not deployed here.")
  const token = await getToken()
  if (!token) throw new DocHubError("no-session", "No active session.")
  try {
    const res = await dochubApi.get<T & { ok?: boolean }>(path, {
      baseURL,
      params,
      headers: { "x-ig-token": token },
    })
    const data = res.data
    if (!data || typeof data !== "object" || data.ok !== true) {
      throw new DocHubError("server", "Unexpected response from Document Search.", res.status)
    }
    return data
  } catch (err) {
    throw toDocHubError(err)
  }
}

/** GET /whoami — confirms the caller is a super-admin; returns their email. */
export async function dochubWhoami(): Promise<DocHubWhoami> {
  const data = await dochubGet<{ email?: string }>("/whoami")
  return { email: typeof data.email === "string" ? data.email : "" }
}

/** GET /search — keyword search; empty fields are omitted from the query string. */
export async function dochubSearch(params: DocHubSearchParams): Promise<DocHubResult[]> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params)) {
    const v = typeof value === "string" ? value.trim() : ""
    if (v) query[key] = v
  }
  const data = await dochubGet<{ results?: unknown }>("/search", query)
  if (!Array.isArray(data.results)) {
    throw new DocHubError("server", "Unexpected response from Document Search.")
  }
  return data.results as DocHubResult[]
}
