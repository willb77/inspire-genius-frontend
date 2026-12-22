import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getReadingLevel, saveReadingLevel } from "@/services/profile/readingLevel.service"
import type { ReadingLevel, SaveReadingLevelIn } from "@/types/profile/readingLevel"

export const readingLevelKeys = {
  mine: ["me-reading-level"] as const,
}

/**
 * My reading level and whether the feature is switched on. No retry: a 404
 * (backend not deployed) or any error simply means "do not show the control".
 */
export function useReadingLevel() {
  return useQuery({
    queryKey: readingLevelKeys.mine,
    queryFn: getReadingLevel,
    staleTime: 60_000,
    retry: false,
  })
}

/** Save a level, or `null` to reset to the default. Caches what the server returned. */
export function useSaveReadingLevel() {
  const qc = useQueryClient()
  return useMutation<ReadingLevel, unknown, SaveReadingLevelIn>({
    mutationFn: saveReadingLevel,
    onSuccess: (saved) => {
      qc.setQueryData(readingLevelKeys.mine, saved)
    },
  })
}
