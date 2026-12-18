import axios, { isAxiosError } from "axios"
import { getToken } from "@/lib/storage"
import {
  DOCHUB_SEARCH_URL,
  DOCHUB_UPLOAD_MAX_BYTES,
  DOCHUB_UPLOAD_TYPES,
  dochubApiBase,
} from "@/constants/dochub"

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

/**
 * The upload itself goes browser → S3 with the presigned POST DocHub hands back. A separate
 * instance with NO default headers, so the token can never ride along to the storage host:
 * the presigned fields are the only authority that request carries.
 */
export const dochubStorageApi = axios.create({ timeout: 10 * 60_000 })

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
  /** Present only when the tier has a repository link base configured (library documents). */
  url?: string
  /** True when a private copy exists: the row opens it through GET /open-library?path=. */
  copy?: boolean
  /** Uploaded documents only: they have no url and open through GET /open?id=. */
  source?: "upload"
  id?: string
  uploadedBy?: string
  status?: string
}

export interface DocHubSearchPage {
  results: DocHubResult[]
  /** Set when the uploads index could not be read: results are library documents only. */
  uploadsUnavailable: boolean
}

/** What /whoami says about self-serve upload. Absent block ⇒ uploads are off on this tier. */
export interface DocHubUploadsConfig {
  categories: string[]
  categoriesUnavailable: boolean
  maxBytes: number
  types: string[]
}

export interface DocHubWhoami {
  email: string
  /** null when uploads are disabled (the server sends no `uploads` block). */
  uploads: DocHubUploadsConfig | null
}

export interface DocHubUpload {
  id: string
  name: string
  status: string
  reason: string
  category: string
  uploader: string
  /** Unix seconds, or null when the row has none. */
  createdAt: number | null
}

/**
 * Every way a DocHub call can fail, each with its own honest message on the page.
 * `unconfigured` — this tier has no DocHub; `no-session` — no token in storage;
 * `expired` — 401; `forbidden` — 403; `verify-unavailable` — 503 while checking the session;
 * `index-unavailable` — 503 because the index is not uploaded/readable on this tier;
 * `network` — no response at all (offline, DNS, CORS); `server` — anything else.
 * Upload-only: `oversize` / `wrong-type` / `empty-file` — refused before or by the server;
 * `uploads-disabled` — the upload routes 404 (the flag is off); `category-not-allowed`;
 * `attestation-required`; `not-found` — /open on a document that is no longer available;
 * `not-published` — unpublish of a document that is not published (409);
 * `storage` — the presigned POST to storage was refused.
 * Library open only (GET /open-library), kept apart from the upload kinds because the same
 * statuses mean different things there: `library-forbidden` — 403; `library-not-found` — the path
 * is not in the index; `library-copy-missing` — the index lists a copy the store no longer has;
 * `library-no-copy` — 409, no private copy was made; `library-unavailable` — 503.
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
  | "oversize"
  | "wrong-type"
  | "empty-file"
  | "uploads-disabled"
  | "category-not-allowed"
  | "attestation-required"
  | "not-found"
  | "not-published"
  | "storage"
  | "library-forbidden"
  | "library-not-found"
  | "library-copy-missing"
  | "library-no-copy"
  | "library-unavailable"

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

/** How a 404 from a given route should read: upload routes 404 when the feature flag is off. */
type NotFoundMeans = "server" | "uploads-disabled" | "not-found"

/** Map a 400's `error` string (lambda_function._uploads_init) to a kind. */
function badRequestKind(detail: string): DocHubErrorKind | null {
  if (/attestation/i.test(detail)) return "attestation-required"
  if (/file ?type|filename/i.test(detail)) return "wrong-type"
  if (/size/i.test(detail)) return "oversize"
  if (/category/i.test(detail)) return "category-not-allowed"
  return null
}

/**
 * Status mapping for GET /open-library. Deliberately NOT the upload mapping above, which turns any
 * 409 into `not-published` and a 404 into unpublish wording. A 404 is either "the path is not in the
 * index" or "the copy is gone"; the server tells them apart by body, so the body decides when
 * present, with the status as the fallback.
 */
function libraryError(status: number, detail: string): DocHubError {
  if (status === 401) return new DocHubError("expired", "Session expired.", status)
  if (status === 403) return new DocHubError("library-forbidden", "Super-admin access required.", status)
  if (status === 404) {
    return /copy.*not available/i.test(detail)
      ? new DocHubError("library-copy-missing", "The copy is not available.", status)
      : new DocHubError("library-not-found", "That document is no longer available.", status)
  }
  if (status === 409) return new DocHubError("library-no-copy", "There is no private copy of this document yet.", status)
  if (status === 503) return new DocHubError("library-unavailable", "Could not open the document.", status)
  return new DocHubError("server", detail || `Request failed (${status}).`, status)
}

/**
 * Map a thrown request to a DocHubError. The original AxiosError is dropped on purpose: its
 * `config.headers` carries the token, and nothing downstream should be able to log it.
 */
function toDocHubError(err: unknown, notFound: NotFoundMeans = "server", library = false): DocHubError {
  if (err instanceof DocHubError) return err
  if (isAxiosError(err)) {
    const res = err.response
    if (!res) return new DocHubError("network", "Document Search could not be reached.")
    const status = res.status
    const body = (res.data ?? {}) as { error?: unknown }
    const detail = typeof body.error === "string" ? body.error : ""
    if (library) return libraryError(status, detail)
    if (status === 401) return new DocHubError("expired", "Session expired.", status)
    if (status === 403) return new DocHubError("forbidden", "Super-admin access required.", status)
    if (status === 503) {
      return /index/i.test(detail)
        ? new DocHubError("index-unavailable", "The search index is not available.", status)
        : new DocHubError("verify-unavailable", "Could not verify your session.", status)
    }
    if (status === 404 && notFound !== "server") {
      return notFound === "uploads-disabled"
        ? new DocHubError("uploads-disabled", "Uploads are not enabled here.", status)
        : new DocHubError("not-found", "That document is no longer available.", status)
    }
    if (status === 409) return new DocHubError("not-published", detail || "The document is not published.", status)
    if (status === 400) {
      const kind = badRequestKind(detail)
      if (kind) return new DocHubError(kind, detail, status)
    }
    return new DocHubError("server", detail || `Request failed (${status}).`, status)
  }
  return new DocHubError("server", "Unexpected error.")
}

interface RequestOptions {
  params?: Record<string, string>
  data?: unknown
  notFound?: NotFoundMeans
  /** Use the library-open status mapping instead of the upload one. */
  library?: boolean
}

async function dochubRequest<T>(method: "GET" | "POST", path: string, opts: RequestOptions = {}): Promise<T> {
  const baseURL = apiBase()
  if (!baseURL) throw new DocHubError("unconfigured", "Document Search is not deployed here.")
  const token = await getToken()
  if (!token) throw new DocHubError("no-session", "No active session.")
  try {
    const res = await dochubApi.request<T & { ok?: boolean }>({
      method,
      url: path,
      baseURL,
      params: opts.params,
      data: opts.data,
      headers: { "x-ig-token": token },
    })
    const data = res.data
    if (!data || typeof data !== "object" || data.ok !== true) {
      throw new DocHubError("server", "Unexpected response from Document Search.", res.status)
    }
    return data
  } catch (err) {
    throw toDocHubError(err, opts.notFound, opts.library)
  }
}

function dochubGet<T>(path: string, params?: Record<string, string>, notFound?: NotFoundMeans): Promise<T> {
  return dochubRequest<T>("GET", path, { params, notFound })
}

/** POST beside dochubGet: same instance, same x-ig-token header, JSON body. */
function dochubPost<T>(path: string, data?: unknown, notFound?: NotFoundMeans): Promise<T> {
  return dochubRequest<T>("POST", path, { data: data ?? {}, notFound })
}

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []
}

/** Read the `uploads` block defensively. Only an explicit `enabled: true` turns the UI on. */
function parseUploads(v: unknown): DocHubUploadsConfig | null {
  if (!v || typeof v !== "object") return null
  const u = v as Record<string, unknown>
  if (u.enabled !== true) return null
  const types = stringList(u.types).map((t) => t.toLowerCase())
  const max = u.maxBytes
  return {
    categories: stringList(u.categories),
    categoriesUnavailable: u.categoriesUnavailable === true,
    maxBytes: typeof max === "number" && Number.isInteger(max) && max > 0 ? max : DOCHUB_UPLOAD_MAX_BYTES,
    types: types.length ? types : [...DOCHUB_UPLOAD_TYPES],
  }
}

/** GET /whoami — confirms the caller is a super-admin; returns their email and the upload switch. */
export async function dochubWhoami(): Promise<DocHubWhoami> {
  const data = await dochubGet<{ email?: string; uploads?: unknown }>("/whoami")
  return { email: typeof data.email === "string" ? data.email : "", uploads: parseUploads(data.uploads) }
}

/** GET /search with the warnings DocHub may attach. Empty fields are omitted from the query. */
export async function dochubSearchPage(params: DocHubSearchParams): Promise<DocHubSearchPage> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params)) {
    const v = typeof value === "string" ? value.trim() : ""
    if (v) query[key] = v
  }
  const data = await dochubGet<{ results?: unknown; warnings?: unknown }>("/search", query)
  if (!Array.isArray(data.results)) {
    throw new DocHubError("server", "Unexpected response from Document Search.")
  }
  const warnings = stringList(data.warnings)
  return {
    results: data.results as DocHubResult[],
    uploadsUnavailable: warnings.some((w) => /upload/i.test(w)),
  }
}

/** GET /search — keyword search; returns the results only. */
export async function dochubSearch(params: DocHubSearchParams): Promise<DocHubResult[]> {
  return (await dochubSearchPage(params)).results
}

/** GET /uploads — every upload and its ingest state, newest first. */
export async function dochubListUploads(): Promise<DocHubUpload[]> {
  const data = await dochubGet<{ uploads?: unknown }>("/uploads", undefined, "uploads-disabled")
  if (!Array.isArray(data.uploads)) {
    throw new DocHubError("server", "Unexpected response from Document Search.")
  }
  return data.uploads
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => {
      const str = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : "")
      const at = r.created_at
      return {
        id: str("id"),
        name: str("name"),
        status: str("status"),
        reason: str("reason"),
        category: str("category"),
        uploader: str("uploader"),
        createdAt: typeof at === "number" && at > 0 ? at : null,
      }
    })
    .filter((u) => u.id !== "")
}

/** GET /open?id= — re-gated; a short-lived download link for an uploaded document. */
export async function dochubOpenUpload(id: string): Promise<{ url: string; name: string }> {
  const data = await dochubGet<{ url?: unknown; name?: unknown }>("/open", { id }, "not-found")
  const url = typeof data.url === "string" ? data.url : ""
  if (!url.startsWith("https://")) {
    throw new DocHubError("server", "Unexpected response from Document Search.")
  }
  return { url, name: typeof data.name === "string" ? data.name : "" }
}

/**
 * GET /open-library?path= — re-gated; a short-lived download link for a library document's private
 * copy. The path is the result's own `path`, percent-encoded into the query string (names carry
 * spaces, `#`, `?`, `%`, `+`, `&` and non-ASCII). The server looks it up in the index; it is never
 * used as a storage key.
 */
export async function dochubOpenLibrary(path: string): Promise<{ url: string; name: string }> {
  const data = await dochubRequest<{ url?: unknown; name?: unknown }>(
    "GET",
    `/open-library?path=${encodeURIComponent(path)}`,
    { library: true },
  )
  const url = typeof data.url === "string" ? data.url : ""
  if (!url.startsWith("https://")) {
    throw new DocHubError("server", "Unexpected response from Document Search.")
  }
  return { url, name: typeof data.name === "string" ? data.name : "" }
}

/** POST /uploads/{id}/unpublish — any super-admin; the file is kept, it just leaves search. */
export async function dochubUnpublishUpload(id: string): Promise<{ recompactPending: boolean }> {
  const data = await dochubPost<{ recompactPending?: unknown }>(
    `/uploads/${encodeURIComponent(id)}/unpublish`,
    {},
    "uploads-disabled",
  )
  return { recompactPending: data.recompactPending === true }
}

export function fileExtension(name: string): string {
  const i = name.lastIndexOf(".")
  return i > 0 ? name.slice(i + 1).toLowerCase() : ""
}

/**
 * The client-side check: type and size only. The server re-checks both (and much more:
 * content sniffing, macros, secrets), so passing here is not acceptance.
 */
export function checkUploadFile(
  file: { name: string; size: number },
  cfg: Pick<DocHubUploadsConfig, "types" | "maxBytes">,
): DocHubError | null {
  const ext = fileExtension(file.name)
  if (!ext || !cfg.types.includes(ext)) {
    return new DocHubError("wrong-type", `“${file.name}” is not an accepted type.`)
  }
  if (file.size <= 0) return new DocHubError("empty-file", `“${file.name}” is empty.`)
  if (file.size > cfg.maxBytes) {
    return new DocHubError("oversize", `“${file.name}” is larger than the upload limit.`)
  }
  return null
}

export interface DocHubUploadInput {
  file: File
  category: string
  attested: boolean
}

/**
 * The whole upload: POST /uploads/init, then the multipart POST of the presigned fields plus
 * the file to storage, reporting progress 0–100. Resolves with the new upload's id once storage
 * has the file; ingest (scan, extract, publish or quarantine) then runs on the server and its
 * outcome appears in GET /uploads.
 */
export async function dochubUpload(
  input: DocHubUploadInput,
  cfg: Pick<DocHubUploadsConfig, "types" | "maxBytes">,
  onProgress?: (percent: number) => void,
): Promise<{ id: string }> {
  if (input.attested !== true) {
    throw new DocHubError("attestation-required", "Confirm the attestation before uploading.")
  }
  const refused = checkUploadFile(input.file, cfg)
  if (refused) throw refused
  const init = await dochubPost<{ id?: unknown; post?: unknown }>(
    "/uploads/init",
    { filename: input.file.name, size: input.file.size, category: input.category, attested: true },
    "uploads-disabled",
  )
  const post = (init.post ?? {}) as { url?: unknown; fields?: unknown }
  const id = typeof init.id === "string" ? init.id : ""
  const url = typeof post.url === "string" ? post.url : ""
  const fields = post.fields && typeof post.fields === "object" ? (post.fields as Record<string, unknown>) : null
  if (!id || !url.startsWith("https://") || !fields) {
    throw new DocHubError("server", "Unexpected response from Document Search.")
  }
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v))
  // S3 requires the file to be the LAST field of a presigned POST.
  form.append("file", input.file)
  try {
    await dochubStorageApi.post(url, form, {
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)))
      },
    })
  } catch (err) {
    if (isAxiosError(err)) {
      if (!err.response) throw new DocHubError("network", "The file could not be sent to storage.")
      const body = typeof err.response.data === "string" ? err.response.data : ""
      if (/EntityTooLarge/.test(body)) {
        throw new DocHubError("oversize", "Storage refused the file as larger than the limit.", err.response.status)
      }
      throw new DocHubError("storage", `Storage refused the file (${err.response.status}).`, err.response.status)
    }
    throw new DocHubError("storage", "The file could not be sent to storage.")
  }
  onProgress?.(100)
  return { id }
}
