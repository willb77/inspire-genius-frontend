/**
 * @jest-environment jsdom
 *
 * HOME-9 — the New Home / Today's Home control. It marks the current side,
 * writes the per-browser choice on click, and shows its labels from the
 * translation keys (every locale has them; the parity gate enforces that).
 */
import { fireEvent, render, screen } from "@testing-library/react"
import { HomeVersionToggle } from "@/components/home/HomeVersionToggle"
import { getHomeChoice, setHomeChoice } from "@/pages/user/home/homeChoice"

beforeEach(() => {
  localStorage.clear()
  setHomeChoice("new")
})

describe("HomeVersionToggle", () => {
  it("marks the current side pressed", () => {
    const { rerender } = render(<HomeVersionToggle current="new" />)
    expect(screen.getByRole("group", { name: "Choose which Home to show" })).toBeInTheDocument()
    expect(screen.getByTestId("home-version-toggle-new")).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByTestId("home-version-toggle-today")).toHaveAttribute("aria-pressed", "false")
    rerender(<HomeVersionToggle current="today" />)
    expect(screen.getByTestId("home-version-toggle-today")).toHaveAttribute("aria-pressed", "true")
  })

  it("clicking Today's Home stores the choice; clicking New Home clears it", () => {
    render(<HomeVersionToggle current="new" />)
    fireEvent.click(screen.getByRole("button", { name: "Today's Home" }))
    expect(getHomeChoice()).toBe("today")
    fireEvent.click(screen.getByRole("button", { name: "New Home" }))
    expect(getHomeChoice()).toBe("new")
  })
})
