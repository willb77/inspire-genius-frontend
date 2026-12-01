import { useCallback, type JSX } from "react"

import { PrismReportViewButton } from "@/components/prism/PrismReportViewButton"
import {
  useMemberPrismReport,
  useMemberPrismReportDownloadUrl,
} from "@/hooks/prism/usePrismReportDownload"

/**
 * PRACT-PRISM-PDF: "View PRISM report" for a member, on the Studio member page.
 * Shown only when the server says THIS viewer can open the member's PDF; a
 * 404 (not allowed, or no such member) and any other error show nothing.
 */
export function MemberPrismReportLink({ memberId }: { memberId: string }): JSX.Element | null {
  const { data } = useMemberPrismReport(memberId)
  const { mutateAsync } = useMemberPrismReportDownloadUrl()
  const fetchUrl = useCallback(() => mutateAsync({ memberId }), [mutateAsync, memberId])
  return (
    <PrismReportViewButton
      available={data?.pdf_available === true}
      fetchUrl={fetchUrl}
      testId="member-prism-report-view"
    />
  )
}
