import { useSyncExternalStore } from "react"

/**
 * HOME-9 (Dec 2026 Home Workspace) — the person's choice between the new Home
 * and today's Home, once `home_workspace_layout` is ON for them.
 *
 * Presentation only. The server switch decides whether the Workspace layout is
 * OFFERED; this decides which of the two a person looks at. Nothing server-side
 * reads it and no security decision may: it is per browser, and a person on a
 * second device starts on the new Home again.
 *
 * Its own key, `HOME_CHOICE_KEY` (`ui_home_choice`). It is deliberately NOT
 * `new_user_surfaces` (`lib/surfaceFlags.ts`): that key also switches Dashboard,
 * Coaches and Help, so reusing it would flip those pages from a Home toggle.
 *
 * Default is "new", so an absent or unreadable value changes nothing — the
 * server switch alone decides, exactly as before this file existed. Only the
 * literal "today" opts out. Read through `useSyncExternalStore` so the sidebar
 * (a different component tree) and other tabs follow the page.
 */
export type HomeChoice = "new" | "today"

/**
 * Defined here, not in `STORAGE_KEYS`: this module is read by the menu hook on
 * every layout, and suites that partially mock `@/constants/routes` (UserLayout's
 * does) would then see an undefined `STORAGE_KEYS` at import time.
 */
export const HOME_CHOICE_KEY = "ui_home_choice"
const KEY = HOME_CHOICE_KEY
const listeners = new Set<() => void>()
/** Fallback for storage that throws (private mode): the click must still work. */
let memory: HomeChoice = "new"

export function getHomeChoice(): HomeChoice {
  try {
    return localStorage.getItem(KEY) === "today" ? "today" : "new"
  } catch {
    return memory
  }
}

export function setHomeChoice(choice: HomeChoice): void {
  memory = choice
  try {
    if (choice === "today") localStorage.setItem(KEY, "today")
    else localStorage.removeItem(KEY)
  } catch {
    // keep the in-memory choice for this page load
  }
  listeners.forEach((l) => l())
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === KEY) onChange()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener("storage", onStorage)
  }
}

export function useHomeChoice(): HomeChoice {
  return useSyncExternalStore(subscribe, getHomeChoice, () => "new" as HomeChoice)
}
