/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react"
import { MemoryRouter, Routes, Route } from "react-router-dom"
import PractitionerClientProfile from "../ClientProfile"
import { byText } from "@/test/byText"

jest.mock("@/layouts/PractitionerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="practitioner-layout">{children}</div>
  ),
}))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

const mockUseCoachClient = jest.fn()
const mockUseClientPrism = jest.fn()
let mockImportAvailable = false
jest.mock("@/hooks/practitioner/useCoachClient", () => ({
  useCoachClient: () => mockUseCoachClient(),
  useClientPrism: () => mockUseClientPrism(),
  useClientPrismReport: () => ({ data: undefined }),
  useClientPrismReportDownloadUrl: () => ({ mutateAsync: jest.fn() }),
  useUploadClientResource: () => ({ mutate: jest.fn(), isPending: false }),
  useImportClientPrism: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false }),
  get clientImportAvailable() {
    return mockImportAvailable
  },
}))
jest.mock("@/components/practitioner/ClientAssessmentImport", () => ({
  __esModule: true,
  default: ({ clientId, clientName }: { clientId: string; clientName: string }) => (
    <div data-testid="client-import-stub">{`${clientId}|${clientName}`}</div>
  ),
}))

// G-2 / G2-F1: the three cards fetch for themselves and are covered in
// components/practitioner/__tests__/outcomes.test.tsx. Here they are stubs, so
// this file pins WHICH ones the page mounts, and for which client.
jest.mock("@/components/practitioner/ClientOutcomesCard", () => ({
  __esModule: true,
  default: ({ clientId }: { clientId: string }) => <div data-testid="outcomes-card">{clientId}</div>,
}))
jest.mock("@/components/practitioner/ClientSessionsCard", () => ({
  __esModule: true,
  default: ({ clientId }: { clientId: string }) => <div data-testid="sessions-card">{clientId}</div>,
}))
jest.mock("@/components/practitioner/ClientGoalsCard", () => ({
  __esModule: true,
  default: ({ clientId }: { clientId: string }) => <div data-testid="goals-card">{clientId}</div>,
}))
// PRACT-PRISM-PDF-B: the PDF pill and the practitioner's own filings render inside the import.
jest.mock("@/hooks/practitioner/usePractitionerPrismPdf", () => ({
  usePractitionerPrismPdfUploads: () => ({ data: [], isLoading: false, isError: false }),
  useUploadClientPrismPdf: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false }),
  usePrismPdfUploadUrl: () => ({ mutateAsync: jest.fn() }),
}))

const DETAIL = {
  id: "cl-1",
  name: "Marcus Chen",
  email: "marcus@techcorp.com",
  org: "TechCorp Inc",
  sessions: 12,
  prismScore: 82,
  prismStatus: "ready",
  topGoals: ["Delegation"],
  resourcesPresent: 7,
  status: "active",
  sessionsList: [{ id: "s1", date: "2026-07-15", topic: "Quarterly review", durationMin: 60 }],
  goals: [{ id: "g0", title: "Delegation", objective: "Delegate more." }],
  prismScores: [{ dimension: "Gold", score: 34 }],
  conversations: [{ id: "cv1", date: "2026-07-14", preview: "Discussed delegation approach…" }],
  resources: {
    prism_csv: true,
    disc: true,
    clifton: false,
    mbti: false,
    big_five: false,
    hogan: false,
    resume: true,
    bio: false,
    additional_info: false,
    goals: false,
  },
  followUps: [{ id: "f1", date: "2026-07-22", note: "Send reading list" }],
  topics: ["Delegation"],
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/practitioner/clients/cl-1"]}>
      <Routes>
        <Route path="/practitioner/clients/:clientId" element={<PractitionerClientProfile />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe("PractitionerClientProfile", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockImportAvailable = false
    mockUseCoachClient.mockReturnValue({ data: DETAIL, isLoading: false })
    // Stub mode: the reader resolves null and the fixture scores render.
    mockUseClientPrism.mockReturnValue({ data: null, isLoading: false, isError: false })
  })

  it("renders the client header and back link", () => {
    renderPage()
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
    expect(screen.getByText("Marcus Chen")).toBeInTheDocument()
    expect(screen.getByText("Back to My Clients")).toBeInTheDocument()
  })

  it("renders the main section cards from the detail", () => {
    renderPage()
    expect(screen.getByText("Quarterly review")).toBeInTheDocument()
    expect(screen.getByText(byText("PRISM Scores"))).toBeInTheDocument()
    expect(screen.getByText("Resources")).toBeInTheDocument()
  })

  it("renders a loading skeleton state", () => {
    mockUseCoachClient.mockReturnValue({ data: undefined, isLoading: true })
    renderPage()
    expect(screen.getByTestId("practitioner-layout")).toBeInTheDocument()
    expect(screen.getByText("Back to My Clients")).toBeInTheDocument()
  })

  it("keeps the fixture scores in stub mode", () => {
    renderPage()
    expect(screen.getByText("34")).toBeInTheDocument()
  })

  it("renders the reader's answer in place of the fixture scores", () => {
    mockUseClientPrism.mockReturnValue({
      data: { state: "not_shared", colours: null, assessedAt: null },
      isLoading: false,
      isError: false,
    })
    renderPage()
    expect(screen.getByText(byText(/Marcus Chen hasn.t shared their PRISM with you/i))).toBeInTheDocument()
    expect(screen.queryByText("34")).not.toBeInTheDocument()
    expect(screen.queryByText(/No PRISM scores on file/i)).not.toBeInTheDocument()
  })

  it("renders a failed PRISM read as an alert, never as an empty profile", () => {
    mockUseClientPrism.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    renderPage()
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn.t be loaded/i)
    expect(screen.queryByText(/No PRISM scores on file/i)).not.toBeInTheDocument()
  })

  // TDS U12 (CSA #2210): the PRISM import is the coach route, offered only for
  // a linked client where the coach backend answered.
  const importButton = () => screen.queryByRole("button", { name: byText("Import PRISM report (CSV)") })

  it("offers the PRISM import for a linked client", () => {
    mockUseClientPrism.mockReturnValue({
      data: { state: "not_shared", colours: null, assessedAt: null },
      isLoading: false,
      isError: false,
    })
    renderPage()
    expect(importButton()).toBeInTheDocument()
  })

  it("does not offer the PRISM import for a client with no linked account", () => {
    mockUseClientPrism.mockReturnValue({
      data: { state: "not_linked", colours: null, assessedAt: null },
      isLoading: false,
      isError: false,
    })
    renderPage()
    expect(importButton()).not.toBeInTheDocument()
  })

  it("does not offer the PRISM import where the coach backend is not deployed", () => {
    renderPage()
    expect(importButton()).not.toBeInTheDocument()
    // and the old typed-target upload is gone
    expect(screen.queryByRole("button", { name: byText("Upload PRISM .csv") })).not.toBeInTheDocument()
  })

  it("G-2: mounts the Outcomes card for this client", () => {
    renderPage()
    expect(screen.getByTestId("outcomes-card")).toHaveTextContent("cl-1")
  })

  it("G2-F1: on a real backend the Sessions and Goals cards read real data, not the empty mapper fields", () => {
    mockImportAvailable = true
    mockUseCoachClient.mockReturnValue({
      data: { ...DETAIL, sessionsList: [], goals: [] },
      isLoading: false,
    })
    renderPage()
    expect(screen.getByTestId("sessions-card")).toHaveTextContent("cl-1")
    expect(screen.getByTestId("goals-card")).toHaveTextContent("cl-1")
    expect(screen.queryByText("No sessions logged yet.")).not.toBeInTheDocument()
    expect(screen.queryByText("No goals defined yet.")).not.toBeInTheDocument()
  })

  it("G2-F1: in stub mode the fixture Sessions and Goals still render", () => {
    renderPage()
    expect(screen.queryByTestId("sessions-card")).not.toBeInTheDocument()
    expect(screen.queryByTestId("goals-card")).not.toBeInTheDocument()
    expect(screen.getByText("Quarterly review")).toBeInTheDocument()
  })

  it("renders a not-found state when no data resolves", () => {
    mockUseCoachClient.mockReturnValue({ data: null, isLoading: false })
    renderPage()
    expect(screen.getByText("Client not found.")).toBeInTheDocument()
  })

  // TDS A4: the import is offered only where the coach backend is deployed.
  it("offers the DISC / CliftonStrengths import where the coach backend is deployed", () => {
    mockImportAvailable = true
    renderPage()
    expect(screen.getByRole("region", { name: "DISC and CliftonStrengths" })).toBeInTheDocument()
    expect(screen.getByTestId("client-import-stub")).toHaveTextContent("cl-1|Marcus Chen")
  })

  it("does not offer it where the coach backend is not deployed", () => {
    mockImportAvailable = false
    renderPage()
    expect(screen.queryByRole("region", { name: "DISC and CliftonStrengths" })).not.toBeInTheDocument()
    expect(screen.queryByTestId("client-import-stub")).not.toBeInTheDocument()
  })
})
