/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import "@testing-library/jest-dom"

import { SelfCard } from "../SelfCard"
import { ROUTES } from "@/constants/routes"

const renderCard = (name?: string | null) =>
  render(
    <MemoryRouter>
      <SelfCard name={name} />
    </MemoryRouter>,
  )

describe("SelfCard", () => {
  it("shows the signed-in person's name and links to My development", () => {
    renderCard("Pat Practitioner")
    expect(screen.getByText("Pat Practitioner")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /open my development/i })).toHaveAttribute("href", ROUTES.MY_DEVELOPMENT)
  })

  it("falls back to 'You' when the account has no name", () => {
    renderCard(null)
    expect(screen.getByText("You")).toBeInTheDocument()
  })
})
