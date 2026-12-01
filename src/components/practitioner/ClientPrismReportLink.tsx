import { useCallback, type JSX } from "react"

import { PrismReportViewButton } from "@/components/prism/PrismReportViewButton"
import {
  useClientPrismReport,
  useClientPrismReportDownloadUrl,
} from "@/hooks/practitioner/useCoachClient"

/**
 * PRACT-PRISM-PDF: "View PRISM report" on a My Clients client page. The server
 * resolves the client's own account from the coach link; the page sends only
 * the coach-record id. Shown only when the server says this caller can open the
 * PDF; a 403/404 or any other error shows nothing.
 */
export function ClientPrismReportLink({ clientId }: { clientId: string }): JSX.Element | null {
  const { data } = useClientPrismReport(clientId)
  const { mutateAsync } = useClientPrismReportDownloadUrl()
  const fetchUrl = useCallback(() => mutateAsync({ clientId }), [mutateAsync, clientId])
  return (
    <PrismReportViewButton
      available={data?.pdfAvailable === true}
      fetchUrl={fetchUrl}
      testId="client-prism-report-view"
    />
  )
}
