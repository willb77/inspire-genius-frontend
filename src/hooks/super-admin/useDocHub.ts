import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query"
import {
  dochubListUploads,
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

/** GET /uploads; enabled only when /whoami says uploads are on. Polls while ingest is running. */
export function useDocHubUploads(enabled: boolean): UseQueryResult<DocHubUpload[], DocHubError> {
  return useQuery<DocHubUpload[], DocHubError>({
    queryKey: dochubKeys.uploads(),
    queryFn: dochubListUploads,
    enabled,
    retry: false,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((u) => IN_FLIGHT.has(u.status)) ? POLL_MS : false,
  })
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
