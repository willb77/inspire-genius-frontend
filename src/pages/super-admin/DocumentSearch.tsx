import { useEffect, useState } from "react"
import SuperAdminLayout from "@/layouts/SuperAdminLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ExternalLink, FileSearch, Lock, ShieldCheck } from "lucide-react"
import { getToken } from "@/lib/storage"
import { DOCHUB_SEARCH_URL } from "@/constants/dochub"
import { Prism } from "@/components/shared/Prism"

/**
 * DocHub document-search launcher.
 *
 * The search page is a standalone page served by its own Lambda, not a React route. This page
 * does the one thing it cannot do for itself: hand it the signed-in super-admin session.
 * The service forwards that token to the platform's own GET /v1/me and requires the
 * super-admin role, so the token proves nothing by itself — the platform decides.
 *
 * The token travels in the URL **fragment** (`#igt=`). A fragment is never transmitted to a
 * server, so it stays out of API Gateway and Lambda access logs; the page strips it from the
 * address bar on load. Same handoff as the Asset Library launcher.
 */
export default function DocumentSearch() {
  const [token, setToken] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    // The access token MUST be read with getToken() from @/lib/storage — the accessor the axios
    // interceptor uses. secureStorage.ts is a different, incompatible scheme and silently
    // returns null (that is how the Asset Library launcher once shipped without a token).
    getToken().then((value) => {
      if (!cancelled) setToken(value ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const available = DOCHUB_SEARCH_URL !== ""
  const href = token
    ? `${DOCHUB_SEARCH_URL}#igt=${encodeURIComponent(token)}`
    : DOCHUB_SEARCH_URL

  return (
    <SuperAdminLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Document Search</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Search the InspiresGenius project document library by name, topic, author, type and date.
        </p>
      </div>

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSearch className="h-5 w-5" />
            Open Document Search
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3">
              <Lock className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
              <span>
                Super admins only. Every search re-checks your role with the platform.
                Personal and individual <Prism /> files are never in this index.
              </span>
            </li>
            <li className="flex gap-3">
              <FileSearch className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
              <span>
                Keyword search over each document&apos;s title and opening text. Search by meaning
                is available locally only.
              </span>
            </li>
          </ul>

          {!available ? (
            <div className="rounded-md border bg-muted/40 p-4 text-sm">
              <span className="font-medium">Not available in this environment.</span>{" "}
              Document Search is not deployed here.
            </div>
          ) : (
            <>
              <div className="rounded-md border bg-muted/40 p-4 text-sm">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
                  <div>
                    {token ? (
                      <>
                        <span className="font-medium">Your session will be passed on.</span>{" "}
                        Opening from here lets the platform confirm you are a super admin.
                      </>
                    ) : (
                      <>
                        <span className="font-medium">No active session token was found.</span>{" "}
                        Sign in again, then open Document Search from here.
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* A plain anchor, not window.open(): window.open(url, "_blank", "noopener")
                  returns null and can navigate the CURRENT tab instead. */}
              <Button asChild size="lg">
                <a href={href} target="_blank" rel="noopener noreferrer">
                  Open Document Search
                  <ExternalLink className="ml-2 h-4 w-4" />
                </a>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </SuperAdminLayout>
  )
}
