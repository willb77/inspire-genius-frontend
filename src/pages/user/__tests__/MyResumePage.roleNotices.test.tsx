/**
 * RWJD — the Résumé Writer says when the role it is aimed at carries no
 * critical activities (only its title can steer the draft), on BOTH the old
 * page and the guided flow; and the guided flow now says when the role in the
 * URL is not available, as the old page always did.
 */
import { render, screen } from "@testing-library/react"
import "@testing-library/jest-dom"
import type { ReactNode } from "react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import type { ResumeOptionView, ResumeWriterSources, TargetRoleView } from "@/types/resumeWriter"

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { role: "user", fullName: "Test Member" } }),
}))
jest.mock("@/layouts/UserLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div data-testid="user-layout">{children}</div>,
}))
jest.mock("@/components/dashboard/v2/AddPersonalDocModal", () => ({ AddPersonalDocModal: () => null }))
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))
jest.mock("@/lib/resume/exportResume", () => ({ renderResumePdf: jest.fn() }))
jest.mock("@/lib/resume/exportResumeDocx", () => ({ renderResumeDocx: jest.fn() }))
jest.mock("@/lib/exportTranscript", () => ({ downloadBlob: jest.fn() }))
// The guided flow's own steps are tested in its own suites; here it is a marker.
jest.mock("@/components/resume/guided/GuidedResumeWriter", () => ({
  GuidedResumeWriter: () => <div data-testid="guided-writer" />,
}))

let sources: ResumeWriterSources
jest.mock("@/hooks/useResumeWriter", () => ({
  useResumeWriterSources: () => ({ refetch: jest.fn(), data: sources }),
  useGenerateResume: () => ({ mutate: jest.fn() }),
}))

import MyResumePage from "@/pages/user/MyResumePage"

const OPTION: ResumeOptionView = {
  id: "reverse_chrono", number: 1, name: "Format 1", atsRating: "excellent", pages: "1-2",
  sections: ["summary", "experience"], requiredInputs: [], recommendedInputs: [],
  useWhen: "", avoidWhen: "", expect: "", takesDisclosure: false,
}

const BASE: ResumeWriterSources = {
  enabled: true,
  dailyLimit: 5,
  usedToday: 1,
  sources: { resume: true, bio: false, assessments: [] },
  documents: [],
  tailoredEnabled: true,
}
const GUIDED: Partial<ResumeWriterSources> = {
  optionsEnabled: true, options: [OPTION], bulletStyles: [], defaultOption: OPTION.id, guidedEnabled: true,
}

const role = (activityCount?: number): TargetRoleView => ({
  jobId: "job-1", title: "Operations Lead", department: null,
  ...(activityCount === undefined ? {} : { activityCount }),
})

function renderPage(path = "/my/resume?jobId=job-1") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/my/resume" element={<MyResumePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const NO_ACTIVITIES = /no critical activities on file, so the résumé can only be aimed at its title/

describe.each([
  ["old page", {}],
  ["guided flow", GUIDED],
])("RWJD notices — %s", (label, extra) => {
  it("says so when the role has no critical activities", () => {
    sources = { ...BASE, ...extra, targetRole: role(0), targetRoleStatus: "ok" }
    renderPage()
    expect(screen.getByTestId("resume-role-no-activities")).toHaveTextContent(NO_ACTIVITIES)
    if (label === "guided flow") expect(screen.getByTestId("guided-writer")).toBeInTheDocument()
  })

  it("says nothing when the role has activities", () => {
    sources = { ...BASE, ...extra, targetRole: role(3), targetRoleStatus: "ok" }
    renderPage()
    expect(screen.queryByTestId("resume-role-no-activities")).not.toBeInTheDocument()
  })

  it("says nothing when the server sends no count (an older engine)", () => {
    sources = { ...BASE, ...extra, targetRole: role(), targetRoleStatus: "ok" }
    renderPage()
    expect(screen.queryByTestId("resume-role-no-activities")).not.toBeInTheDocument()
  })

  it("says the role is not available when the server will not name it", () => {
    sources = { ...BASE, ...extra, targetRole: null, targetRoleStatus: "not_found" }
    renderPage("/my/resume?jobId=job-x")
    expect(screen.getByTestId("resume-role-unavailable")).toHaveTextContent(/isn.t available to you/)
    expect(screen.queryByTestId("resume-role-no-activities")).not.toBeInTheDocument()
  })

  it("says nothing about a role when none is in the URL", () => {
    sources = { ...BASE, ...extra }
    renderPage("/my/resume")
    expect(screen.queryByTestId("resume-role-unavailable")).not.toBeInTheDocument()
    expect(screen.queryByTestId("resume-role-no-activities")).not.toBeInTheDocument()
  })
})
