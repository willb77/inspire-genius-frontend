/**
 * ProfilePills (HOME-1, Dec 2026 Home Workspace). The five profile pills:
 * green + check from the same reads Home uses, the same callbacks Home's
 * About-you panel uses, and four states kept apart — loading, unknown (a
 * failed read, never "not loaded"), absent and present.
 */
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ProfilePills } from "@/components/profile/ProfilePills"
import { ROUTES } from "@/constants/routes"

const mockNavigate = jest.fn()
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => mockNavigate,
}))

// Radix portals do not render in jsdom: render the menu inline.
jest.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({
    children,
    onSelect,
    ...rest
  }: {
    children: React.ReactNode
    onSelect?: () => void
    "data-testid"?: string
  }) => (
    <div role="menuitem" data-testid={rest["data-testid"]} onClick={() => onSelect?.()}>
      {children}
    </div>
  ),
}))

const mockLatestPrism = jest.fn()
jest.mock("@/hooks/documents/useLatestPrism", () => ({
  useLatestPrism: () => mockLatestPrism(),
}))
const mockMyProfile = jest.fn()
jest.mock("@/hooks/profile/useProfile", () => ({
  useMyProfile: () => mockMyProfile(),
  profileKeys: { me: () => ["profile", "me"] },
}))
const mockMaterial = jest.fn()
jest.mock("@/hooks/documents/useProfileMaterial", () => ({
  useProfileMaterial: (enabled: boolean) => mockMaterial(enabled),
}))
const mockMyReport = jest.fn()
const mockMutateAsync = jest.fn()
jest.mock("@/hooks/prism/usePrismReportDownload", () => ({
  useMyPrismReport: (enabled: boolean) => mockMyReport(enabled),
  useMyPrismReportDownloadUrl: () => ({ mutateAsync: mockMutateAsync }),
}))

// Stand-ins that say which dialog opened, and with what.
jest.mock("@/components/dashboard/v2/AddPersonalDocModal", () => ({
  AddPersonalDocModal: ({ target }: { target: { name: string; docKind: string } | null }) =>
    target ? <div data-testid="personal-modal">{target.docKind}</div> : null,
}))
jest.mock("@/components/prism/ReplacePrismDataButton", () => ({
  ReplacePrismDataDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="prism-replace-dialog" /> : null,
}))
jest.mock("@/components/dashboard/v2/BehavioralMapDialog", () => ({
  BehavioralMapDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="map-dialog" /> : null,
}))
jest.mock("@/components/dashboard/v2/ProfileDocViewerDialog", () => ({
  ProfileDocViewerDialog: ({ doc }: { doc: { id: string; url?: string } | null }) =>
    doc ? (
      <div data-testid="doc-viewer">
        {doc.id}
        {doc.url ? ` ${doc.url}` : ""}
      </div>
    ) : null,
}))
jest.mock("@/components/dashboard/v2/ProfileMaterialDialog", () => ({
  ProfileMaterialDialog: ({ open, items }: { open: boolean; items: { id: string }[] }) =>
    open ? <div data-testid="material-list">{items.map((i) => i.id).join(",")}</div> : null,
}))

const refetchPrism = jest.fn()
const refetchProfile = jest.fn()

function prism(over: Record<string, unknown> = {}) {
  return {
    data: { file_name: "prism.csv", has_scores: true },
    isLoading: false,
    isError: false,
    error: null,
    refetch: refetchPrism,
    ...over,
  }
}
const prism404 = () =>
  prism({ data: undefined, isError: true, error: { response: { status: 404 } } })
const prism500 = () =>
  prism({ data: undefined, isError: true, error: { response: { status: 500 } } })

function profile(docs: string[] | undefined, over: Record<string, unknown> = {}) {
  return {
    data: docs ? { personal_docs: docs } : undefined,
    isLoading: false,
    isError: false,
    refetch: refetchProfile,
    ...over,
  }
}

const RESUME = { id: "r1", kind: "resume", label: "Resume", fileName: "cv.pdf", contentType: "application/pdf", uploadedAt: "" }
const BIO = { id: "b1", kind: "bio", label: "Bio", fileName: "bio.txt", contentType: "text/plain", uploadedAt: "" }
const EXTRA = { id: "p1", kind: "personal", label: "Additional Info", fileName: "x.txt", contentType: "text/plain", uploadedAt: "" }

function renderPills() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ProfilePills />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const pill = (id: string) => screen.getByTestId(`profile-pill-${id}`)
const main = (id: string) => screen.getByTestId(`profile-pill-${id}-main`)
const IDS = ["survey", "report", "scores", "resume", "bio"]

beforeEach(() => {
  jest.clearAllMocks()
  mockLatestPrism.mockReturnValue(prism())
  mockMyProfile.mockReturnValue(profile(["resume", "bio"]))
  mockMaterial.mockReturnValue({ data: [RESUME, BIO], isLoading: false })
  mockMyReport.mockReturnValue({ data: { pdf_available: true } })
  mockMutateAsync.mockResolvedValue({ url: "https://signed.example/report.pdf" })
})

describe("ProfilePills — states", () => {
  it("renders five pills, all green with View labels when everything is on file", () => {
    renderPills()
    for (const id of IDS) expect(pill(id)).toHaveAttribute("data-state", "present")
    expect(main("survey")).toHaveTextContent("Request PRISM Survey")
    expect(main("survey")).toHaveTextContent("Survey done")
    expect(main("report")).toHaveTextContent("View PRISM report")
    expect(main("scores")).toHaveTextContent("View PRISM scores")
    expect(main("resume")).toHaveTextContent("View Resume")
    expect(main("bio")).toHaveTextContent("View Bio")
    // Split pills: the four with a replace path carry a chevron; the survey does not.
    expect(screen.queryByTestId("profile-pill-survey-menu")).toBeNull()
    for (const id of ["report", "scores", "resume", "bio"]) {
      expect(screen.getByTestId(`profile-pill-${id}-menu`)).toBeInTheDocument()
    }
  })

  it("uses the Upload / Request / Add wording when nothing is loaded (latest-prism 404)", () => {
    mockLatestPrism.mockReturnValue(prism404())
    mockMyProfile.mockReturnValue(profile([]))
    mockMaterial.mockReturnValue({ data: [], isLoading: false })
    renderPills()
    for (const id of IDS) expect(pill(id)).toHaveAttribute("data-state", "absent")
    expect(main("survey")).toHaveTextContent("Not requested")
    expect(main("report")).toHaveTextContent("Upload PRISM report")
    expect(main("scores")).toHaveTextContent("Upload scores")
    expect(main("resume")).toHaveTextContent("Upload Resume")
    expect(main("bio")).toHaveTextContent("Add Bio")
    expect(screen.queryByTestId("profile-pill-report-menu")).toBeNull()
    // The material list is not even fetched with nothing on file.
    expect(mockMaterial).toHaveBeenCalledWith(false)
    expect(mockMyReport).toHaveBeenCalledWith(false)
  })

  it("a failed PRISM read (non-404) is UNKNOWN, never 'not loaded', and its action is a retry", () => {
    mockLatestPrism.mockReturnValue(prism500())
    renderPills()
    for (const id of ["survey", "report", "scores"]) {
      expect(pill(id)).toHaveAttribute("data-state", "unknown")
      expect(main(id)).toHaveTextContent("Couldn't check")
      expect(main(id)).not.toHaveTextContent(/Upload|Not requested|Not loaded|Nothing uploaded/)
    }
    fireEvent.click(main("report"))
    fireEvent.click(main("survey"))
    expect(refetchPrism).toHaveBeenCalledTimes(2)
    // No upload invitation and no navigation off a failed read.
    expect(screen.queryByTestId("prism-replace-dialog")).toBeNull()
    expect(mockNavigate).not.toHaveBeenCalled()
    // The résumé / bio reads are independent and still answer.
    expect(pill("resume")).toHaveAttribute("data-state", "present")
  })

  it("a failed /me read makes résumé and bio UNKNOWN, not absent", () => {
    mockMyProfile.mockReturnValue(profile(undefined, { isError: true }))
    mockMaterial.mockReturnValue({ data: [], isLoading: false })
    renderPills()
    for (const id of ["resume", "bio"]) {
      expect(pill(id)).toHaveAttribute("data-state", "unknown")
      expect(main(id)).not.toHaveTextContent(/Upload|Add Bio|Not loaded|Not added/)
    }
    fireEvent.click(main("bio"))
    expect(refetchProfile).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId("personal-modal")).toBeNull()
    expect(pill("report")).toHaveAttribute("data-state", "present")
  })

  it("while loading, pills are busy and disabled — not absent", () => {
    mockLatestPrism.mockReturnValue(prism({ data: undefined, isLoading: true }))
    mockMyProfile.mockReturnValue(profile(undefined, { isLoading: true }))
    renderPills()
    for (const id of IDS) {
      expect(pill(id)).toHaveAttribute("data-state", "loading")
      expect(main(id)).toBeDisabled()
      expect(main(id)).toHaveTextContent("Checking…")
    }
  })

  it("a report with no scores behind it is green for the report, not for scores or the survey", () => {
    mockLatestPrism.mockReturnValue(prism({ data: { file_name: "r.pdf", has_scores: false } }))
    renderPills()
    expect(pill("report")).toHaveAttribute("data-state", "present")
    expect(pill("scores")).toHaveAttribute("data-state", "absent")
    expect(pill("survey")).toHaveAttribute("data-state", "absent")
  })

  it("a green pill with nothing openable yet leads with Replace, so it never does nothing", () => {
    mockMyReport.mockReturnValue({ data: { pdf_available: false } })
    mockMaterial.mockReturnValue({ data: [], isLoading: false })
    renderPills()
    expect(main("report")).toHaveTextContent("Replace PRISM report")
    expect(main("resume")).toHaveTextContent("Replace Resume")
    expect(main("bio")).toHaveTextContent("Update Bio")
    fireEvent.click(main("report"))
    expect(screen.getByTestId("prism-replace-dialog")).toBeInTheDocument()
  })
})

describe("ProfilePills — each pill calls what Home calls today", () => {
  it("survey → navigate(ROUTES.PRISM_ASSESSMENT), loaded or not", () => {
    renderPills()
    fireEvent.click(main("survey"))
    expect(mockNavigate).toHaveBeenCalledWith(ROUTES.PRISM_ASSESSMENT)
  })

  it("report: View opens the PRISM PDF in the viewer; Replace opens ReplacePrismDataDialog", async () => {
    renderPills()
    fireEvent.click(main("report"))
    expect(mockMutateAsync).toHaveBeenCalledWith({ kind: "pdf" })
    await waitFor(() =>
      expect(screen.getByTestId("doc-viewer")).toHaveTextContent("prism-report https://signed.example/report.pdf"),
    )
    fireEvent.click(screen.getByTestId("profile-pill-report-replace"))
    expect(screen.getByTestId("prism-replace-dialog")).toBeInTheDocument()
  })

  it("a failed PDF fetch leaves the viewer open in its failed state", async () => {
    mockMutateAsync.mockRejectedValueOnce(new Error("boom"))
    renderPills()
    fireEvent.click(main("report"))
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled())
    expect(screen.getByTestId("doc-viewer")).toHaveTextContent("prism-report")
  })

  it("scores: View opens the brain map; Replace opens ReplacePrismDataDialog; absent opens the import", () => {
    const { unmount } = renderPills()
    fireEvent.click(main("scores"))
    expect(screen.getByTestId("map-dialog")).toBeInTheDocument()
    fireEvent.click(screen.getByTestId("profile-pill-scores-replace"))
    expect(screen.getByTestId("prism-replace-dialog")).toBeInTheDocument()
    unmount()

    mockLatestPrism.mockReturnValue(prism404())
    renderPills()
    fireEvent.click(main("scores"))
    expect(screen.getByTestId("prism-replace-dialog")).toBeInTheDocument()
  })

  it("résumé: View opens the document; Replace opens the tagged upload for 'resume'", () => {
    renderPills()
    fireEvent.click(main("resume"))
    expect(screen.getByTestId("doc-viewer")).toHaveTextContent("r1")
    fireEvent.click(screen.getByTestId("profile-pill-resume-replace"))
    expect(screen.getByTestId("personal-modal")).toHaveTextContent("resume")
  })

  it("bio: one document opens directly; Update opens the tagged upload for 'bio'", () => {
    renderPills()
    fireEvent.click(main("bio"))
    expect(screen.getByTestId("doc-viewer")).toHaveTextContent("b1")
    fireEvent.click(screen.getByTestId("profile-pill-bio-replace"))
    expect(screen.getByTestId("personal-modal")).toHaveTextContent("bio")
  })

  it("bio: several documents are listed first", () => {
    mockMaterial.mockReturnValue({ data: [RESUME, BIO, EXTRA], isLoading: false })
    renderPills()
    fireEvent.click(main("bio"))
    expect(screen.getByTestId("material-list")).toHaveTextContent("b1,p1")
    expect(screen.queryByTestId("doc-viewer")).toBeNull()
  })

  it("absent résumé and bio open the tagged upload directly", () => {
    mockMyProfile.mockReturnValue(profile([]))
    mockMaterial.mockReturnValue({ data: [], isLoading: false })
    renderPills()
    fireEvent.click(main("resume"))
    expect(screen.getByTestId("personal-modal")).toHaveTextContent("resume")
  })

  it("is labelled for assistive tech, and the chevrons name their action", () => {
    renderPills()
    const region = screen.getByRole("region", { name: "Your profile" })
    expect(within(region).getByRole("button", { name: "Replace PRISM report" })).toBeInTheDocument()
  })
})

describe("ProfilePills — Upload additional info (HOME-5)", () => {
  // The Workspace Home has no About-you strip, which was the Home path for
  // "Upload additional info". It now rides the bio pill's chevron menu and
  // must file through the SAME modal with the same doc_kind.
  it("a present bio offers it beside Update, and it opens the tagged upload for 'personal'", () => {
    renderPills()
    expect(screen.getByTestId("profile-pill-bio-replace")).toHaveTextContent("Update Bio")
    fireEvent.click(screen.getByTestId("profile-pill-bio-additional-info"))
    expect(screen.getByTestId("personal-modal")).toHaveTextContent("personal")
  })

  it("an absent bio still offers it — the chevron is not only for replace", () => {
    mockMyProfile.mockReturnValue(profile([]))
    mockMaterial.mockReturnValue({ data: [], isLoading: false })
    renderPills()
    expect(screen.queryByTestId("profile-pill-bio-replace")).toBeNull()
    fireEvent.click(screen.getByTestId("profile-pill-bio-additional-info"))
    expect(screen.getByTestId("personal-modal")).toHaveTextContent("personal")
  })

  it("is not offered while the bio state is loading or unknown", () => {
    mockMyProfile.mockReturnValue(profile(undefined, { isError: true }))
    const { unmount } = renderPills()
    expect(screen.queryByTestId("profile-pill-bio-additional-info")).toBeNull()
    unmount()
    mockMyProfile.mockReturnValue(profile(undefined, { isLoading: true }))
    renderPills()
    expect(screen.queryByTestId("profile-pill-bio-additional-info")).toBeNull()
  })

  it("no other pill grows the action", () => {
    renderPills()
    for (const id of ["survey", "report", "scores", "resume"]) {
      expect(screen.queryByTestId(`profile-pill-${id}-additional-info`)).toBeNull()
    }
  })
})
