import { useState, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import SuperAdminLayout from "@/layouts/SuperAdminLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertTriangle, FileSearch, Loader2, Lock, Search } from "lucide-react"
import { DOCHUB_SEARCH_URL } from "@/constants/dochub"
import { ROUTES } from "@/constants/routes"
import { Prism } from "@/components/shared/Prism"
import { useDocHubSearch, useDocHubWhoami } from "@/hooks/super-admin/useDocHub"
import type {
  DocHubError,
  DocHubResult,
  DocHubSearchParams,
} from "@/services/super-admin/dochub.service"

/**
 * DocHub document search, inside the app.
 *
 * Replaces the #948 launcher, which put the super-admin's full platform access token into a
 * link fragment (`…/app#igt=<token>`) for a standalone page on another origin. Here the
 * token never leaves this origin except in the `x-ig-token` request header to DocHub (see
 * dochub.service.ts), and DocHub re-checks the super-admin role with the platform on every
 * request. Nothing on this page — no href, no attribute, no text — carries the token.
 *
 * Every failure has its own message (expired session, wrong role, index not uploaded,
 * unreachable). None of them may render as an empty result list.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/
const optionalDate = z.string().refine((v) => v === "" || DATE.test(v), "Use a full date")

const schema = z
  .object({
    q: z.string().max(200),
    category: z.string().max(100),
    type: z.string().max(20),
    author: z.string().max(100),
    since: optionalDate,
    until: optionalDate,
  })
  .refine((v) => !v.since || !v.until || v.since <= v.until, {
    message: "The start date is after the end date",
    path: ["until"],
  })

type FormValues = z.infer<typeof schema>

const EMPTY: FormValues = { q: "", category: "", type: "", author: "", since: "", until: "" }

/** Open links only for real https URLs from the API; anything else renders as plain text. */
function safeHref(url: string | undefined): string | null {
  return typeof url === "string" && url.startsWith("https://") ? url : null
}

function ErrorPanel({ error, onRetry }: { error: DocHubError; onRetry: () => void }) {
  let title: string
  let body: ReactNode
  let retry = false
  switch (error.kind) {
    case "no-session":
    case "expired":
      title = "Your session has expired"
      body = (
        <>
          Sign in to InspiresGenius again, then reopen Document Search.{" "}
          <a className="underline font-medium" href={ROUTES.LOGIN}>
            Sign in
          </a>
        </>
      )
      break
    case "forbidden":
      title = "Super-admin access is required"
      body = "Document Search is available to InspiresGenius super admins only. Your account does not have that access."
      break
    case "verify-unavailable":
      title = "Could not verify your session just now"
      body = "This is usually temporary. Try again in a moment."
      retry = true
      break
    case "index-unavailable":
      title = "The document index is not available on this environment"
      body = "The search index has not been uploaded here yet, so there is nothing to search. This is not an empty result."
      retry = true
      break
    case "unconfigured":
      title = "Not available in this environment"
      body = "Document Search is not deployed here."
      break
    case "network":
      title = "Document Search could not be reached"
      body = "Check your connection and try again. If it keeps happening, the search service may not be accepting requests from this site yet."
      retry = true
      break
    default:
      title = "Document Search returned an error"
      body = error.message
      retry = true
  }
  return (
    <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
        <div className="space-y-2">
          <p className="font-medium">{title}</p>
          <p className="text-muted-foreground">{body}</p>
          {retry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              Try again
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

function ResultRow({ result }: { result: DocHubResult }) {
  const href = safeHref(result.url)
  const meta = [result.category, result.type, result.author, result.date].filter(Boolean).join(" · ")
  return (
    <li className="rounded-md border bg-card p-3">
      {href ? (
        <a className="font-medium text-primary underline-offset-2 hover:underline break-words" href={href} target="_blank" rel="noopener noreferrer">
          {result.name}
        </a>
      ) : (
        <span className="font-medium break-words">{result.name}</span>
      )}
      <p className="text-xs text-muted-foreground mt-1 break-words">
        {meta}
        {meta ? " — " : ""}
        {result.path}
      </p>
    </li>
  )
}

export default function DocumentSearch() {
  const available = DOCHUB_SEARCH_URL !== ""
  const whoami = useDocHubWhoami(available)
  // The submitted filters (all empty = the most recent documents). The search runs only once
  // the access check has passed.
  const [submitted, setSubmitted] = useState<DocHubSearchParams>(EMPTY)
  const search = useDocHubSearch(available && whoami.isSuccess ? submitted : null)

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY })
  const onSubmit = form.handleSubmit((values) => setSubmitted({ ...values }))
  const errors = form.formState.errors

  return (
    <SuperAdminLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Document Search</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Search the InspiresGenius project document library by name, topic, author, type and date.
        </p>
      </div>

      <Card className="max-w-4xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSearch className="h-5 w-5" />
            Search documents
            {whoami.data?.email ? (
              <span className="ml-auto text-xs font-normal text-muted-foreground">{whoami.data.email}</span>
            ) : null}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <p className="flex gap-3 text-sm text-muted-foreground">
            <Lock className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              Super admins only. Every search re-checks your role with the platform. Keyword search
              over each document&apos;s title and opening text. Personal and individual <Prism /> files
              are never in this index.
            </span>
          </p>

          {!available ? (
            <div className="rounded-md border bg-muted/40 p-4 text-sm">
              <span className="font-medium">Not available in this environment.</span>{" "}
              Document Search is not deployed here.
            </div>
          ) : whoami.isPending ? (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking your access…
            </p>
          ) : whoami.isError ? (
            <ErrorPanel error={whoami.error} onRetry={() => void whoami.refetch()} />
          ) : (
            <>
              <form onSubmit={onSubmit} className="space-y-3" role="search" aria-label="Document search">
                <div className="flex gap-2">
                  <Label htmlFor="dochub-q" className="sr-only">
                    Search
                  </Label>
                  <Input id="dochub-q" placeholder="Search by name or content" autoComplete="off" {...form.register("q")} />
                  <Button type="submit">
                    <Search className="mr-2 h-4 w-4" />
                    Search
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="space-y-1">
                    <Label htmlFor="dochub-category">Category</Label>
                    <Input id="dochub-category" autoComplete="off" {...form.register("category")} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dochub-type">Type</Label>
                    <Input id="dochub-type" placeholder="pdf, docx" autoComplete="off" {...form.register("type")} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dochub-author">Author</Label>
                    <Input id="dochub-author" autoComplete="off" {...form.register("author")} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dochub-since">From</Label>
                    <Input id="dochub-since" type="date" {...form.register("since")} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dochub-until">To</Label>
                    <Input id="dochub-until" type="date" {...form.register("until")} />
                    {errors.until?.message ? <p className="text-xs text-destructive">{errors.until.message}</p> : null}
                  </div>
                </div>
              </form>

              {search.isPending ? (
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Searching…
                </p>
              ) : search.isError ? (
                <ErrorPanel error={search.error} onRetry={() => void search.refetch()} />
              ) : search.data.length === 0 ? (
                <p role="status" className="text-sm text-muted-foreground">
                  No documents match. Try fewer words or clear a filter.
                </p>
              ) : (
                <div className="space-y-2">
                  <p role="status" className="text-sm text-muted-foreground">
                    {search.data.length} result{search.data.length === 1 ? "" : "s"}
                  </p>
                  <ul className="space-y-2">
                    {search.data.map((r) => (
                      <ResultRow key={r.path} result={r} />
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </SuperAdminLayout>
  )
}
