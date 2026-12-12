import { useQuery, type UseQueryResult } from "@tanstack/react-query"
import {
  dochubSearch,
  dochubWhoami,
  type DocHubError,
  type DocHubResult,
  type DocHubSearchParams,
  type DocHubWhoami,
} from "@/services/super-admin/dochub.service"

/**
 * React Query wrappers for DocHub search. No retries: every failure here (expired session,
 * wrong role, missing index, unreachable host) is a state to show, not a blip to hide.
 * The query keys hold only the search fields — never the token.
 */
export const dochubKeys = {
  all: ["dochub"] as const,
  whoami: () => [...dochubKeys.all, "whoami"] as const,
  search: (params: DocHubSearchParams) => [...dochubKeys.all, "search", params] as const,
}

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
): UseQueryResult<DocHubResult[], DocHubError> {
  return useQuery<DocHubResult[], DocHubError>({
    queryKey: dochubKeys.search(params ?? {}),
    queryFn: () => dochubSearch(params ?? {}),
    enabled: params !== null,
    retry: false,
    staleTime: 30_000,
  })
}
