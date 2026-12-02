import { render, screen } from "@testing-library/react"
import { BehavioralMapDialog } from "../BehavioralMapDialog"

jest.mock("@/components/prism/PrismSelfMapContent", () => ({
  PrismSelfMapContent: () => <div data-testid="self-map" />,
}))

describe("BehavioralMapDialog (Home -> Behavioral Scores / View Scores)", () => {
  it("opens the map in a dialog that fits the screen and scrolls, so the score panel is never off the bottom", () => {
    render(<BehavioralMapDialog open onOpenChange={() => {}} hideTrigger />)
    const dialog = screen.getByRole("dialog")
    expect(screen.getByTestId("self-map")).toBeInTheDocument()
    expect(dialog.className).toContain("max-h-[92vh]")
    expect(dialog.className).toContain("overflow-y-auto")
  })

  it("mounts nothing (and fetches nothing) while closed", () => {
    render(<BehavioralMapDialog />)
    expect(screen.queryByTestId("self-map")).not.toBeInTheDocument()
  })
})
