import { useEffect } from "react"
import { useNavigate } from "react-router-dom"
import LoadingSpinner from "@/components/LoadingSpinner"
import { checkForUpdate } from "@/lib/buildVersion"

/**
 * The global `*` route (BOUNCE-1, 2026-12-04).
 *
 * After a deploy, the service worker answers the first full page load from
 * its precached index.html, so that load runs the PREVIOUS bundle. A path that
 * is new in the deploy has no route there and used to fall straight into
 * `<Navigate to="/login" replace />`; the auth-page redirect then sent a
 * signed-in user to their role home, and the stale-bundle check — which
 * settles after that navigation — reloaded the role home. The page the user
 * asked for was lost.
 *
 * Here the fallback waits for that same check first. If a newer build is
 * live, `checkForUpdate()` reloads THIS url and the new bundle routes it. If
 * not (same build, offline, error, or no answer within the cap), it goes to
 * `/login` exactly as before — with no `state.from`, deliberately: a return-to
 * on an unknown path would loop between `/login` and this route. Loops on the
 * reload side are prevented by `checkForUpdate`'s one-shot flag.
 *
 * This only helps deploys after it is live: on the first load after a deploy
 * the code running is the previous bundle's.
 */
export const UNKNOWN_ROUTE_CHECK_TIMEOUT_MS = 3000

export function UnknownRouteFallback() {
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const cap = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), UNKNOWN_ROUTE_CHECK_TIMEOUT_MS)
    })

    void Promise.race([checkForUpdate().catch(() => false), cap]).then((reloading) => {
      if (cancelled || reloading) return
      navigate("/login", { replace: true })
    })

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [navigate])

  return <LoadingSpinner />
}
