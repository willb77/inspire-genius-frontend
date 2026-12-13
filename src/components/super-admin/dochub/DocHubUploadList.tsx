import { useState } from "react"
import { AlertTriangle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useDocHubUnpublish, useDocHubUploads } from "@/hooks/super-admin/useDocHub"
import type { DocHubUpload } from "@/services/super-admin/dochub.service"
import { describeUploadStatus, isUnpublishable, uploadErrorText, type UploadTone } from "./uploadText"

const TONE: Record<UploadTone, string> = {
  pending: "bg-muted text-foreground",
  ok: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  warn: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  bad: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
}

function formatDate(seconds: number | null): string {
  if (seconds === null) return ""
  return new Date(seconds * 1000).toISOString().slice(0, 10)
}

function UploadRow({ upload, maxMb }: { upload: DocHubUpload; maxMb: number }) {
  const [confirming, setConfirming] = useState(false)
  const unpublish = useDocHubUnpublish()
  const s = describeUploadStatus(upload.status, upload.reason)
  const meta = [upload.category, upload.uploader, formatDate(upload.createdAt)].filter(Boolean).join(" · ")

  return (
    <li className="rounded-md border bg-card p-3 text-sm" data-testid={`upload-${upload.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium break-words">{upload.name || "(unnamed)"}</span>
        <span className={cn("rounded px-2 py-0.5 text-xs font-medium", TONE[s.tone])}>{s.label}</span>
        {isUnpublishable(upload.status) && !confirming ? (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setConfirming(true)}>
            Unpublish
          </Button>
        ) : null}
      </div>
      {meta ? <p className="mt-1 text-xs text-muted-foreground break-words">{meta}</p> : null}
      {s.detail ? <p className="mt-1 text-xs text-muted-foreground">{s.detail}</p> : null}

      {confirming ? (
        <div role="group" aria-label={`Confirm unpublish of ${upload.name}`} className="mt-2 flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-2">
          <span className="text-xs">
            Remove “{upload.name}” from search? It stops appearing in search and cannot be opened here; the stored file is not deleted.
          </span>
          <Button
            size="sm"
            variant="destructive"
            disabled={unpublish.isPending}
            onClick={() =>
              unpublish.mutate(upload.id, {
                onSuccess: () => setConfirming(false),
              })
            }
          >
            {unpublish.isPending ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
            Yes, unpublish
          </Button>
          <Button size="sm" variant="ghost" disabled={unpublish.isPending} onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : null}

      {unpublish.isError ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {uploadErrorText(unpublish.error, maxMb).title}. {uploadErrorText(unpublish.error, maxMb).body}
        </p>
      ) : null}
      {unpublish.isSuccess && unpublish.data.recompactPending ? (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          Unpublished. Search may keep showing it for a few minutes while the index catches up.
        </p>
      ) : null}
    </li>
  )
}

/** Every upload and its state, newest first. A failure is an error panel, never an empty list. */
export function DocHubUploadList({ maxBytes }: { maxBytes: number }) {
  const uploads = useDocHubUploads(true)
  const maxMb = Math.floor(maxBytes / (1024 * 1024))

  return (
    <section aria-labelledby="dochub-uploads-heading" className="space-y-2">
      <h2 id="dochub-uploads-heading" className="text-base font-semibold">
        Uploads
      </h2>
      {uploads.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading uploads…
        </p>
      ) : uploads.isError ? (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
          <div className="space-y-2">
            <p className="font-medium">The uploads list could not be loaded. {uploadErrorText(uploads.error, maxMb).title}.</p>
            <p className="text-muted-foreground">{uploadErrorText(uploads.error, maxMb).body}</p>
            <Button variant="outline" size="sm" onClick={() => void uploads.refetch()}>
              Try again
            </Button>
          </div>
        </div>
      ) : uploads.data.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          Nothing has been uploaded yet.
        </p>
      ) : (
        <ul className="space-y-2">
          {uploads.data.map((u) => (
            <UploadRow key={u.id} upload={u} maxMb={maxMb} />
          ))}
        </ul>
      )}
    </section>
  )
}
