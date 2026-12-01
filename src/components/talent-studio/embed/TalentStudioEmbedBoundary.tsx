import { useContext, useMemo, type ReactNode } from "react"
import { UNSAFE_NavigationContext as NavigationContext, type Navigator } from "react-router-dom"
import { rebaseTo } from "./embedRebase"

/**
 * FE-TALENT — keeps the pages inside it in Talent Studio.
 *
 * Wraps the router's navigator so every `<Link>` href, link click and
 * `navigate()` from the embedded vertical page goes through
 * {@link rebaseTo}. The location itself is untouched, so route matching,
 * params and the pages' own tests are exactly as they are in the vertical.
 * Only the destinations in `EMBED_REBASE_RULES` change; everything else passes
 * through unchanged. Needs a non-data router (the app uses `BrowserRouter`).
 */
export default function TalentStudioEmbedBoundary({ base, children }: { base: string; children: ReactNode }) {
  const outer = useContext(NavigationContext)
  const value = useMemo(() => {
    const nav = outer.navigator
    const navigator: Navigator = {
      ...nav,
      createHref: (to) => nav.createHref(rebaseTo(to, base)),
      push: (to, state, opts) => nav.push(rebaseTo(to, base), state, opts),
      replace: (to, state, opts) => nav.replace(rebaseTo(to, base), state, opts),
    }
    return { ...outer, navigator }
  }, [outer, base])
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>
}
