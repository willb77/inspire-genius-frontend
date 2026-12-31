/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import SignUpClosed from "../SignUpClosed"
import { INVITE_STORAGE_KEY } from "@/lib/practitionerInvite"

const open = () =>
  render(
    <MemoryRouter initialEntries={["/signup"]}>
      <Routes>
        <Route path="/signup" element={<SignUpClosed />} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>
    </MemoryRouter>,
  )

afterEach(() => {
  sessionStorage.clear()
  window.history.replaceState(null, "", "/")
})

it("sends /signup to the login page", async () => {
  open()
  expect(await screen.findByText("login page")).toBeTruthy()
})

it("keeps an invite token before redirecting", async () => {
  const token = "a".repeat(43)
  window.history.replaceState(null, "", `/signup#invite=${token}`)
  open()
  await screen.findByText("login page")
  expect(sessionStorage.getItem(INVITE_STORAGE_KEY)).toBe(token)
  expect(window.location.hash).toBe("")
})
