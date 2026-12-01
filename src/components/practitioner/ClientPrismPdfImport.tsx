/**
 * PRACT-PRISM-PDF-B: a practitioner stores a linked client's PRISM report PDF
 * for their OWN records.
 *
 * The file is kept as the practitioner's filing: it does not change the client's
 * report, it does not change any score (scores still come from the CSV), and
 * the client never sees it. The dialog says so before anything is sent. PDF only;
 * anything else is refused here before an upload, and every server refusal is
 * shown in the server's own words.
 */
import { useRef, useState, type JSX } from "react"
import { useTranslation } from "react-i18next"
import { FileUp, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useUploadClientPrismPdf } from "@/hooks/practitioner/usePractitionerPrismPdf"
import { apiErrorMessage } from "@/lib/apiErrorMessage"
import { withPrism } from "@/lib/withPrism"
import { isPdfFile, PRISM_PDF_MAX_BYTES } from "./clientPrismImportHelpers"

interface ClientPrismPdfImportProps {
  clientId: string
  onUploaded: () => void
}

export default function ClientPrismPdfImport({ clientId, onUploaded }: ClientPrismPdfImportProps): JSX.Element {
  const { t } = useTranslation("practitionerPages")
  const upload = useUploadClientPrismPdf()
  const fileRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function openDialog() {
    setError(null)
    upload.reset()
    setOpen(true)
  }

  function send() {
    const file = fileRef.current?.files?.[0]
    if (!file) {
      setError(t("clientPrismPdf.chooseFile", { defaultValue: "Choose the client’s PRISM report PDF first." }))
      return
    }
    if (!isPdfFile(file)) {
      setError(t("clientPrismPdf.pdfOnly", { defaultValue: "Only a PDF file can be stored here. Choose a .pdf file." }))
      return
    }
    if (file.size > PRISM_PDF_MAX_BYTES) {
      setError(t("clientPrismPdf.tooLarge", { defaultValue: "The PDF is larger than 8 MB." }))
      return
    }
    setError(null)
    upload.mutate(
      { clientId, file },
      {
        onSuccess: () => {
          setOpen(false)
          if (fileRef.current) fileRef.current.value = ""
          onUploaded()
        },
        onError: (err) => {
          setError(
            apiErrorMessage(
              err,
              t("clientPrismPdf.failed", { defaultValue: "The upload failed. Nothing was stored." }),
            ),
          )
        },
      },
    )
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="border-[#e5e7eb] text-[#3B5BFF] hover:bg-[#eef1ff] hover:text-[#2A47CC]"
        onClick={openDialog}
      >
        <FileUp className="mr-1.5 h-4 w-4" />
        {withPrism(t("clientPrismPdf.open", { defaultValue: "Import PRISM report (PDF)" }))}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{withPrism(t("clientPrismPdf.open", { defaultValue: "Import PRISM report (PDF)" }))}</DialogTitle>
            <DialogDescription>
              {withPrism(
                t("clientPrismPdf.description", {
                  defaultValue:
                    "This stores the report PDF for your records; scores still come from the CSV, and your client does not see this file. Only a PDF file can be stored, up to 8 MB.",
                }),
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 pt-1">
            <Label htmlFor="client-prism-pdf-file">
              {withPrism(t("clientPrismPdf.fileLabel", { defaultValue: "PRISM report (PDF file)" }))}
            </Label>
            <input
              ref={fileRef}
              id="client-prism-pdf-file"
              type="file"
              accept=".pdf,application/pdf"
              onChange={() => setError(null)}
              className="block w-full text-sm text-[#6b7280] file:mr-3 file:rounded file:border-0 file:bg-[#3B5BFF] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white hover:file:bg-[#2A47CC]"
            />
            {/* Plain text on purpose: a server refusal is shown exactly as sent. */}
            {error && (
              <p role="alert" className="text-sm text-[#B91C1C]" data-testid="client-prism-pdf-error">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("clientProfile.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button
              className="bg-[#3B5BFF] text-white hover:bg-[#2A47CC]"
              disabled={upload.isPending}
              onClick={send}
            >
              {upload.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {t("clientPrismPdf.send", { defaultValue: "Upload" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
