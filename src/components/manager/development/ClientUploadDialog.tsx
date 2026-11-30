/**
 * STUDIO-ACT P3 (CSA #2279): upload a file about one client from the
 * practitioner Client Development Studio.
 *
 * No new backend and no new path. A PRISM report CSV goes through the same
 * import the client record uses (`useImportClientPrism`); a résumé, bio or
 * other document goes through the same presigned upload (`useUploadClientResource`).
 * Practitioner mount only: the Studio never renders this for a manager.
 *
 * A PRISM report PDF does not import scores, so the dialog says that instead of
 * offering it. A CSV import needs the client to have an account linked; when
 * the server refuses, it is shown in the server's own words.
 */
import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Loader2, Upload } from "lucide-react"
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
import { useImportClientPrism, useUploadClientResource } from "@/hooks/practitioner/useCoachClient"
import { apiErrorMessage } from "@/lib/apiErrorMessage"
import { isCsvFile } from "@/components/practitioner/clientPrismImportHelpers"
import { withPrism } from "@/lib/withPrism"

type UploadKind = "prism_csv" | "resume" | "bio" | "additional_info"

export type ClientUploadTarget = { clientId: string; name: string }

export function ClientUploadDialog({
  target,
  onClose,
}: {
  target: ClientUploadTarget | null
  onClose: () => void
}) {
  const { t: tp } = useTranslation("practitionerPages")
  const importPrism = useImportClientPrism()
  const uploadDoc = useUploadClientResource()
  const fileRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<UploadKind>("prism_csv")
  const [error, setError] = useState<string | null>(null)
  const pending = importPrism.isPending || uploadDoc.isPending

  function close() {
    setError(null)
    setKind("prism_csv")
    importPrism.reset()
    uploadDoc.reset()
    onClose()
  }

  function done(message: string) {
    toast.success(message)
    close()
  }

  function send() {
    if (!target) return
    const file = fileRef.current?.files?.[0]
    if (!file) {
      setError(tp("studioUpload.chooseFile", { defaultValue: "Choose a file to upload." }))
      return
    }
    setError(null)
    if (kind === "prism_csv") {
      if (!isCsvFile(file)) {
        setError(tp("clientPrismImport.csvOnly", { defaultValue: "A PRISM report imports as a CSV file only. Choose a .csv file." }))
        return
      }
      importPrism.mutate(
        { clientId: target.clientId, file },
        {
          onSuccess: () =>
            done(tp("studioUpload.prismDone", { name: target.name, defaultValue: "PRISM report imported for {{name}}." })),
          onError: (err) =>
            setError(
              apiErrorMessage(
                err,
                tp("clientPrismImport.failed", {
                  name: target.name,
                  defaultValue: "The import failed. Nothing was added to {{name}}’s profile.",
                }),
              ),
            ),
        },
      )
      return
    }
    uploadDoc.mutate(
      { clientId: target.clientId, resource: kind, file },
      {
        onSuccess: () =>
          done(tp("studioUpload.docDone", { name: target.name, defaultValue: "File added to {{name}}’s record." })),
        onError: (err: unknown) =>
          setError(err instanceof Error ? err.message : tp("matrix.uploadFailed", { defaultValue: "Upload failed." })),
      },
    )
  }

  const options: Array<{ value: UploadKind; label: string }> = [
    { value: "prism_csv", label: tp("studioUpload.kindPrism", { defaultValue: "PRISM report (CSV)" }) },
    { value: "resume", label: tp("studioUpload.kindResume", { defaultValue: "Résumé" }) },
    { value: "bio", label: tp("studioUpload.kindBio", { defaultValue: "Bio" }) },
    { value: "additional_info", label: tp("studioUpload.kindOther", { defaultValue: "Other document" }) },
  ]

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent data-testid="client-upload-dialog">
        <DialogHeader>
          <DialogTitle>
            {tp("studioUpload.title", { name: target?.name ?? "", defaultValue: "Upload files for {{name}}" })}
          </DialogTitle>
          <DialogDescription>
            {withPrism(
              tp("studioUpload.help", {
                defaultValue:
                  "A PRISM report imports from its CSV only; a PDF of a PRISM report does not carry scores. A résumé, bio or other document is stored on the client record.",
              }),
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="studio-upload-kind">{tp("studioUpload.kind", { defaultValue: "What are you uploading?" })}</Label>
            <select
              id="studio-upload-kind"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as UploadKind)
                setError(null)
              }}
              className="block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="studio-upload-file">{tp("studioUpload.file", { defaultValue: "File" })}</Label>
            <input
              ref={fileRef}
              id="studio-upload-file"
              type="file"
              accept={kind === "prism_csv" ? ".csv,text/csv" : undefined}
              onChange={() => setError(null)}
              className="block w-full text-sm text-[#6b7280] file:mr-3 file:rounded file:border-0 file:bg-[#3B5BFF] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white hover:file:bg-[#2A47CC]"
            />
          </div>
          {/* Plain text on purpose: a server refusal is shown exactly as sent. */}
          {error && (
            <p role="alert" className="text-sm text-[#B91C1C]" data-testid="client-upload-error">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {tp("clientProfile.cancel", { defaultValue: "Cancel" })}
          </Button>
          <Button
            type="button"
            className="bg-[#3B5BFF] text-white hover:bg-[#2A47CC]"
            disabled={pending}
            onClick={send}
          >
            {pending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
            )}
            {tp("matrix.upload", { defaultValue: "Upload" })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default ClientUploadDialog
