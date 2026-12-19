import { DocHubError } from "@/services/super-admin/dochub.service"
import { formatBytes, libraryOpenErrorText, uploadErrorText } from "../uploadText"

const MIB = 1024 * 1024

describe("formatBytes", () => {
  it.each([
    [25 * MIB, "25 MB"],
    [1.5 * MIB, "1.5 MB"],
    [MIB, "1 MB"],
    [2048, "2 KB"],
    [1000, "1000 bytes"],
    [0, "0 bytes"],
    [-1, "an unknown size"],
  ])("%d → %s", (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text)
  })
})

describe("uploadErrorText oversize", () => {
  it("names the configured limit exactly", () => {
    expect(uploadErrorText(new DocHubError("oversize", "x"), 25 * MIB).body).toBe("The limit is 25 MB. Nothing was uploaded.")
    expect(uploadErrorText(new DocHubError("oversize", "x"), 1000).body).toBe("The limit is 1000 bytes. Nothing was uploaded.")
  })

  it("without a limit, says so plainly instead of inventing one", () => {
    expect(uploadErrorText(new DocHubError("oversize", "x")).body).toBe("The file is larger than the upload limit. Nothing was uploaded.")
  })
})

describe("libraryOpenErrorText", () => {
  it.each([
    ["expired", "Your session has expired. Sign in again."],
    ["no-session", "Your session has expired. Sign in again."],
    ["library-forbidden", "You don't have access to open this document."],
    ["forbidden", "You don't have access to open this document."],
    ["library-copy-missing", "The copy is not available."],
    ["library-not-found", "That document is no longer available."],
    ["library-no-copy", "There is no private copy of this document yet."],
    ["library-unavailable", "Couldn't open this document just now. Try again."],
    ["server", "Couldn't open this document just now. Try again."],
  ] as const)("%s", (kind, text) => {
    expect(libraryOpenErrorText(new DocHubError(kind, "x"))).toBe(text)
  })

  it("never uses the upload unpublish wording", () => {
    for (const k of ["library-not-found", "library-no-copy"] as const) {
      expect(libraryOpenErrorText(new DocHubError(k, "x"))).not.toMatch(/unpublish|not published/i)
    }
  })
})
