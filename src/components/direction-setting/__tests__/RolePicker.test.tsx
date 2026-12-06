import { render, screen, fireEvent } from "@testing-library/react"
import { RolePicker } from "../RolePicker"

beforeAll(() => {
  const p = window.HTMLElement.prototype as unknown as Record<string, unknown>
  p.hasPointerCapture = () => false
  p.setPointerCapture = () => undefined
  p.releasePointerCapture = () => undefined
  p.scrollIntoView = () => undefined
})

const ROLES = [
  { id: "a", label: "Electrician" },
  { id: "b", label: "Site Supervisor" },
]

describe("RolePicker", () => {
  it("renders nothing for fewer than two roles", () => {
    const { container, rerender } = render(<RolePicker roles={[]} value="" onChange={jest.fn()} label="Role?" />)
    expect(container).toBeEmptyDOMElement()
    rerender(<RolePicker roles={[ROLES[0]]} value="a" onChange={jest.fn()} label="Role?" />)
    expect(container).toBeEmptyDOMElement()
  })

  it("is labelled by its question and shows the selected role", () => {
    render(<RolePicker roles={ROLES} value="b" onChange={jest.fn()} label="Role?" />)
    expect(screen.getByRole("combobox", { name: "Role?" })).toHaveTextContent("Site Supervisor")
  })

  it("reports the chosen id", async () => {
    const onChange = jest.fn()
    render(<RolePicker roles={ROLES} value="a" onChange={onChange} label="Role?" />)
    fireEvent.click(screen.getByRole("combobox", { name: "Role?" }))
    fireEvent.click(await screen.findByRole("option", { name: "Site Supervisor" }))
    expect(onChange).toHaveBeenCalledWith("b")
  })
})
