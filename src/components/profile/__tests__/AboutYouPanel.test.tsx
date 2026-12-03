import * as fs from "fs"
import * as path from "path"
import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { AboutYouPanel } from "@/components/profile/AboutYouPanel"
import { useMyProfile } from "@/hooks/profile/useProfile"
import { useLatestPrismStatus } from "@/hooks/prism/usePrismRequest"

jest.mock("@/hooks/profile/useProfile")
jest.mock("@/hooks/prism/usePrismRequest")
jest.mock("@/components/dashboard/v2/AddPersonalDocModal", () => ({
  AddPersonalDocModal: ({
    target,
    onUploaded,
  }: {
    target: { name: string } | null
    onUploaded?: () => void
  }) =>
    target ? (
      <button type="button" onClick={() => onUploaded?.()}>
        simulate upload
      </button>
    ) : null,
}))

const mockProfile = useMyProfile as jest.Mock
const mockPrism = useLatestPrismStatus as jest.Mock

function setup({
  docs = [] as string[],
  profileError = false,
  loading = false,
}: { docs?: string[]; profileError?: boolean; loading?: boolean } = {}) {
  mockPrism.mockReturnValue({ latest: null, isLoading: false, isError: false })
  mockProfile.mockReturnValue({
    data: profileError ? undefined : { personal_docs: docs },
    isLoading: loading,
    isError: profileError,
  })
}

const renderPanel = (props: Partial<Parameters<typeof AboutYouPanel>[0]> = {}) =>
  render(
    <MemoryRouter>
      <AboutYouPanel hasPrism={false} onUploadPrism={jest.fn()} {...props} />
    </MemoryRouter>
  )

beforeEach(() => jest.clearAllMocks())

describe("AboutYouPanel — walk F5: the PRISM label claims only what the host's fact proves", () => {
  it("says 'Scores on file' by default (Direction Setting: scores are loaded)", () => {
    setup()
    renderPanel({ hasPrism: true })
    expect(screen.getByText("Scores on file")).toBeInTheDocument()
    expect(screen.queryByText("PRISM report on file")).toBeNull()
  })

  it("says 'PRISM report on file' when the host's fact is a document, not scores", () => {
    setup()
    renderPanel({ hasPrism: true, prismFact: "report" })
    expect(screen.getByText("PRISM report on file")).toBeInTheDocument()
    expect(screen.queryByText("Scores on file")).toBeNull()
  })

  it("hasScores omitted: the survey tile follows hasPrism (Direction Setting unchanged)", () => {
    setup()
    renderPanel({ hasPrism: true })
    expect(screen.getByText("Results are in")).toBeInTheDocument()
  })

  it("hasScores false: a report on file, but the survey tile does not say results are in", () => {
    setup()
    renderPanel({ hasPrism: true, prismFact: "report", hasScores: false })
    expect(screen.getByText("PRISM report on file")).toBeInTheDocument()
    expect(screen.queryByText("Results are in")).toBeNull()
    expect(screen.getByText("Not requested yet")).toBeInTheDocument()
    // The report still counts toward "on file": the counter is about artefacts.
    expect(screen.getByText(/1 of 3 on file/)).toBeInTheDocument()
  })

  it("hasScores true: results are in", () => {
    setup()
    renderPanel({ hasPrism: true, prismFact: "report", hasScores: true })
    expect(screen.getByText("Results are in")).toBeInTheDocument()
  })
})

describe("AboutYouPanel (HOME-1)", () => {
  it("calls no direction-setting API itself: the host owns journey progress", () => {
    // Static, because the failure (a 403 after a good upload for an
    // unentitled Home user) only shows on a tier.
    const src = fs.readFileSync(path.resolve(__dirname, "../AboutYouPanel.tsx"), "utf8")
    // Import statements only: the doc comment names both paths on purpose.
    const imports = src.match(/^import[\s\S]*?from\s+["'][^"']+["']/gm) ?? []
    expect(imports.length).toBeGreaterThan(5)
    const bad = imports.filter((i) =>
      /direction-setting|useJourney|useAdvanceJourney|AddAssessmentModal|ReplacePrismData/.test(i)
    )
    expect(bad).toEqual([])
  })

  it("hands the PRISM box to the host's own upload path", () => {
    setup()
    const onUploadPrism = jest.fn()
    renderPanel({ onUploadPrism })
    fireEvent.click(screen.getByRole("button", { name: "Upload report" }))
    expect(onUploadPrism).toHaveBeenCalledTimes(1)
  })

  it("passes a résumé upload's success to the host's onUploaded", () => {
    setup()
    const onUploaded = jest.fn()
    renderPanel({ onUploaded })
    fireEvent.click(screen.getByRole("button", { name: "Upload résumé" }))
    fireEvent.click(screen.getByRole("button", { name: "simulate upload" }))
    expect(onUploaded).toHaveBeenCalledTimes(1)
  })

  it("a failed /me read is not 'not added': résumé and bio say they could not check, and Home does not collapse", () => {
    setup({ profileError: true })
    renderPanel({ variant: "home", hasPrism: true })
    expect(screen.getAllByText("Couldn't check just now")).toHaveLength(2)
    expect(screen.queryByTestId("about-you-collapsed")).toBeNull()
  })

  it("says it is checking while its reads are in flight", () => {
    setup({ loading: true })
    renderPanel({ variant: "home" })
    expect(screen.getByTestId("about-you-loading")).toHaveTextContent("Checking what we already have…")
    expect(screen.queryByText("Upload résumé")).toBeNull()
  })

  it("Request PRISM Survey pill is Home-only: absent in the page variant even with scores", () => {
    setup()
    renderPanel({ variant: "page", hasPrism: true })
    expect(screen.queryByRole("button", { name: "Request PRISM Survey" })).toBeNull()
  })

  it("Upload additional info is Home-only: the page variant has no such pill", () => {
    setup()
    renderPanel({ variant: "page" })
    expect(screen.queryByRole("button", { name: "Upload additional info" })).toBeNull()
  })

  it("the page variant never collapses, even with everything on file", () => {
    setup({ docs: ["resume", "bio"] })
    renderPanel({ variant: "page", hasPrism: true })
    expect(screen.queryByTestId("about-you-collapsed")).toBeNull()
    expect(screen.getByText(/3 of 3 on file: PRISM, résumé, bio\./)).toBeInTheDocument()
  })
})
