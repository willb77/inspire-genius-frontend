import { render, screen } from "@testing-library/react"
import { readFileSync } from "fs"
import { join } from "path"
import { FitThermometer } from "../FitThermometer"
import { FIXTURES } from "../__fixtures__/fitThermometerFixtures"

// Captured from the component BEFORE `showBands` existed, so this is what the
// person's own breakdown rendered then. The default must still be exactly that.
const GOLDEN: Record<string, string> = JSON.parse(
  readFileSync(join(__dirname, "__golden__", "fit-thermometer-default.json"), "utf8")
)

const BAND_WORDS = [
  /Develop & Train/i,
  /Stretch & Grow/i,
  /Lead & Coach/i,
  /onboarding support/i,
  /growth hire/i,
  /Blueprint hire/i,
  /Decision:/i,
]

describe("FitThermometer showBands", () => {
  it.each(Object.keys(FIXTURES))("renders byte-identically by default (%s)", (name) => {
    const { container } = render(<FitThermometer rows={FIXTURES[name]} />)
    expect(container.innerHTML).toBe(GOLDEN[name])
  })

  it.each(Object.keys(FIXTURES))("showBands={true} is the same as the default (%s)", (name) => {
    const { container } = render(<FitThermometer rows={FIXTURES[name]} showBands />)
    expect(container.innerHTML).toBe(GOLDEN[name])
  })

  it("the default still prints the band words (populated control for the absence below)", () => {
    render(<FitThermometer rows={FIXTURES.full} />)
    for (const w of BAND_WORDS) expect(document.body.textContent).toMatch(w)
  })

  it("showBands={false} prints no band name, decision wording, or band edge tick", () => {
    const { container } = render(<FitThermometer rows={FIXTURES.full} showBands={false} />)
    for (const w of BAND_WORDS) expect(container.textContent).not.toMatch(w)
    expect(container.querySelector('[role="img"]')?.getAttribute("aria-label") ?? "").not.toMatch(
      /Lead|Stretch|Develop/
    )
    expect(screen.getByText("Person score")).toBeInTheDocument()
    expect(container.textContent).toContain("87.5")
    const ticks = Array.from(container.querySelectorAll("span.border-l")).map((n) => n.textContent)
    expect(ticks).toEqual(["1", "100"])
  })

  it("showBands={false} keeps the measured-coverage note on a partial read", () => {
    const { container } = render(<FitThermometer rows={FIXTURES.partial} showBands={false} />)
    expect(container.textContent).toMatch(/Partial coverage: measured on 6 of the role's 9 top dimensions/)
    for (const w of BAND_WORDS) expect(container.textContent).not.toMatch(w)
  })

  it("showBands={false} with nothing measured places no marker and still says why", () => {
    const { container } = render(<FitThermometer rows={FIXTURES.none} showBands={false} />)
    expect(container.textContent).toMatch(/there is no marker to place/)
    expect(container.textContent).not.toContain("Person score")
  })
})
