import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { FullPrismProfileResponse, FullPrismScale } from "@/types/development"

const useMyFullPrism = jest.fn()
jest.mock("@/hooks/me/useMyDevelopment", () => ({
  useMyFullPrism: () => useMyFullPrism(),
}))

import HomePrismIndex from "../HomePrismIndex"
import MyPrismReadingSection from "@/components/user/development/MyPrismReadingSection"

const q = (data?: FullPrismProfileResponse) => ({
  data,
  isLoading: false,
  isError: false,
  error: null,
  refetch: jest.fn(),
})

const scale = (key: string, group: string) => ({ key, label: `L-${key}`, group, scores: { Underlying: 50 } })
const profile = (over: Partial<FullPrismProfileResponse> = {}): FullPrismProfileResponse => ({
  hasData: true,
  scales: [
    scale("a1", "Big Five"),
    scale("a2", "Big Five"),
    scale("a3", "Big Five"),
    scale("b1", "Emotional intelligence"),
    scale("b2", "Emotional intelligence"),
  ],
  colours: { Gold: 61, Green: 44 },
  missing: ["Foo"],
  coverage: 5,
  fromLegacyRows: false,
  isConflicted: false,
  conflicts: [],
  ...over,
})

beforeEach(() => useMyFullPrism.mockReset())

const traitScale = (key: string, group: string, u: number | undefined, extra: Partial<FullPrismScale> = {}): FullPrismScale => ({
  key,
  label: `L-${key}`,
  group,
  scores: u === undefined ? {} : { Underlying: u },
  ...extra,
})
const idx = () => within(screen.getByTestId("home-prism-index"))

it("lists one button row per section with a plain count, taken from the data", () => {
  useMyFullPrism.mockReturnValue(q(profile()))
  render(<HomePrismIndex />)
  const rows = idx().getAllByRole("listitem")
  expect(rows).toHaveLength(3)
  expect(rows[0]).toHaveTextContent("Your quadrant means")
  expect(rows[0]).toHaveTextContent("2 scores")
  expect(rows[1]).toHaveTextContent("Big Five")
  expect(rows[1]).toHaveTextContent("3 scores")
  expect(rows[2]).toHaveTextContent("Emotional intelligence")
  expect(rows[2]).toHaveTextContent("2 scores")
  for (const r of rows) expect(within(r).getByRole("button")).toBeInTheDocument()
  expect(screen.getByTestId("home-prism-index")).not.toHaveTextContent(/scales|values/)
  expect(idx().getByText(/Tap a section to read it/)).toBeInTheDocument()
  expect(screen.queryByText("L-a1")).not.toBeInTheDocument()
})

it("full names render with no truncation classes", () => {
  const long = "A very long section name that must never be cut short"
  useMyFullPrism.mockReturnValue(q(profile({ scales: [scale("z", long)] })))
  render(<HomePrismIndex />)
  expect(idx().getByText(long)).toBeVisible()
  const html = screen.getByTestId("home-prism-index").innerHTML
  expect(html).not.toMatch(/truncate|line-clamp/)
})

it("a section row opens the full reading with that section expanded, others collapsed", async () => {
  useMyFullPrism.mockReturnValue(q(profile()))
  render(<HomePrismIndex />)
  await userEvent.click(idx().getByRole("button", { name: /Big Five/ }))
  const dlg = within(screen.getByRole("dialog"))
  expect(dlg.getByText("L-a1")).toBeVisible()
  expect(dlg.queryByText("L-b1")).not.toBeInTheDocument()
  expect(dlg.getByText(/Not measured for you: Foo/)).toBeInTheDocument()
})

it("previews the highest Underlying trait, skipping missing and explicit non-trait scales", () => {
  useMyFullPrism.mockReturnValue(
    q(
      profile({
        scales: [
          traitScale("low", "G", 20),
          traitScale("high", "G", 80),
          traitScale("none", "G", undefined),
          traitScale("skew", "G", 99, { measures: null, band: null }),
        ],
        colours: null,
      }),
    ),
  )
  render(<HomePrismIndex />)
  const row = idx().getByRole("listitem")
  expect(row).toHaveTextContent("Strongest: L-high · 80")
  expect(row).not.toHaveTextContent("L-skew")
  expect(row).not.toHaveTextContent("L-low")
})

it("renders the band label and meaning when the backend supplies them", () => {
  useMyFullPrism.mockReturnValue(
    q(
      profile({
        scales: [
          traitScale("high", "G", 82, {
            measures: "How readily you take the lead",
            band: { label: "High", meaning: "You step forward early." },
          }),
        ],
        colours: null,
      }),
    ),
  )
  render(<HomePrismIndex />)
  const row = idx().getByRole("listitem")
  // Example row as rendered:
  expect(row).toHaveTextContent("G1 scoreStrongest: L-high · 82High — You step forward early.")
  expect(within(row).getByTitle("How readily you take the lead")).toHaveTextContent("High — You step forward early.")
})

it("renders no meaning line when the fields are absent (stable) or null", () => {
  useMyFullPrism.mockReturnValue(
    q(profile({ scales: [traitScale("a", "G", 70), traitScale("b", "H", 60, { measures: "x", band: null })], colours: null })),
  )
  render(<HomePrismIndex />)
  const rows = idx().getAllByRole("listitem")
  expect(rows[0]).toHaveTextContent("Strongest: L-a · 70")
  expect(rows[0].textContent).not.toMatch(/—/)
  expect(rows[1].textContent).not.toMatch(/—/)
  expect(within(rows[0]).queryByTitle(/./)).toBeNull()
})

it("Open full reading opens the reading with every section collapsed", async () => {
  useMyFullPrism.mockReturnValue(q(profile()))
  render(<HomePrismIndex />)
  expect(screen.queryByRole("button", { name: "Show scores" })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole("button", { name: "Open full reading" }))
  const dlg = within(screen.getByRole("dialog"))
  expect(dlg.queryByText("L-a1")).not.toBeInTheDocument()
  await userEvent.click(dlg.getByText("Emotional intelligence"))
  expect(dlg.getByText("L-b1")).toBeVisible()
})

it("with no report, shows the same empty state as the full tile", () => {
  useMyFullPrism.mockReturnValue(q(profile({ hasData: false, scales: [] })))
  render(<HomePrismIndex />)
  expect(screen.getByText(/Nothing here is estimated in the meantime/)).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "Open full reading" })).not.toBeInTheDocument()
})

it("a conflicted profile still gets the refusal, not the index", () => {
  useMyFullPrism.mockReturnValue(q(profile({ isConflicted: true, conflictMessage: "Disagree." })))
  render(<HomePrismIndex />)
  expect(screen.getByRole("alert")).toHaveTextContent("Disagree.")
  expect(screen.queryByTestId("home-prism-index")).not.toBeInTheDocument()
})

it("the reading used by My development stays flat: all scales visible, no collapsibles", () => {
  useMyFullPrism.mockReturnValue(q(profile()))
  render(<MyPrismReadingSection />)
  expect(screen.getByText("L-a1")).toBeVisible()
  expect(screen.getByText("L-b2")).toBeVisible()
  expect(screen.queryByTestId("prism-section-Big Five")).not.toBeInTheDocument()
})
