/**
 * PRACT-PRISM-PDF-B: the PRISM report PDFs THIS practitioner filed about a
 * client, for their own records. The client never sees these files.
 *
 * Kept apart from "View PRISM report", which opens the CLIENT'S OWN report when
 * the client has shared it: two labels, two sources, never merged.
 *
 * Takes a My Clients record id, or a member account id (the Studio Profile tab).
 * In member mode a viewer the server does not offer the list to (a manager, a
 * practitioner without a live link) sees nothing at all. Every failure is
 * rendered; a list that could not be read never looks empty.
 */
import { useState, type JSX } from "react"
import { useTranslation } from "react-i18next"
import { FileText } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ProfileDocViewerDialog, type ViewableDoc } from "@/components/dashboard/v2/ProfileDocViewerDialog"
import {
  usePractitionerPrismPdfUploads,
  usePrismPdfUploadUrl,
} from "@/hooks/practitioner/usePractitionerPrismPdf"
import { prismCaps, withPrism } from "@/lib/withPrism"
import type {
  PractitionerPrismPdfSubject,
  PractitionerPrismPdfUpload,
} from "@/types/practitioner/practitionerPrismPdf"

type PractitionerPrismPdfUploadsProps = PractitionerPrismPdfSubject

function dateOf(iso: string, locale: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(locale, { dateStyle: "medium" })
}

export default function PractitionerPrismPdfUploads(props: PractitionerPrismPdfUploadsProps): JSX.Element | null {
  const { t, i18n } = useTranslation("practitionerPages")
  const subject: PractitionerPrismPdfSubject =
    "clientId" in props ? { clientId: props.clientId } : { memberId: props.memberId }
  const uploads = usePractitionerPrismPdfUploads(subject)
  const link = usePrismPdfUploadUrl()
  const [doc, setDoc] = useState<ViewableDoc | null>(null)

  async function view(u: PractitionerPrismPdfUpload) {
    const label = prismCaps(t("clientPrismPdf.viewerTitle", { defaultValue: "Your uploaded PRISM report PDF" }))
    const base = { id: u.uploadId, label, fileName: u.filename ?? undefined, contentType: "application/pdf" }
    setDoc({ ...base, pending: true })
    try {
      const out = await link.mutateAsync(u.uploadId)
      setDoc({ ...base, url: out.url })
    } catch {
      setDoc({ ...base, failed: true })
    }
  }

  if (uploads.isLoading) return <Skeleton className="h-8 w-full" />
  if (uploads.isError) {
    return (
      <p role="alert" className="text-sm text-[#B91C1C]" data-testid="prism-pdf-uploads-error">
        {withPrism(
          t("clientPrismPdf.listFailed", {
            defaultValue: "Your uploaded PRISM report PDFs couldn’t be loaded just now. Try again shortly.",
          }),
        )}
      </p>
    )
  }
  // Member mode, not offered to this viewer: render nothing.
  if (uploads.data === null || uploads.data === undefined) return null

  return (
    <div className="space-y-1.5" data-testid="prism-pdf-uploads">
      <div className="text-sm font-medium text-[#111827]">
        {withPrism(t("clientPrismPdf.listTitle", { defaultValue: "Your uploaded PRISM report PDFs" }))}
      </div>
      {uploads.data.length === 0 ? (
        <p className="text-sm text-[#6b7280]">
          {withPrism(t("clientPrismPdf.listEmpty", { defaultValue: "You haven’t uploaded a PRISM report PDF for this client. This list only shows PDFs you upload yourself — the client’s own PRISM report is under View PRISM report." }))}
        </p>
      ) : (
        <ul className="space-y-1">
          {uploads.data.map((u) => (
            <li key={u.uploadId} className="flex items-center gap-2 text-sm text-[#374151]">
              <FileText className="h-4 w-4 shrink-0 text-[#6b7280]" />
              <span className="truncate">{u.filename ?? dateOf(u.uploadedAt, i18n.language)}</span>
              <span className="shrink-0 text-xs text-[#6b7280]">{dateOf(u.uploadedAt, i18n.language)}</span>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 text-[#3B5BFF] hover:bg-[#eef1ff] hover:text-[#2A47CC]"
                onClick={() => void view(u)}
              >
                {t("clientPrismPdf.view", { defaultValue: "View uploaded PDF" })}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ProfileDocViewerDialog doc={doc} onOpenChange={(open) => (open ? undefined : setDoc(null))} />
    </div>
  )
}
