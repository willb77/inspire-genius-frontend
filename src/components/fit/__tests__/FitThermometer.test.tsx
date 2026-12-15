import { render, screen } from "@testing-library/react"
import type { PerDimensionFit } from "@/types/job-fit"
import { FitThermometer } from "../FitThermometer"
import { bandFor, selectRoleDimensions, thermometerModel } from "../FitThermometerModel"

let id = 0
const row = (
  category: PerDimensionFit["category"],
  benchmark: number,
  candidate: number | null,
  dimensionId: number = ++id
): PerDimensionFit => ({
  category,
  dimensionId,
  dimensionName: `d${dimensionId}`,
  benchmarkScore: benchmark,
  candidateScore: candidate,
  gap: candidate === null ? null : candidate - benchmark,
  coaching: "",
  measured: candidate !== null,
})

/** Three categories, three role-top dimensions each (benchmark 90/80/70), plus lower ones that must be ignored. */
function nineRows(person: (cat: PerDimensionFit["category"], rank: number) => number | null) {
  const out: PerDimensionFit[] = []
  for (const cat of ["behavior", "aptitude", "core-trait"] as const) {
    ;[90, 80, 70].forEach((b, i) => out.push(row(cat, b, person(cat, i))))
    out.push(row(cat, 10, 100)) // low for the role, a personal strength: must not be selected
  }
  return out
}

describe("selectRoleDimensions", () => {
  it("takes the role's three highest per category, nine in all", () => {
    const rows = nineRows(() => 50)
    const sel = selectRoleDimensions(rows)
    expect(sel).toHaveLength(9)
    expect(sel.every((d) => d.benchmarkScore >= 70)).toBe(true)
    for (const cat of ["behavior", "aptitude", "core-trait"]) {
      expect(sel.filter((d) => d.category === cat).map((d) => d.benchmarkScore)).toEqual([90, 80, 70])
    }
  })

  it("uses what a short category has", () => {
    const sel = selectRoleDimensions([row("behavior", 60, 1), row("behavior", 40, 1), row("aptitude", 50, 1)])
    expect(sel).toHaveLength(3)
  })

  it("breaks ties at the third place by dimensionId ascending", () => {
    const rows = [
      row("behavior", 90, 1, 9),
      row("behavior", 80, 1, 8),
      row("behavior", 70, 1, 30), // tied for third; higher id loses
      row("behavior", 70, 1, 5), // tied for third; lower id wins
    ]
    expect(selectRoleDimensions(rows).map((d) => d.dimensionId)).toEqual([9, 8, 5])
    expect(selectRoleDimensions([...rows].reverse()).map((d) => d.dimensionId)).toEqual([9, 8, 5])
  })
})

describe("thermometerModel", () => {
  it("scores the person on the ROLE's nine dimensions: sum of nine / 9 over sum of nine / 9", () => {
    // person scores 45 on every role-top dimension; role top nine average 80
    const m = thermometerModel(nineRows(() => 45))!
    expect(m.blueprintAverage).toBe(80)
    expect(m.personAverage).toBe(45)
    expect(m.personPercent).toBe(56.3) // 45 / 80
    expect(m.band?.key).toBe("stretch")
    expect(m.coverage).toEqual({ measured: 9, selected: 9 })
  })

  it("the bug: strong elsewhere but weak on the role's top dimensions lands in Develop & Train", () => {
    // Person scores 100 on every dimension the role does NOT prioritise and 30 on the role's nine.
    // Own-top-three scoring would read 100/80 and land in Lead & Coach.
    const m = thermometerModel(nineRows(() => 30))!
    expect(m.personAverage).toBe(30)
    expect(m.personPercent).toBe(37.5)
    expect(m.band?.key).toBe("develop")
  })

  it("divides by the number selected when a category is short", () => {
    const m = thermometerModel([row("behavior", 80, 40), row("behavior", 60, 30), row("aptitude", 70, 35)])!
    expect(m.blueprintAverage).toBeCloseTo(70, 5) // (80+60+70)/3, not /9
    expect(m.personAverage).toBeCloseTo(35, 5)
    expect(m.personPercent).toBe(50)
  })

  it("leaves unmeasured selected dimensions out of BOTH sides and reports coverage", () => {
    const rows = [row("behavior", 100, null), row("aptitude", 60, 30), row("core-trait", 60, 60)]
    const m = thermometerModel(rows)!
    expect(m.coverage).toEqual({ measured: 2, selected: 3 })
    expect(m.personAverage).toBe(45) // (30+60)/2, not /3 and not a zero
    expect(m.personPercent).toBe(75) // 45 / 60: role mean over the same two
  })

  it("has no marker when none of the role's dimensions were measured", () => {
    const m = thermometerModel([row("behavior", 80, null)])!
    expect(m.personPercent).toBeNull()
    expect(m.band).toBeNull()
    expect(m.coverage).toEqual({ measured: 0, selected: 1 })
  })

  it("is null with no usable blueprint", () => {
    expect(thermometerModel([])).toBeNull()
    expect(thermometerModel([row("behavior", 0, 50)])).toBeNull()
  })

  it("keeps the real percent above 100 but holds the marker at the end", () => {
    const m = thermometerModel([row("behavior", 50, 75)])!
    expect(m.personPercent).toBe(150)
    expect(m.markerPercent).toBe(100)
    expect(m.band?.key).toBe("lead")
  })

  it("floors the percent at 1", () => {
    expect(thermometerModel([row("behavior", 100, 0)])!.personPercent).toBe(1)
  })
})

describe("bandFor", () => {
  it.each([
    [1, "develop"],
    [49.9, "develop"],
    [50, "stretch"],
    [64.9, "stretch"],
    [65, "lead"],
    [100, "lead"],
  ])("%s → %s", (p, key) => expect(bandFor(p).key).toBe(key))
})

describe("<FitThermometer>", () => {
  it("prints the person's number and the blueprint end with no number", () => {
    const { container } = render(
      <FitThermometer rows={[row("behavior", 80, 50), row("aptitude", 80, 50), row("core-trait", 80, 50)]} />
    )
    expect(screen.getByText("62.5")).toBeInTheDocument() // person 50/80
    expect(screen.getByText("100% blueprint")).toBeInTheDocument()
    expect(screen.queryByText("80")).toBeNull() // blueprint average is never printed
    expect(container.querySelector("[data-fit-thermometer]")).not.toBeNull()
    expect(screen.getByText("Lead & Coach")).toBeInTheDocument()
    expect(screen.getAllByText(/Decision:/).length).toBe(3)
    expect(screen.queryByText(/Partial coverage/)).toBeNull()
  })

  it("says so when the read is partial", () => {
    render(<FitThermometer rows={[row("behavior", 80, 50), row("aptitude", 80, null), row("core-trait", 80, 50)]} />)
    expect(screen.getByText(/Partial coverage: measured on 2 of the role's 3 top dimensions/)).toBeInTheDocument()
  })

  it("explains an empty marker", () => {
    render(<FitThermometer rows={[row("behavior", 80, null)]} />)
    expect(screen.getByText(/no marker to place/)).toBeInTheDocument()
  })

  it("renders nothing without a blueprint", () => {
    const { container } = render(<FitThermometer rows={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe("fitThermometerEnabled", () => {
  afterEach(() => localStorage.clear())
  it("is off by default and on only for the exact value", async () => {
    const { fitThermometerEnabled } = await import("../fit")
    expect(fitThermometerEnabled()).toBe(false)
    localStorage.setItem("fit_thermometer", "yes")
    expect(fitThermometerEnabled()).toBe(false)
    localStorage.setItem("fit_thermometer", "true")
    expect(fitThermometerEnabled()).toBe(true)
  })
})
