/**
 * @jest-environment jsdom
 */

/**
 * D-15 P3 — the reading-level slider. It must render NOTHING unless the server
 * answers `enabled: true` (loading, 404, error and switch-off all look like the
 * page before it existed), save on commit, reset with `level: null`, and say so
 * when a save fails instead of pretending it saved.
 */
import type { ReactNode } from "react"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

import { ReadingLevelSlider } from "../ReadingLevelSlider"
import { readingLevelKeys } from "@/hooks/profile/useReadingLevel"
import type { ReadingLevel } from "@/types/profile/readingLevel"

const mockGet = jest.fn<Promise<ReadingLevel>, []>()
const mockSave = jest.fn<Promise<ReadingLevel>, [{ level: number | null }]>()
jest.mock("@/services/profile/readingLevel.service", () => ({
  getReadingLevel: () => mockGet(),
  saveReadingLevel: (body: { level: number | null }) => mockSave(body),
}))

let qc: QueryClient

function wrap(ui: ReactNode) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>)
}

const thumb = () => screen.getByRole("slider", { name: "Reading level" })

/** Wait until the GET has resolved or failed, so "renders nothing" is not just "still loading". */
async function settled() {
  await waitFor(() => expect(qc.getQueryState(readingLevelKeys.mine)?.status).toMatch(/^(success|error)$/))
  await act(async () => {})
}

beforeEach(() => {
  mockGet.mockReset()
  mockSave.mockReset()
})

describe("gating — renders nothing unless enabled", () => {
  it("renders nothing while loading", () => {
    mockGet.mockReturnValue(new Promise(() => {}))
    const { container } = wrap(<ReadingLevelSlider />)
    expect(container).toBeEmptyDOMElement()
  })

  it("renders nothing on a 404 (backend not deployed)", async () => {
    mockGet.mockRejectedValue(Object.assign(new Error("Not Found"), { response: { status: 404 } }))
    const { container } = wrap(<ReadingLevelSlider layout="card" />)
    await settled()
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("renders nothing on any other error", async () => {
    mockGet.mockRejectedValue(new Error("boom"))
    const { container } = wrap(<ReadingLevelSlider />)
    await settled()
    expect(container).toBeEmptyDOMElement()
  })

  it("renders nothing when the platform switch is off, even with a level saved", async () => {
    mockGet.mockResolvedValue({ level: 4, enabled: false })
    const { container } = wrap(<ReadingLevelSlider layout="card" />)
    await settled()
    expect(container).toBeEmptyDOMElement()
  })

  it("renders nothing when enabled is not literally true", async () => {
    mockGet.mockResolvedValue({ level: null, enabled: "true" as unknown as boolean })
    const { container } = wrap(<ReadingLevelSlider />)
    await settled()
    expect(container).toBeEmptyDOMElement()
  })
})

describe("enabled", () => {
  it("with no level set: shows Default, Simple/Complex, and Use default is disabled", async () => {
    mockGet.mockResolvedValue({ level: null, enabled: true })
    wrap(<ReadingLevelSlider />)
    expect(await screen.findByTestId("reading-level-current")).toHaveTextContent("Default")
    expect(screen.getByText("Simple")).toBeInTheDocument()
    expect(screen.getByText("Complex")).toBeInTheDocument()
    expect(thumb()).toHaveAttribute("aria-valuetext", "Default")
    expect(screen.getByRole("button", { name: "Use default" })).toBeDisabled()
  })

  it("with a level set: shows that stop's name and the thumb sits on it", async () => {
    mockGet.mockResolvedValue({ level: 2, enabled: true })
    wrap(<ReadingLevelSlider />)
    expect(await screen.findByTestId("reading-level-current")).toHaveTextContent("Grade 9")
    expect(thumb()).toHaveAttribute("aria-valuenow", "2")
    expect(thumb()).toHaveAttribute("aria-valuetext", "Grade 9")
    expect(screen.getByRole("button", { name: "Use default" })).toBeEnabled()
  })

  it("saves on a keyboard commit and shows what the server returned", async () => {
    mockGet.mockResolvedValue({ level: 2, enabled: true })
    mockSave.mockResolvedValue({ level: 3, enabled: true })
    wrap(<ReadingLevelSlider />)
    await screen.findByTestId("reading-level-current")
    fireEvent.keyDown(thumb(), { key: "ArrowRight" })
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1))
    expect(mockSave).toHaveBeenCalledWith({ level: 3 })
    await waitFor(() => expect(screen.getByTestId("reading-level-current")).toHaveTextContent("Grade 12"))
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("Use default PUTs level null and returns to Default", async () => {
    mockGet.mockResolvedValue({ level: 5, enabled: true })
    mockSave.mockResolvedValue({ level: null, enabled: true })
    wrap(<ReadingLevelSlider layout="card" />)
    await screen.findByTestId("reading-level-card")
    expect(screen.getByTestId("reading-level-current")).toHaveTextContent("Postgraduate")
    fireEvent.click(screen.getByRole("button", { name: "Use default" }))
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith({ level: null }))
    await waitFor(() => expect(screen.getByTestId("reading-level-current")).toHaveTextContent("Default"))
  })

  it("a failed save shows an alert and snaps back to the saved level", async () => {
    mockGet.mockResolvedValue({ level: 2, enabled: true })
    mockSave.mockRejectedValue(new Error("500"))
    wrap(<ReadingLevelSlider />)
    await screen.findByTestId("reading-level-current")
    fireEvent.keyDown(thumb(), { key: "ArrowRight" })
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save your reading level")
    expect(screen.getByTestId("reading-level-current")).toHaveTextContent("Grade 9")
    expect(thumb()).toHaveAttribute("aria-valuenow", "2")
  })

  it("does not save when the commit lands on the stop already saved", async () => {
    mockGet.mockResolvedValue({ level: 5, enabled: true })
    wrap(<ReadingLevelSlider />)
    await screen.findByTestId("reading-level-current")
    // Already at the max: End changes nothing, so no commit and no PUT.
    fireEvent.keyDown(thumb(), { key: "End" })
    await act(async () => {})
    expect(mockSave).not.toHaveBeenCalled()
  })

  it("the card layout carries a Reading level heading", async () => {
    mockGet.mockResolvedValue({ level: 1, enabled: true })
    wrap(<ReadingLevelSlider layout="card" />)
    expect(await screen.findByText("Reading level")).toBeInTheDocument()
    expect(screen.getByTestId("reading-level-current")).toHaveTextContent("Grade 6")
  })
})
