import { useCallback, useState, type JSX } from "react"
import { useTranslation } from "react-i18next"
import { FileText } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ProfileDocViewerDialog,
  type ViewableDoc,
} from "@/components/dashboard/v2/ProfileDocViewerDialog"
import { withPrism } from "@/lib/withPrism"

interface PrismReportViewButtonProps {
  /** The server said a PDF is available to THIS viewer. False renders nothing. */
  available: boolean
  /** Mints a fresh presigned URL at click time (they expire after 5 minutes). */
  fetchUrl: () => Promise<{ url: string }>
  testId?: string
}

/**
 * "View PRISM report" — the same display method as Home's View Report
 * (`HomeV2.openReportPdf`): open the viewer at once in its pending state, fetch
 * a fresh URL, then show the PDF inline, or the viewer's failure text if the
 * fetch fails. The failure is rendered, never swallowed.
 */
export function PrismReportViewButton({
  available,
  fetchUrl,
  testId = "prism-report-view",
}: PrismReportViewButtonProps): JSX.Element | null {
  const { t } = useTranslation("prismUi")
  const [doc, setDoc] = useState<ViewableDoc | null>(null)

  const open = useCallback((): void => {
    const base: ViewableDoc = {
      id: "prism-report",
      label: t("memberReportLink.title", { defaultValue: "PRISM Report" }),
      contentType: "application/pdf",
    }
    setDoc({ ...base, pending: true })
    fetchUrl()
      .then(({ url }) =>
        // A closed dialog stays closed: only fill in a viewer still open.
        setDoc((cur) => (cur?.id === base.id ? { ...base, url } : cur)),
      )
      .catch(() => setDoc((cur) => (cur?.id === base.id ? { ...base, failed: true } : cur)))
  }, [fetchUrl, t])

  if (!available) return null
  return (
    <>
      <Button size="sm" variant="outline" onClick={open} data-testid={testId}>
        <FileText className="mr-1.5 size-4" aria-hidden="true" />
        {withPrism(t("memberReportLink.view", { defaultValue: "View PRISM report" }))}
      </Button>
      <ProfileDocViewerDialog
        doc={doc}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDoc(null)
        }}
      />
    </>
  )
}
