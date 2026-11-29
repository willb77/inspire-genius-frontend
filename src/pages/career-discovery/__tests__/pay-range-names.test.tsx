/**
 * @jest-environment jsdom
 *
 * F1 (2026-11-29, R2). A career area's pay is a roll-up across several
 * occupations, so "Experienced up to $351,600" must say which occupation sets
 * the top. The server now sends `lowOccupation` / `highOccupation`; PayRange
 * names them when present and renders exactly what it did before when absent.
 */
import { render } from "@testing-library/react"
import { PayRange } from "../DiscoveryParts"
import type { WageRange } from "@/types/career-discovery"

const BASE: WageRange = { low: 78360, median: 159670, high: 351600, source: "BLS OEWS", asOf: "2025-05" }
const text = () => document.body.textContent ?? ""

describe("PayRange names the occupation behind each end", () => {
  it("shows both titles, with the 'from' / 'up to' wording", () => {
    render(
      <PayRange
        range={{
          ...BASE,
          lowOccupation: { soc: "23-2011", title: "Paralegals" },
          highOccupation: { soc: "23-1011", title: "Lawyers" },
        }}
      />,
    )
    expect(text()).toContain("Entry from $78,360 (Paralegals)")
    expect(text()).toContain("Median $159,670")
    expect(text()).toContain("Experienced up to $351,600 (Lawyers)")
    expect(text()).toContain("BLS OEWS, 2025-05")
  })

  it("with no titles it renders exactly what it did before", () => {
    render(<PayRange range={BASE} />)
    expect(text()).toContain("Entry $78,360")
    expect(text()).toContain("Experienced $351,600")
    expect(text()).not.toContain("from")
    expect(text()).not.toContain("up to")
    expect(text()).not.toContain("(")
  })

  it("names only the end it has a title for, and never prints an empty pair of brackets", () => {
    render(<PayRange range={{ ...BASE, highOccupation: { soc: "23-1011", title: "Lawyers" } }} />)
    expect(text()).toContain("Entry $78,360")
    expect(text()).toContain("Experienced up to $351,600 (Lawyers)")
    expect(text()).not.toContain("()")
  })

  it("treats a blank or null title as absent", () => {
    render(
      <PayRange
        range={{
          ...BASE,
          lowOccupation: { soc: "x", title: "   " },
          highOccupation: null,
        }}
      />,
    )
    expect(text()).toContain("Entry $78,360")
    expect(text()).not.toContain("()")
    expect(text()).not.toContain("null")
  })

  it("no data still says so", () => {
    render(<PayRange range={null} />)
    expect(text()).toContain("No pay data on file")
  })
})
