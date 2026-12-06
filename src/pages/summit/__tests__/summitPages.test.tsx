import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { MyGoalsResponse, SummitSession } from "@/types/summit";

// The surface reads two live endpoints: the session (GET /v1/agents/goals/session)
// and the shared record (GET /v1/agents/goals/mine). Mock the SERVICE rather
// than the hooks so the hooks' own derivation — category order, goal counts,
// which session goals are still drafts — is exercised rather than stubbed
// past. That derivation is where the bugs would be.
const mockGetGoalSession = jest.fn();
const mockGetMyGoals = jest.fn();
jest.mock("@/services/summit/goals.service", () => ({
  getGoalSession: () => mockGetGoalSession(),
  getMyGoals: () => mockGetMyGoals(),
  patchGoal: jest.fn(),
  deleteGoal: jest.fn(),
  createGoal: jest.fn(),
  publishGoal: jest.fn(),
  unpublishGoal: jest.fn(),
  setGoalVisibility: jest.fn(),
}));

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { name: "Will Brown", email: "will@example.com" } }),
}));

// GS-2: My goals reads the `goals_compact_layout` switch; these tests are about
// the layout-off page, so the switch reads off.
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled", () => ({
  useGoalsCompactLayoutEnabled: () => false,
  useGoalsCompactLayoutStatus: () => "off",
}));

import SummitDashboard from "@/pages/summit/SummitDashboard";
import SummitDiscovery from "@/pages/summit/SummitDiscovery";
import SummitGoals from "@/pages/summit/SummitGoals";
import SummitComingSoon from "@/pages/summit/SummitComingSoon";

const SESSION: SummitSession = {
  version: 1,
  categories: {
    history: { label: "Career History", status: "explored", answers: [{ question: "q", answer: "a" }], summary: "" },
    job: { label: "Current Job Situation", status: "explored", answers: [], summary: "Mostly firefighting." },
    workplace: { label: "Workplace Situation", status: "active", answers: [], summary: "" },
    ambitions: { label: "Career Ambitions", status: "todo", answers: [], summary: "" },
    personal: { label: "Personal Goals", status: "todo", answers: [], summary: "" },
  },
  goals: [
    {
      goal_id: "g1",
      title: "Automate the top 3 manual reporting workflows",
      category: "job",
      motivation: "Reclaim energy drained by repetitive status work",
      prism_alignment: { relationship: "leverages_strength", dimensions: ["Structure"], quadrant: "Gold" },
      execution_style: "gold_stepwise",
      success_metric: "3 reports run without manual intervention",
      owning_coach: "job_mentor",
      status: "proposed",
    },
  ],
};

const EMPTY: SummitSession = {
  version: 1,
  categories: {
    history: { label: "Career History", status: "todo", answers: [], summary: "" },
    job: { label: "Current Job Situation", status: "todo", answers: [], summary: "" },
    workplace: { label: "Workplace Situation", status: "todo", answers: [], summary: "" },
    ambitions: { label: "Career Ambitions", status: "todo", answers: [], summary: "" },
    personal: { label: "Personal Goals", status: "todo", answers: [], summary: "" },
  },
  goals: [],
};

const NOTHING_PUBLISHED: MyGoalsResponse = { memberId: "m1", goals: [], coverage: [] };

const PUBLISHED: MyGoalsResponse = {
  memberId: "m1",
  coverage: [],
  goals: [
    {
      goalId: "b1",
      memberId: "m1",
      title: "Automate the top 3 manual reporting workflows",
      category: "current_job",
      horizon: "short",
      motivation: "Reclaim energy drained by repetitive status work",
      prismAlignment: { kind: "leverages" },
      executionStyle: "",
      successMetric: "3 reports run without manual intervention",
      firstStep: "",
      ownerCoach: "job_mentor",
      status: "provisional",
      provenanceQuotes: [],
      source: "member",
      visibility: "shareable",
      publishedFrom: "g1",
      publishedAt: "2026-09-04T00:00:00Z",
    },
  ],
};

function renderWithRouter(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockGetGoalSession.mockReset();
  mockGetMyGoals.mockReset();
  mockGetGoalSession.mockResolvedValue(SESSION);
  mockGetMyGoals.mockResolvedValue(NOTHING_PUBLISHED);
});

describe("Summit surface pages", () => {
  it("greets the signed-in user, not the wireframe's fictional one", async () => {
    renderWithRouter(<SummitDashboard />);
    expect(await screen.findByText(/Will/)).toBeInTheDocument();
    // The wireframe persona must not survive anywhere on the page.
    expect(screen.queryByText(/Daniel/i)).toBeNull();
    expect(screen.queryByText(/wired to make messy systems run/i)).toBeNull();
  });

  it("derives discovery progress from the live session", async () => {
    renderWithRouter(<SummitDashboard />);
    expect(await screen.findByText(/2 of 5 categories/i)).toBeInTheDocument();
    expect(screen.getByText(/40% explored/i)).toBeInTheDocument();
  });

  it("points at the first unfinished category, not a fixed one", async () => {
    renderWithRouter(<SummitDashboard />);
    expect(
      await screen.findByText(/Finish the Workplace Situation category/i),
    ).toBeInTheDocument();
  });

  it("renders Discovery from the live categories, with an illustration that names no one", async () => {
    renderWithRouter(<SummitDiscovery />);
    expect(await screen.findByText(/Current Job Situation/i)).toBeInTheDocument();
    expect(screen.getByText(/Career Ambitions/i)).toBeInTheDocument();
    expect(screen.getByText(/1 goal surfaced/i)).toBeInTheDocument();
    expect(screen.queryByText(/Daniel/)).toBeNull();
  });

});

describe("My Goals — two stores, kept apart", () => {
  it("shows an unpublished session goal as a draft, mapping backend vocabulary to labels", async () => {
    renderWithRouter(<SummitGoals />);
    expect(
      await screen.findByText(/Automate the top 3 manual reporting workflows/i),
    ).toBeInTheDocument();
    // Collapsed until the pill is clicked: the draft is not visible yet.
    expect(screen.getByText(/Automate the top 3 manual reporting workflows/i)).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /drafts from your interview/i }));
    expect(screen.getByText(/Automate the top 3 manual reporting workflows/i)).toBeVisible();
    // leverages_strength → "Leverages strength"; job → "Current Job".
    expect(screen.getByText(/Leverages strength/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Current Job/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /confirm & publish/i })).toBeInTheDocument();
    // The old mock goal must be gone.
    expect(screen.queryByText(/Lead the ops-reporting redesign/i)).toBeNull();
  });

  it("lists a published goal once — under your goals, not also as a draft", async () => {
    mockGetMyGoals.mockResolvedValue(PUBLISHED);
    renderWithRouter(<SummitGoals />);
    fireEvent.click(await screen.findByRole("button", { name: /your goal list/i }));
    expect(await screen.findByText(/No reviews yet/i)).toBeInTheDocument();
    // The session goal g1 IS publishedFrom of b1, so it is not a draft any more.
    expect(screen.queryByRole("button", { name: /drafts from your interview/i })).toBeNull();
    expect(screen.getAllByText(/Automate the top 3 manual reporting workflows/i)).toHaveLength(1);
    expect(screen.getByRole("switch", { name: /keep .* private/i })).not.toBeChecked();
    expect(screen.getByRole("button", { name: /unpublish/i })).toBeInTheDocument();
  });

  it("keeps both lists collapsed by default and the pills are real toggle buttons with counts", async () => {
    mockGetMyGoals.mockResolvedValue(PUBLISHED);
    mockGetGoalSession.mockResolvedValue({
      ...SESSION,
      goals: [
        ...SESSION.goals,
        { goal_id: "g2", title: "Second draft goal", status: "proposed" },
      ],
    });
    renderWithRouter(<SummitGoals />);
    const list = await screen.findByRole("button", { name: /your goal list/i });
    const drafts = screen.getByRole("button", { name: /drafts from your interview/i });
    expect(within(list).getByText("1")).toBeInTheDocument();
    expect(within(drafts).getByText("1")).toBeInTheDocument();
    for (const b of [list, drafts]) expect(b).toHaveAttribute("aria-expanded", "false");
    expect(list.getAttribute("aria-controls")).toBeTruthy();
    expect(document.getElementById(list.getAttribute("aria-controls") as string)).not.toBeVisible();
    expect(screen.getByText("Second draft goal")).not.toBeVisible();

    fireEvent.click(drafts);
    expect(drafts).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Second draft goal")).toBeVisible();
    expect(list).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(drafts);
    expect(screen.getByText("Second draft goal")).not.toBeVisible();
  });

  it("shows when each goal was created, and says so honestly when a draft has no stamp", async () => {
    const stamp = "2026-11-17T15:30:00Z";
    mockGetMyGoals.mockResolvedValue({
      ...PUBLISHED,
      goals: [{ ...PUBLISHED.goals[0], publishedFrom: "gX", createdAt: stamp }],
    });
    mockGetGoalSession.mockResolvedValue({
      ...SESSION,
      goals: [
        { goal_id: "g1", title: "Stamped draft", status: "proposed", created_at: stamp },
        { goal_id: "g2", title: "Old draft", status: "proposed" },
      ],
    });
    renderWithRouter(<SummitGoals />);
    fireEvent.click(await screen.findByRole("button", { name: /your goal list/i }));
    fireEvent.click(screen.getByRole("button", { name: /drafts from your interview/i }));
    const expected = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(stamp));
    // published card + stamped draft both show the viewer-local date and time
    expect(screen.getAllByText(`Created: ${expected}`)).toHaveLength(2);
    // the unstamped draft shows no invented date
    expect(screen.getAllByText("Created: not recorded")).toHaveLength(1);
  });

  it("puts “Your Goal list” and “Drafts from your interview” side by side on one row (Bill, 2026-11-23)", async () => {
    mockGetMyGoals.mockResolvedValue(PUBLISHED);
    mockGetGoalSession.mockResolvedValue({
      ...SESSION,
      goals: [{ goal_id: "g9", title: "A draft", status: "proposed" }],
    });
    renderWithRouter(<SummitGoals />);
    const list = await screen.findByRole("button", { name: /your goal list/i });
    const drafts = screen.getByRole("button", { name: /drafts from your interview/i });
    const row = screen.getByTestId("goal-pill-row");
    expect(row).toContainElement(list);
    expect(row).toContainElement(drafts);
    // Both stay collapsed, and opening one still shows its own list below.
    expect(list).toHaveAttribute("aria-expanded", "false");
    expect(drafts).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(drafts);
    expect(drafts).toHaveAttribute("aria-expanded", "true");
    expect(list).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("A draft")).toBeVisible();
  });

  it("shows a lone pill in the row when only one list has anything in it", async () => {
    mockGetMyGoals.mockResolvedValue(PUBLISHED);
    mockGetGoalSession.mockResolvedValue({ ...SESSION, goals: [] });
    renderWithRouter(<SummitGoals />);
    const list = await screen.findByRole("button", { name: /your goal list/i });
    expect(screen.getByTestId("goal-pill-row")).toContainElement(list);
    expect(screen.queryByRole("button", { name: /drafts from your interview/i })).toBeNull();
  });

  it("opens “Your Goal list” when a quick-added goal is published, so the confirmation is true", async () => {
    const svc = jest.requireMock("@/services/summit/goals.service") as {
      createGoal: jest.Mock;
      publishGoal: jest.Mock;
    };
    svc.createGoal.mockResolvedValue({ goal_id: "gNew", title: "Run a 10k", status: "proposed" });
    svc.publishGoal.mockResolvedValue({});
    mockGetMyGoals.mockResolvedValue(PUBLISHED);
    renderWithRouter(<SummitGoals />);
    const list = await screen.findByRole("button", { name: /your goal list/i });
    expect(list).toHaveAttribute("aria-expanded", "false");

    fireEvent.change(screen.getByLabelText(/new goal title/i), { target: { value: "Run a 10k" } });
    fireEvent.click(screen.getByRole("button", { name: /save & publish/i }));

    expect(await screen.findByText(/now in “Your Goal list” above/i)).toBeInTheDocument();
    expect(list).toHaveAttribute("aria-expanded", "true");
    expect(svc.publishGoal).toHaveBeenCalledWith("gNew");
  });

  it("says there are no goals rather than showing someone else's", async () => {
    mockGetGoalSession.mockResolvedValue(EMPTY);
    renderWithRouter(<SummitGoals />);
    expect(await screen.findByText(/No goals yet/i)).toBeInTheDocument();
    // The way out is always offered.
    expect(screen.getByRole("button", { name: /save & publish/i })).toBeInTheDocument();
  });

  it("surfaces a read failure instead of rendering an empty journey", async () => {
    mockGetGoalSession.mockRejectedValue(new Error("boom"));
    renderWithRouter(<SummitGoals />);
    expect(
      await screen.findByText(/couldn't read your goals just now/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No goals yet/i)).toBeNull();
  });

  it("surfaces a shared-record failure the same way", async () => {
    mockGetMyGoals.mockRejectedValue(new Error("boom"));
    renderWithRouter(<SummitGoals />);
    expect(await screen.findByText(/couldn't read your goals just now/i)).toBeInTheDocument();
  });
});

describe("Coming soon — the honest page", () => {
  it("names the three planned panels and renders nobody's sample data", () => {
    renderWithRouter(<SummitComingSoon />);
    expect(screen.getByText("PRISM lens")).toBeInTheDocument();
    expect(screen.getByText("Progress")).toBeInTheDocument();
    expect(screen.getByText("Documents")).toBeInTheDocument();
    expect(screen.getByText(/Not built yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/sample/i)).toBeNull();
    expect(screen.queryByText(/Daniel/)).toBeNull();
  });
});
