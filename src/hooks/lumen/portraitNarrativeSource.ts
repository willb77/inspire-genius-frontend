import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query"
import type { AxiosError } from "axios"
import { useAskSelfPortrait, useSelfPortraitDescription } from "@/hooks/lumen/useSelfPortrait"
import {
  useAskDirectionPortrait,
  useDirectionPortraitDescription,
} from "@/hooks/direction-setting/usePortrait"
import type { PortraitAnswer } from "@/types/lumen"

/**
 * Which routes the shared narrative card ("In plain language" + ask box) reads.
 *
 * One card, two doors: Lumen's page reads the `lumen` routes, the journey's
 * pages read the `direction-setting` routes, because the former 403s an account
 * without the `lumen` entitlement. The members are hooks and are module-level
 * constants, so a caller always invokes the same hooks in the same order.
 *
 * The wrappers call through at render time (not `useX` aliased at import) so a
 * test that mocks the hook module still takes effect.
 */
export interface PortraitNarrativeSource {
  useDescription: () => UseQueryResult<PortraitAnswer | undefined, AxiosError>
  useAsk: () => UseMutationResult<PortraitAnswer | undefined, AxiosError, string>
}

export const LUMEN_NARRATIVE_SOURCE: PortraitNarrativeSource = {
  useDescription: () => useSelfPortraitDescription(),
  useAsk: () => useAskSelfPortrait(),
}

export const DIRECTION_NARRATIVE_SOURCE: PortraitNarrativeSource = {
  useDescription: () => useDirectionPortraitDescription(),
  useAsk: () => useAskDirectionPortrait(),
}
