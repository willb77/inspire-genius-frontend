import { useQuery } from "@tanstack/react-query"
import { getMemberDocuments, type MemberDocuments } from "@/services/manager/development/growthService"
import { developmentKeys } from "./queryKeys"

/**
 * The documents this member has shared with the VIEWER (resume / bio, metadata
 * only). The server decides what is released from the member's own sharing
 * grant; the client sends no extra identifier. `shared: false` is a real answer
 * ("not shared with you") and is returned as data, not as an error — a read that
 * FAILS rejects, so it can never be rendered as "no documents".
 */
export function useMemberDocuments(memberId: string | undefined) {
  return useQuery<MemberDocuments, Error>({
    queryKey: developmentKeys.sharedDocuments(memberId ?? ""),
    queryFn: async () => {
      const r = await getMemberDocuments(memberId as string)
      const data = r.data?.data
      if (!data) throw new Error("documents response had no data")
      return data
    },
    enabled: Boolean(memberId),
  })
}
