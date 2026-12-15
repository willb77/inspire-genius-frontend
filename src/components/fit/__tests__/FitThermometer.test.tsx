import { render, screen } from "@testing-library/react"
import type { PerDimensionFit } from "@/types/job-fit"
import { FitThermometer } from "../FitThermometer"
import { bandFor, thermometerModel, topAverage } from "../FitThermometerModel"

let id = 0
const row = (
  category: PerDimensionFit["category"],
  benchmark: number,
  candidate: number | null
): PerDimensionFit => ({
  category,
  dimensionId: ++id,
  dimensionName: `d${id}`,
  benchmarkScore: benchmark,
  candidateScore: candidate,
  gap: candidate === null ? null : candidate - benchmark,
  coaching: "",
  measured: candidate !== null,
})

describe("topAverage", () => {
  it("averages the three highest", () => {
    expect(topAverage([10, 90, 60, 80, 20])).toBeCloseTo(76.667, 2)
  })
  it("averages what exists when fewer than three", () => {
    expect(topAverage([40, 60])).toBe(50)
  })
  it("is null for nothing", () => {
    expect(topAverage([])).toBeNull()
  })
})

describe("thermometerModel", () => {
  it("pools all three categories and places the person against the blueprint", () => {
    const rows = [
      row("behavior", 90, 45),
      row("aptitude", 80, 60),
      row("core-trait", 70, 35),
      row("behavior", 10, 5),
    ]
    const m = thermometerModel(rows)!
    expect(m.blueprintAverage).toBe(80) // (90+80+70)/3
    expect(m.personAverage).toBeCloseTo(46.667, 2) // (45+60+35)/3
    expect(m.personPercent).toBe(58.3) // 46.667 / 80
    expect(m.band?.key).toBe("stretch")
  })

  it("leaves unmeasured dimensions out of the person's average", () => {
    const m = thermometerModel([row("behavior", 80, 50), row("aptitude", 80, null), row("core-trait", 80, 70)])!
    expect(m.personAverage).toBe(60)
  })

  it("has no marker when nothing was measured", () => {
    const m = thermometerModel([row("behavior", 80, null)])!
    expect(m.personPercent).toBeNull()
    expect(m.band).toBeNull()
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
