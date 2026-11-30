import { z } from "zod"

/**
 * PW-MEET: the practitioner's Zoom room link. Mirrors the server's validator
 * (services/agent-engine/app/coach/zoom_link.py), which is authoritative; this
 * copy exists so a bad link is caught before a request AND so a link is never
 * rendered as an <a href> unless it passes. `https://` only, on zoom.us,
 * *.zoom.us, zoomgov.com or *.zoomgov.com, no userinfo, no backslash/whitespace.
 */
export const MAX_ZOOM_LINK = 500
const ZOOM_DOMAINS = ["zoom.us", "zoomgov.com"] as const
const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/
// eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
const BAD_CHARS_RE = /[\s\\\u0000-\u001f\u007f]/

/** True only for a link safe to put in an anchor's href. Blank is NOT a link. */
export function isZoomLink(value: string | null | undefined): boolean {
  const link = (value ?? "").trim()
  if (!link || link.length > MAX_ZOOM_LINK || BAD_CHARS_RE.test(link)) return false
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return false
  }
  if (url.protocol !== "https:") return false
  if (url.username || url.password || url.hostname.includes("@")) return false
  if (url.port !== "") return false // the default port is normalised to ""
  const host = url.hostname.toLowerCase()
  if (!HOST_RE.test(host)) return false
  return ZOOM_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))
}

/** The href to render, or null. Never returns anything but a validated https Zoom link. */
export function safeZoomHref(value: string | null | undefined): string | null {
  return isZoomLink(value) ? (value as string).trim() : null
}

/** Blank clears the saved link; anything else must be a Zoom link. */
export const zoomLinkFormSchema = z.object({
  link: z
    .string()
    .trim()
    .refine((v) => v === "" || isZoomLink(v), { message: "invalid" }),
})
export type ZoomLinkFormInput = z.input<typeof zoomLinkFormSchema>
export type ZoomLinkFormOutput = z.output<typeof zoomLinkFormSchema>
