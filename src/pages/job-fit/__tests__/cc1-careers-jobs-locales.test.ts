/**
 * @jest-environment node
 *
 * CC-1 — the Careers and Jobs name must not show in English inside the six
 * non-English locales. The sidebar already translates it (shellUi nav.items);
 * these sentences used to carry the English name verbatim.
 */
import fs from "fs"
import path from "path"

const LOCALES = path.resolve(__dirname, "../../../../public/locales")
const LANGS = ["es", "fr", "pt", "it", "pl", "cs"]

function read(lang: string, ns: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(LOCALES, lang, `${ns}.json`), "utf8"))
}

describe("CC-1 Careers and Jobs locales", () => {
  it.each(LANGS)("%s: no English product name in jobFitPages and a translated My profile nav label", (lang) => {
    expect(JSON.stringify(read(lang, "jobFitPages"))).not.toContain("Careers and Jobs")
    const items = (read(lang, "shellUi").nav as { items: Record<string, string> }).items
    expect(items.My_profile).toBeTruthy()
    expect(items.My_profile).not.toBe("My profile")
    expect(items.Careers_and_Jobs).not.toBe("Careers and Jobs")
  })
})
