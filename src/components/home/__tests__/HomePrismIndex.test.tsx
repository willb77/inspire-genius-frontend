import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { FullPrismProfileResponse } from "@/types/development"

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

it("lists each section with its count, taken from the data", () => {
  useMyFullPrism.mockReturnValue(q(profile()))
  render(<HomePrismIndex />)
  const idx = within(screen.getByTestId("home-prism-index"))
  expect(idx.getByText("Big Five").parentElement).toHaveTextContent("3 scales")
  expect(idx.getByText("Emotional intelligence").parentElement).toHaveTextContent("2 scales")
  expect(idx.getByText("Your quadrant means").parentElement).toHaveTextContent("2 values")
  expect(idx.getAllByRole("listitem")).toHaveLength(3)
  expect(screen.queryByText("L-a1")).not.toBeInTheDocument()
})

it("a section opens the full reading with that section expanded, others collapsed", async () => {
  useMyFullPrism.mockReturnValue(q(profile()))
  render(<HomePrismIndex />)
  await userEvent.click(within(screen.getByTestId("home-prism-index")).getByText("Big Five"))
  const dlg = within(screen.getByRole("dialog"))
  expect(dlg.getByText("L-a1")).toBeVisible()
  expect(dlg.queryByText("L-b1")).not.toBeInTheDocument()
  expect(dlg.getByText(/Not measured for you: Foo/)).toBeInTheDocument()
})

it("Show scores opens the reading with every section collapsed", async () => {
  useMyFullPrism.mockReturnValue(q(profile()))
  render(<HomePrismIndex />)
  await userEvent.click(screen.getByRole("button", { name: "Show scores" }))
  const dlg = within(screen.getByRole("dialog"))
  expect(dlg.queryByText("L-a1")).not.toBeInTheDocument()
  await userEvent.click(dlg.getByText("Emotional intelligence"))
  expect(dlg.getByText("L-b1")).toBeVisible()
})

it("with no report, shows the same empty state as the full tile", () => {
  useMyFullPrism.mockReturnValue(q(profile({ hasData: false, scales: [] })))
  render(<HomePrismIndex />)
  expect(screen.getByText(/Nothing here is estimated in the meantime/)).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "Show scores" })).not.toBeInTheDocument()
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
