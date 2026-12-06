import { useMutation, useQuery, type UseQueryOptions } from "@tanstack/react-query"
import type { AxiosError } from "axios"
import {
  askDirectionPortrait,
  getDirectionPortrait,
} from "@/services/direction-setting/portrait.service"
import type { PortraitAnswer, SelfPortrait } from "@/types/lumen"

/**
 * The journey's Self-Portrait hooks — Lumen's, over the `direction-setting`
 * routes (see `portrait.service.ts` for why). Own query keys, so nothing here
 * shares a cache entry with the Lumen page.
 */
export function useDirectionPortrait(
  options?: Partial<UseQueryOptions<SelfPortrait | undefined, AxiosError>>
) {
  return useQuery<SelfPortrait | undefined, AxiosError>({
    queryKey: ["direction-setting", "portrait"],
    queryFn: async () => (await getDirectionPortrait()).data,
    staleTime: 5 * 60 * 1000,
    ...options,
  })
}

/** The narrated description (no question). */
export function useDirectionPortraitDescription(
  options?: Partial<UseQueryOptions<PortraitAnswer | undefined, AxiosError>>
) {
  return useQuery<PortraitAnswer | undefined, AxiosError>({
    queryKey: ["direction-setting", "portrait", "describe"],
    queryFn: async () => (await askDirectionPortrait()).data,
    staleTime: 5 * 60 * 1000,
    ...options,
  })
}

/** Ask a free-text question about the portrait. */
export function useAskDirectionPortrait() {
  return useMutation<PortraitAnswer | undefined, AxiosError, string>({
    mutationFn: async (question: string) => (await askDirectionPortrait(question)).data,
  })
}
