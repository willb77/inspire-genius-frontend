/**
 * My Roadmap ("Employment and Education") — entitled, un-entitled, loading and
 * failed-read states, driven through the REAL entitlement hooks
 * (`useVerticalAccess` → `useEnabledVerticals`) with only the HTTP call stubbed.
 *
 * The rule under test: an un-entitled group is greyed with a reason — never
 * hidden, never blank, never a link — and the embedded Job Fit coach mounts
 * only for an account entitled to `job-fit`.
 */
import type { ReactNode } from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import MyRoadmapPage from "../MyRoadmapPage"
import { getEnabledVerticals } from "@/verticals/core/entitlements.service"

jest.mock("@/layouts/UserLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div data-testid="user-layout">{children}</div>,
}))

let mockRole = "user"
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1", role: mockRole } }),
}))

// The coach is the real Job Fit page in production; stubbed here so this suite
// asserts WHEN it mounts. Its own behaviour is job-fit-blueprint-coach.test.tsx.
jest.mock("@/pages/job-fit/CoachPage", () => ({
  __esModule: true,
  default: () => <div data-testid="job-fit-coach">coach</div>,
}))

jest.mock("@/verticals/core/entitlements.service", () => ({
  getEnabledVerticals: jest.fn(),
}))
const mockGet = getEnabledVerticals as jest.MockedFunction<typeof getEnabledVerticals>

function entitle(verticals: string[]) {
  mockGet.mockResolvedValue({ status: "success", data: { enabled_verticals: verticals } } as never)
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MyRoadmapPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const DISCOVERY = [
  ["Career areas", "/vertical/career-discovery/careers"],
  ["What it pays", "/vertical/career-discovery/pays"],
  ["Discovery goals", "/vertical/career-discovery/goals"],
  ["Goals vs wiring", "/vertical/career-discovery/alignment"],
  ["Education paths", "/vertical/career-discovery/education"],
  ["Degree plan", "/vertical/career-discovery/degree-plan"],
  ["Cost and payback", "/vertical/career-discovery/cost"],
  ["My plan", "/vertical/career-discovery/plan"],
] as const

const discoveryNav = () => screen.getByRole("navigation", { name: "Career & Education Discovery" })
const careersNav = () => screen.getByRole("navigation", { name: "Careers, Jobs & Salary" })

beforeEach(() => {
  mockRole = "user"
  mockGet.mockReset()
  localStorage.clear()
})

describe("MyRoadmapPage", () => {
  it("is titled Employment and Education", async () => {
    entitle([])
    renderPage()
    expect(screen.getByRole("heading", { level: 1, name: "Employment and Education" })).toBeInTheDocument()
  })

  it("entitled to both: every pill links to its vertical route and the coach mounts", async () => {
    mockRole = "manager"
    entitle(["career-discovery", "job-fit"])
    renderPage()
    await waitFor(() => expect(within(discoveryNav()).getAllByRole("link")[0]).toHaveAttribute("href"))
    for (const [label, to] of DISCOVERY) {
      expect(within(discoveryNav()).getByRole("link", { name: label })).toHaveAttribute("href", to)
    }
    expect(within(careersNav()).getByRole("link", { name: "Pathway" })).toHaveAttribute("href", "/vertical/job-fit/pathway")
    expect(within(careersNav()).getByRole("link", { name: "Blueprint a role" })).toHaveAttribute(
      "href",
      "/vertical/job-fit/blueprint",
    )
    expect(within(careersNav()).getByRole("link", { name: "Fit a JD" })).toHaveAttribute("href", "/vertical/job-fit/target")
    expect(screen.getByTestId("job-fit-coach")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open the full Coaching page" })).toHaveAttribute(
      "href",
      "/vertical/job-fit/coach",
    )
    expect(screen.queryByText("Not included in your plan")).not.toBeInTheDocument()
  })

  it("user role, entitled: Blueprint a role stays greyed with Job Fit's reason; the others link", async () => {
    entitle(["career-discovery", "job-fit"])
    renderPage()
    await waitFor(() => expect(within(careersNav()).getByRole("link", { name: "Pathway" })).toHaveAttribute("href"))
    const blueprint = within(careersNav()).getByText("Blueprint a role").closest("span[role='link']")
    expect(blueprint).toHaveAttribute("aria-disabled", "true")
    expect(blueprint).not.toHaveAttribute("href")
    expect(blueprint).toHaveAttribute("title", "Not available for the User role")
  })

  it("only Discovery: Careers, Jobs & Salary is greyed with a reason, not hidden, and the coach does not mount", async () => {
    entitle(["career-discovery"])
    renderPage()
    await waitFor(() => expect(screen.getByTestId("roadmap-careers-jobs-locked")).toBeInTheDocument())
    expect(within(discoveryNav()).getAllByRole("link")).toHaveLength(8)
    const greyed = within(careersNav()).getAllByRole("link")
    expect(greyed.map((el) => el.textContent)).toEqual(["Pathway", "Blueprint a role", "Fit a JD"])
    for (const el of greyed) {
      expect(el).toHaveAttribute("aria-disabled", "true")
      expect(el).not.toHaveAttribute("href")
      expect(el).toHaveAttribute("title", "Not included in your plan")
    }
    expect(screen.queryByTestId("job-fit-coach")).not.toBeInTheDocument()
    expect(screen.getByTestId("coaching-tile-state")).toHaveTextContent(
      "Coaching is part of Careers, Jobs & Salary, which is not included in your plan.",
    )
  })

  it("only Job Fit: Discovery is greyed with a reason and the coach mounts", async () => {
    mockRole = "manager"
    entitle(["job-fit"])
    renderPage()
    await waitFor(() => expect(screen.getByTestId("job-fit-coach")).toBeInTheDocument())
    const greyed = within(discoveryNav()).getAllByRole("link")
    expect(greyed.map((el) => el.textContent)).toEqual(DISCOVERY.map(([l]) => l))
    for (const el of greyed) {
      expect(el).toHaveAttribute("aria-disabled", "true")
      expect(el).not.toHaveAttribute("href")
    }
    expect(screen.getByTestId("roadmap-discovery-locked")).toBeInTheDocument()
    expect(within(careersNav()).getAllByRole("link").every((el) => el.hasAttribute("href"))).toBe(true)
  })

  it("no verticals: both groups greyed with reasons, all eleven pills listed, no coach", async () => {
    entitle([])
    renderPage()
    await waitFor(() => expect(screen.getByTestId("roadmap-discovery-locked")).toBeInTheDocument())
    expect(screen.getByTestId("roadmap-careers-jobs-locked")).toBeInTheDocument()
    const all = [...within(discoveryNav()).getAllByRole("link"), ...within(careersNav()).getAllByRole("link")]
    expect(all).toHaveLength(11)
    expect(all.some((el) => el.hasAttribute("href"))).toBe(false)
    expect(screen.queryByTestId("job-fit-coach")).not.toBeInTheDocument()
  })

  it("loading: pills greyed as 'Checking access…', no links, no coach, no locked claim", () => {
    mockGet.mockReturnValue(new Promise(() => {}) as never)
    renderPage()
    const all = [...within(discoveryNav()).getAllByRole("link"), ...within(careersNav()).getAllByRole("link")]
    expect(all).toHaveLength(11)
    for (const el of all) {
      expect(el).not.toHaveAttribute("href")
      expect(el).toHaveAttribute("title", "Checking access…")
    }
    expect(screen.queryByTestId("roadmap-discovery-locked")).not.toBeInTheDocument()
    expect(screen.queryByTestId("job-fit-coach")).not.toBeInTheDocument()
    expect(screen.getByTestId("coaching-tile-state")).toHaveTextContent("Checking access…")
  })

  it("a failed entitlement read lands on the greyed state, never on links or a blank page", async () => {
    mockGet.mockRejectedValue(new Error("503"))
    renderPage()
    await waitFor(() => expect(screen.getByTestId("roadmap-discovery-locked")).toBeInTheDocument())
    expect(screen.getByTestId("roadmap-careers-jobs-locked")).toBeInTheDocument()
    const all = [...within(discoveryNav()).getAllByRole("link"), ...within(careersNav()).getAllByRole("link")]
    expect(all).toHaveLength(11)
    expect(all.some((el) => el.hasAttribute("href"))).toBe(false)
    expect(screen.queryByTestId("job-fit-coach")).not.toBeInTheDocument()
  })
})
