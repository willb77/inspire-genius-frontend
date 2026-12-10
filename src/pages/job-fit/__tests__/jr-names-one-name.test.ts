/**
 * My Journey QW1 — one name for one destination, and no step totals printed
 * beside each other. The destination is "Careers, Jobs & Salary" everywhere in
 * the menu, page titles, pills and the phase strip; none of the journey copy
 * states a "13 / 10 / 4" count. Locale files are read directly so the guard
 * covers all 7 languages.
 */
import fs from "node:fs"
import path from "node:path"
import { CAREERS_AND_JOBS_LABEL } from "@/constants/vertical-subnav"
import { USER_WORKSPACE_CAREERS_LABEL } from "@/constants/navigation"

type Tree = { [k: string]: Tree | string }

const LOCALES = path.resolve(__dirname, "../../../../public/locales")
const LANGS = ["en", "es", "fr", "pt", "it", "pl", "cs"]

function read(l: string, ns: string): Tree {
  return JSON.parse(fs.readFileSync(path.join(LOCALES, l, `${ns}.json`), "utf8")) as Tree
}

/** Value at a dotted path; fails loudly if the path is missing, so a guard cannot pass vacuously. */
function at(tree: Tree, dotted: string): string {
  let cur: Tree | string = tree
  for (const part of dotted.split(".")) {
    if (typeof cur === "string" || !(part in cur)) throw new Error(`missing locale path ${dotted}`)
    cur = cur[part]
  }
  if (typeof cur !== "string") throw new Error(`${dotted} is not a string`)
  return cur
}

describe("QW1 — one name", () => {
  it("the two menu constants agree", () => {
    expect(CAREERS_AND_JOBS_LABEL).toBe(USER_WORKSPACE_CAREERS_LABEL)
  })

  it.each(LANGS)("%s: every place that names the destination uses the same words", (l) => {
    const shell = read(l, "shellUi")
    const name = at(shell, "nav.items.Careers_Jobs_Salary")
    expect(name).toBeTruthy()
    expect(at(shell, "nav.sections.Careers_Jobs_Salary")).toBe(name)
    expect(JSON.stringify(shell)).not.toContain("Careers_and_Jobs")
    expect(at(shell, "talentStudio.stages.careers.title")).toBe(name)
    expect(at(read(l, "userPages"), "myRoadmap.careersJobsHeading")).toBe(name)
    const jf = read(l, "jobFitPages")
    expect(at(jf, "phaseStrip.label")).toContain(name)
    for (const [section, key] of [
      ["fitDetailPage", "backToCareersJobs"],
      ["fitPurpose", "headingCareersJobs"],
      ["fitPurpose", "introLeadCareersJobs"],
    ]) {
      expect(at(jf, `${section}.${key}`)).toContain(name)
    }
  })
})

describe("QW1 — no step totals", () => {
  it.each(LANGS)("%s: the phase strip and Direction card print a step number, not 'n of total'", (l) => {
    expect(at(read(l, "jobFitPages"), "phaseStrip.stepOf")).not.toContain("{{total}}")
    expect(at(read(l, "shellUi"), "quickDirection.step")).not.toContain("{{total}}")
  })

  it.each(LANGS)("%s: the Direction pages do not number themselves against the journey", (l) => {
    const d = read(l, "directionPages")
    for (const p of ["alignment.step6OfTheJourney", "goals.step5OfTheJourney", "salary.step4OfTheJourney"]) {
      expect(at(d, p)).not.toMatch(/\d/)
    }
  })
})
