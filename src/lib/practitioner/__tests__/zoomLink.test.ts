import { isZoomLink, safeZoomHref, zoomLinkFormSchema } from "../zoomLink"

const GOOD = [
  "https://zoom.us/j/1",
  "https://us02web.zoom.us/j/1234567890?pwd=abc",
  "https://ZOOM.US/j/1",
  "https://zoom.us:443/j/1",
  "https://foo.zoomgov.com/j/9",
  "https://zoomgov.com/j/9",
  "  https://zoom.us/j/1  ",
]
const BAD = [
  "https://evilzoom.us/j/1",
  "https://zoom.us.evil.com/j/1",
  "https://notzoomgov.com/j/1",
  "http://zoom.us/j/1",
  "javascript:alert(1)",
  "javascript://zoom.us/%0aalert(1)",
  "data:text/html,zoom.us",
  "//zoom.us/j/1",
  "zoom.us/j/1",
  "https://zoom.us@evil.com/j/1",
  "https://user:pw@zoom.us/j/1", // pragma: allowlist secret
  "https://zoom.us\\@evil.com/j/1",
  "https://zoom.us:8443/j/1",
  "https://zoom.us./j/1",
  "https://zoom.us/j/1 https://evil.com",
  "https://zoom.us/j/\n1",
  "https://zооm.us/j/1", // Cyrillic o
  "https://zoom.us.com/j/1",
  "",
  "   ",
]

describe("isZoomLink", () => {
  it.each(GOOD)("accepts %s", (v) => expect(isZoomLink(v)).toBe(true))
  it.each(BAD)("refuses %j", (v) => {
    expect(isZoomLink(v)).toBe(false)
    expect(safeZoomHref(v)).toBeNull()
  })
  it("refuses null/undefined and over-long links", () => {
    expect(isZoomLink(null)).toBe(false)
    expect(isZoomLink(undefined)).toBe(false)
    expect(isZoomLink(`https://zoom.us/j/${"a".repeat(500)}`)).toBe(false)
  })
  it("safeZoomHref trims", () => {
    expect(safeZoomHref("  https://zoom.us/j/1 ")).toBe("https://zoom.us/j/1")
  })
})

describe("zoomLinkFormSchema", () => {
  it("allows blank (clears the link) and a Zoom link, refuses others", () => {
    expect(zoomLinkFormSchema.safeParse({ link: "" }).success).toBe(true)
    expect(zoomLinkFormSchema.safeParse({ link: "https://zoom.us/j/1" }).success).toBe(true)
    expect(zoomLinkFormSchema.safeParse({ link: "https://evilzoom.us/j/1" }).success).toBe(false)
  })
})
