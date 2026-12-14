import { useRef, useState, type ChangeEvent } from "react"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangle, CheckCircle2, Loader2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Prism } from "@/components/shared/Prism"
import { useDocHubUpload } from "@/hooks/super-admin/useDocHub"
import {
  checkUploadFile,
  type DocHubError,
  type DocHubUploadsConfig,
} from "@/services/super-admin/dochub.service"
import { formatBytes, uploadErrorText } from "./uploadText"

const schema = z.object({
  category: z.string().min(1, "Pick a category"),
  attested: z.boolean().refine((v) => v, "Tick the confirmation box"),
})

type FormValues = z.infer<typeof schema>

function ErrorNote({ error, maxBytes }: { error: DocHubError; maxBytes: number }) {
  const t = uploadErrorText(error, maxBytes)
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
      <div>
        <p className="font-medium">{t.title}</p>
        <p className="text-muted-foreground">{t.body}</p>
      </div>
    </div>
  )
}

/**
 * Upload one document to DocHub. Rendered only when /whoami reports uploads enabled. The file
 * goes straight to storage on a presigned POST; the server re-checks type, size and content
 * and scans for secrets, and the outcome appears in the uploads list below.
 */
export function DocHubUploadPanel({ config }: { config: DocHubUploadsConfig }) {
  const upload = useDocHubUpload(config)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<DocHubError | null>(null)
  const [progress, setProgress] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const categories = config.categories
  const noCategories = config.categoriesUnavailable || categories.length === 0

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { category: "", attested: false },
  })
  const attested = form.watch("attested")
  const category = form.watch("category")

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    // Never reset a transfer in flight: reset() detaches the observer without cancelling the
    // storage POST, so the first upload would lose its completion feedback and onSuccess.
    if (upload.isPending) return
    const f = e.target.files?.[0] ?? null
    upload.reset()
    setProgress(0)
    if (!f) {
      setFile(null)
      setFileError(null)
      return
    }
    const refused = checkUploadFile(f, config)
    setFileError(refused)
    setFile(refused ? null : f)
  }

  const onSubmit = form.handleSubmit((values) => {
    if (!file || upload.isPending) return
    setProgress(0)
    upload.mutate(
      { input: { file, category: values.category, attested: values.attested }, onProgress: setProgress },
      {
        onSuccess: () => {
          setFile(null)
          form.reset({ category: values.category, attested: false })
          if (fileInput.current) fileInput.current.value = ""
        },
      },
    )
  })

  const canSubmit = !!file && !fileError && !!category && attested === true && !upload.isPending && !noCategories

  return (
    <section aria-labelledby="dochub-upload-heading" className="space-y-3 rounded-md border p-4">
      <h2 id="dochub-upload-heading" className="flex items-center gap-2 text-base font-semibold">
        <Upload className="h-4 w-4" /> Upload a document
      </h2>
      <p className="text-sm text-muted-foreground">
        Uploads are published to this search immediately, under your name. Accepted:{" "}
        {config.types.join(", ")}; up to {formatBytes(config.maxBytes)}.
      </p>

      {noCategories ? (
        <div role="alert" className="rounded-md border bg-muted/40 p-3 text-sm">
          <span className="font-medium">Uploading is unavailable right now.</span> The category list could not be
          loaded, and every upload needs a category. Reload the page in a moment.
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-3" aria-label="Upload a document">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="dochub-upload-file">File</Label>
              <input
                id="dochub-upload-file"
                ref={fileInput}
                type="file"
                disabled={upload.isPending}
                accept={config.types.map((t) => `.${t}`).join(",")}
                onChange={onFile}
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dochub-upload-category">Category</Label>
              <select
                id="dochub-upload-category"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register("category")}
              >
                <option value="">Choose a category…</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Controller
              control={form.control}
              name="attested"
              render={({ field }) => (
                <Checkbox
                  id="dochub-upload-attest"
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                  className="mt-0.5"
                />
              )}
            />
            <Label htmlFor="dochub-upload-attest" className="text-sm font-normal leading-snug">
              I confirm this document contains no personal data, no individual <Prism /> results, no résumés and no
              financial data.
            </Label>
          </div>

          {fileError ? <ErrorNote error={fileError} maxBytes={config.maxBytes} /> : null}
          {upload.isError ? <ErrorNote error={upload.error} maxBytes={config.maxBytes} /> : null}

          {upload.isPending ? (
            <div role="status" className="space-y-1 text-sm text-muted-foreground">
              <p className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Uploading… {progress}%
              </p>
              <Progress value={progress} aria-label="Upload progress" />
            </div>
          ) : null}
          {upload.isSuccess ? (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <CheckCircle2 className="h-4 w-4" /> Uploaded. It is being checked now; its status is in the list below.
            </p>
          ) : null}

          <Button type="submit" disabled={!canSubmit}>
            <Upload className="mr-2 h-4 w-4" />
            Upload
          </Button>
        </form>
      )}
    </section>
  )
}
