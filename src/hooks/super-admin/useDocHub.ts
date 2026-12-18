import { useEffect, useRef } from "react"
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query"
import {
  dochubListUploads,
  dochubOpenLibrary,
  dochubOpenUpload,
  dochubSearchPage,
  dochubUnpublishUpload,
  dochubUpload,
  dochubWhoami,
  type DocHubError,
  type DocHubSearchPage,
  type DocHubSearchParams,
  type DocHubUpload,
  type DocHubUploadInput,
  type DocHubUploadsConfig,
  type DocHubWhoami,
} from "@/services/super-admin/dochub.service"

/**
 * React Query wrappers for DocHub search and self-serve upload. No retries: every failure here
 * (expired session, wrong role, missing index, unreachable host) is a state to show, not a blip
 * to hide. The query keys hold only the search fields — never the token.
 */
export const dochubKeys = {
  all: ["dochub"] as const,
  whoami: () => [...dochubKeys.all, "whoami"] as const,
  search: (params: DocHubSearchParams) => [...dochubKeys.all, "search", params] as const,
  uploads: () => [...dochubKeys.all, "uploads"] as const,
}

/** Statuses the ingest Lambda has not finished with yet; the list polls while any row has one. */
const IN_FLIGHT = new Set(["initiated", "ingesting"])
/** Statuses that appear in search results (the ingest Lambda's INDEXED_STATUSES). */
const SEARCHABLE = new Set(["published", "no_text"])
const POLL_MS = 5_000

export function useDocHubWhoami(enabled: boolean): UseQueryResult<DocHubWhoami, DocHubError> {
  return useQuery<DocHubWhoami, DocHubError>({
    queryKey: dochubKeys.whoami(),
    queryFn: dochubWhoami,
    enabled,
    retry: false,
    staleTime: 60_000,
  })
}

/** Runs when `params` is non-null; pass null until the access check has passed. */
export function useDocHubSearch(
  params: DocHubSearchParams | null,
): UseQueryResult<DocHubSearchPage, DocHubError> {
  return useQuery<DocHubSearchPage, DocHubError>({
    queryKey: dochubKeys.search(params ?? {}),
    queryFn: () => dochubSearchPage(params ?? {}),
    enabled: params !== null,
    retry: false,
    staleTime: 30_000,
  })
}

/**
 * The ids whose status entered `published` or `no_text` between two snapshots of the list. A row
 * that is newly present in that state counts; one already in it does not. No previous snapshot
 * (the first load) ⇒ nothing changed, so an already-published list never triggers a refresh.
 */
export function newlySearchable(prev: DocHubUpload[] | null, next: DocHubUpload[]): string[] {
  if (prev === null) return []
  const before = new Map(prev.map((u) => [u.id, u.status]))
  return next.filter((u) => SEARCHABLE.has(u.status) && before.get(u.id) !== u.status).map((u) => u.id)
}

/**
 * GET /uploads; enabled only when /whoami says uploads are on. Polls while ingest is running.
 * When a row becomes searchable (ingest finished), the search results are refreshed: finishing
 * the storage POST is too early for that, because ingest has not run yet.
 */
export function useDocHubUploads(enabled: boolean): UseQueryResult<DocHubUpload[], DocHubError> {
  const qc = useQueryClient()
  const result = useQuery<DocHubUpload[], DocHubError>({
    queryKey: dochubKeys.uploads(),
    queryFn: dochubListUploads,
    enabled,
    retry: false,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((u) => IN_FLIGHT.has(u.status)) ? POLL_MS : false,
  })
  const previous = useRef<DocHubUpload[] | null>(null)
  const data = result.data
  useEffect(() => {
    if (!data) return
    const changed = newlySearchable(previous.current, data)
    previous.current = data
    if (changed.length > 0) void qc.invalidateQueries({ queryKey: [...dochubKeys.all, "search"] })
  }, [data, qc])
  return result
}

export interface DocHubUploadVars {
  input: DocHubUploadInput
  onProgress?: (percent: number) => void
}

export function useDocHubUpload(
  cfg: Pick<DocHubUploadsConfig, "types" | "maxBytes"> | null,
): UseMutationResult<{ id: string }, DocHubError, DocHubUploadVars> {
  const qc = useQueryClient()
  return useMutation<{ id: string }, DocHubError, DocHubUploadVars>({
    mutationFn: ({ input, onProgress }) =>
      dochubUpload(input, cfg ?? { types: [], maxBytes: 0 }, onProgress),
    onSettled: () => qc.invalidateQueries({ queryKey: dochubKeys.uploads() }),
  })
}

export function useDocHubUnpublish(): UseMutationResult<{ recompactPending: boolean }, DocHubError, string> {
  const qc = useQueryClient()
  return useMutation<{ recompactPending: boolean }, DocHubError, string>({
    mutationFn: dochubUnpublishUpload,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: dochubKeys.uploads() })
      void qc.invalidateQueries({ queryKey: [...dochubKeys.all, "search"] })
    },
  })
}

export function useDocHubOpen(): UseMutationResult<{ url: string; name: string }, DocHubError, string> {
  return useMutation<{ url: string; name: string }, DocHubError, string>({
    mutationFn: dochubOpenUpload,
  })
}

/** Opens a library result's private copy by its `path`. */
export function useDocHubOpenLibrary(): UseMutationResult<{ url: string; name: string }, DocHubError, string> {
  return useMutation<{ url: string; name: string }, DocHubError, string>({
    mutationFn: dochubOpenLibrary,
  })
}
