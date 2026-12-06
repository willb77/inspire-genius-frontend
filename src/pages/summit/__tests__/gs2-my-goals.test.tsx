/**
 * GS-2 — My goals absorbs Overview behind the `goals_compact_layout` switch.
 *
 * Pinned here, each one mutation-tested:
 *  - the gate: switch OFF (and loading, error, 404) renders today's page; ON
 *    renders the compact one, whatever the `goals` house flag says;
 *  - the progress row never reads as a fresh start when the read failed;
 *  - the brain-map line (D2) shows only when its claim is true;
 *  - the write paths make the SAME calls with the switch on and off;
 *  - Overview (`SummitDashboard`) is unchanged and still renders under both.
 *
 * The switch is read through the REAL hook over a mocked service, so loading
 * and error are exercised for real rather than asserted about a stub.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { MyGoalsResponse, SummitGoal, SummitSession } from "@/types/summit";
import { ROUTES } from "@/constants/routes";

const mockSwitch = jest.fn();
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}));

const svc = {
  getGoalSession: jest.fn(),
  getMyGoals: jest.fn(),
  patchGoal: jest.fn(),
  createGoal: jest.fn(),
  publishGoal: jest.fn(),
  unpublishGoal: jest.fn(),
  setGoalVisibility: jest.fn(),
};
jest.mock("@/services/summit/goals.service", () => ({
  getGoalSession: () => svc.getGoalSession(),
  getMyGoals: () => svc.getMyGoals(),
  patchGoal: (...a: unknown[]) => svc.patchGoal(...a),
  deleteGoal: jest.fn(),
  createGoal: (...a: unknown[]) => svc.createGoal(...a),
  publishGoal: (...a: unknown[]) => svc.publishGoal(...a),
  unpublishGoal: (...a: unknown[]) => svc.unpublishGoal(...a),
  setGoalVisibility: (...a: unknown[]) => svc.setGoalVisibility(...a),
}));

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { name: "Test Person", email: "test@example.com" } }),
}));

// The wiring card has its own tests and its own server switch; here it is only
// "mounted or not".
jest.mock("@/pages/summit/components/GoalsWiringCard", () => ({
  GoalsWiringCard: () => <div data-testid="wiring-card-mounted" />,
}));

import SummitGoals from "@/pages/summit/SummitGoals";
import SummitDashboard from "@/pages/summit/SummitDashboard";
import { brainClaimHolds } from "@/pages/summit/house/brainClaim";

const CATS: SummitSession["categories"] = {
  history: { label: "Career History", status: "explored", answers: [], summary: "" },
  job: { label: "Current Job Situation", status: "active", answers: [], summary: "" },
  workplace: { label: "Workplace Situation", status: "todo", answers: [], summary: "" },
  ambitions: { label: "Career Ambitions", status: "todo", answers: [], summary: "" },
  personal: { label: "Personal Goals", status: "todo", answers: [], summary: "" },
};
const ALL_EXPLORED: SummitSession["categories"] = Object.fromEntries(
  Object.entries(CATS).map(([k, v]) => [k, { ...v, status: "explored" }]),
) as SummitSession["categories"];

function goal(over: Partial<SummitGoal> = {}): SummitGoal {
  return {
    goal_id: "g1",
    title: "Automate the weekly report",
    category: "job",
    motivation: "Time back",
    prism_alignment: { relationship: "leverages_strength", dimensions: ["Structure"] },
    status: "proposed",
    ...over,
  } as SummitGoal;
}
const session = (goals: SummitGoal[], categories = CATS): SummitSession => ({ version: 1, categories, goals });
const NOTHING: MyGoalsResponse = { memberId: "m1", goals: [], coverage: [] };
const PUBLISHED: MyGoalsResponse = {
  memberId: "m1",
  coverage: [],
  goals: [
    {
      goalId: "b1",
      publishedFrom: "g1",
      title: "Automate the weekly report",
      category: "job",
      status: "confirmed",
      visibility: "shareable",
      horizon: "short",
      source: "member",
      motivation: "Time back",
      createdAt: "2026-12-01T10:00:00Z",
    },
  ],
} as unknown as MyGoalsResponse;

function renderPage(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const PROGRESS = "goals-compact-progress";
const WIRING = "wiring-card-mounted";
const BRAIN = "goals-brain-line";
const STRETCH = /isn.t a weakness call/i;
const OLD_SUB = /Goals come out of the interview with the reason underneath them/i;
const NEW_SUB = /Confirm a draft to publish it, then choose who can see it\./i;
const ADD_BODY = /The interview writes better goals than a form does/i;

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  mockSwitch.mockResolvedValue(false);
  svc.getGoalSession.mockResolvedValue(session([goal()]));
  svc.getMyGoals.mockResolvedValue(NOTHING);
  svc.patchGoal.mockResolvedValue({});
  svc.createGoal.mockResolvedValue({ goal_id: "new1" });
  svc.publishGoal.mockResolvedValue({});
  svc.unpublishGoal.mockResolvedValue({});
  svc.setGoalVisibility.mockResolvedValue({});
});
afterAll(() => localStorage.clear());

async function settled() {
  // the page's own load, then give the switch query a turn to settle
  await screen.findByRole("heading", { name: /your goals/i });
  await waitFor(() => expect(mockSwitch).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 0));
}

describe("the gate", () => {
  for (const house of [false, true]) {
    it(`switch OFF (house flag ${house}) renders today's page`, async () => {
      if (house) localStorage.setItem("house_style_goals", "true");
      mockSwitch.mockResolvedValue(false);
      renderPage(<SummitGoals />);
      await settled();
      expect(screen.getByText(OLD_SUB)).toBeInTheDocument();
      expect(screen.queryByText(NEW_SUB)).toBeNull();
      expect(screen.queryByTestId(PROGRESS)).toBeNull();
      expect(screen.queryByTestId(WIRING)).toBeNull();
      expect(screen.queryByTestId(BRAIN)).toBeNull();
      expect(screen.getByText(ADD_BODY)).toBeInTheDocument();
      // the stretch explainer is today's behaviour: always (house off), or when a goal needs it (house on)
      if (!house) expect(screen.getByText(STRETCH)).toBeInTheDocument();
    });

    it(`switch ON (house flag ${house}) renders the compact page`, async () => {
      if (house) localStorage.setItem("house_style_goals", "true");
      mockSwitch.mockResolvedValue(true);
      renderPage(<SummitGoals />);
      expect(await screen.findByTestId(PROGRESS)).toBeInTheDocument();
      expect(screen.getByText(NEW_SUB)).toBeInTheDocument();
      expect(screen.queryByText(OLD_SUB)).toBeNull();
      expect(screen.getByTestId(WIRING)).toBeInTheDocument();
      expect(screen.queryByText(STRETCH)).toBeNull();
      expect(screen.queryByText(ADD_BODY)).toBeNull();
    });
  }

  it("a 404 from an engine without the route reads as OFF", async () => {
    mockSwitch.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
    renderPage(<SummitGoals />);
    await settled();
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument();
    expect(screen.queryByTestId(PROGRESS)).toBeNull();
    expect(screen.queryByTestId(WIRING)).toBeNull();
  });

  it("while the switch is still loading the page is today's page", async () => {
    mockSwitch.mockReturnValue(new Promise(() => undefined));
    renderPage(<SummitGoals />);
    await screen.findByRole("heading", { name: /your goals/i });
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument();
    expect(screen.queryByTestId(PROGRESS)).toBeNull();
  });

  for (const on of [false, true]) {
    it(`with no goals anywhere, the explainer body is ${on ? "gone" : "still there"} (switch ${on ? "ON" : "OFF"})`, async () => {
      mockSwitch.mockResolvedValue(on);
      svc.getGoalSession.mockResolvedValue(session([]));
      renderPage(<SummitGoals />);
      if (on) await screen.findByTestId(PROGRESS);
      else await settled();
      expect(await screen.findByText(/^No goals yet$/)).toBeInTheDocument();
      const body = screen.queryByText(/Goals here are written out of the discovery conversation/i);
      if (on) expect(body).toBeNull();
      else expect(body).toBeInTheDocument();
    });
  }

  it("the page's three existing entry links survive the compact layout", async () => {
    mockSwitch.mockResolvedValue(true);
    renderPage(<SummitGoals />);
    await screen.findByTestId(PROGRESS);
    expect(screen.getByRole("link", { name: /talk it through with goals studio/i })).toHaveAttribute("href", ROUTES.MY_GOALS.INTERVIEW);
    expect(screen.getByRole("link", { name: /who can see my goals/i })).toHaveAttribute("href", ROUTES.MY_GOALS.SHARING);
  });
});

describe("the progress row (ON)", () => {
  beforeEach(() => mockSwitch.mockResolvedValue(true));

  it("reads n of 5 from the live session and links the next step to the conversation", async () => {
    renderPage(<SummitGoals />);
    const row = await screen.findByTestId(PROGRESS);
    expect(within(row).getByText(/1 of 5 areas explored/i)).toBeInTheDocument();
    const next = within(row).getByRole("link", { name: /carrying on with current job situation/i });
    expect(next).toHaveAttribute("href", ROUTES.MY_GOALS.INTERVIEW);
  });

  it("names the next unstarted area when none is active", async () => {
    svc.getGoalSession.mockResolvedValue(
      session([], { ...CATS, job: { ...CATS.job, status: "todo" } }),
    );
    renderPage(<SummitGoals />);
    const row = await screen.findByTestId(PROGRESS);
    expect(within(row).getByRole("link", { name: /next up: current job situation/i })).toBeInTheDocument();
  });

  it("says every area is explored, with no link, when they all are", async () => {
    svc.getGoalSession.mockResolvedValue(session([goal()], ALL_EXPLORED));
    renderPage(<SummitGoals />);
    const row = await screen.findByTestId(PROGRESS);
    expect(within(row).getByText(/5 of 5 areas explored/i)).toBeInTheDocument();
    expect(within(row).getByText(/every area is explored/i)).toBeInTheDocument();
    expect(within(row).queryByRole("link")).toBeNull();
  });

  it("a failed session read says so and NEVER reads as zero", async () => {
    svc.getGoalSession.mockRejectedValue(new Error("boom"));
    renderPage(<SummitGoals />);
    expect(await screen.findByTestId("goals-compact-progress-error")).toHaveTextContent(/couldn.t read your progress/i);
    expect(screen.queryByText(/of 5 areas explored/i)).toBeNull();
    expect(screen.queryByTestId(PROGRESS)).toBeNull();
  });
});

describe("the brain-map line (D2) shows only when its claim is true", () => {
  beforeEach(() => mockSwitch.mockResolvedValue(true));

  it("every goal aligned: shown", async () => {
    renderPage(<SummitGoals />);
    expect(await screen.findByTestId(BRAIN)).toHaveTextContent(/aligned to your brain map/i);
  });

  it("every goal aligned, switch OFF: not shown", async () => {
    mockSwitch.mockResolvedValue(false);
    renderPage(<SummitGoals />);
    await settled();
    expect(screen.queryByTestId(BRAIN)).toBeNull();
  });

  it("no goals: nothing", async () => {
    svc.getGoalSession.mockResolvedValue(session([]));
    renderPage(<SummitGoals />);
    await screen.findByTestId(PROGRESS);
    expect(screen.queryByTestId(BRAIN)).toBeNull();
  });

  it("one goal with no PRISM alignment: nothing", async () => {
    svc.getGoalSession.mockResolvedValue(
      session([goal(), goal({ goal_id: "g2", prism_alignment: undefined })]),
    );
    renderPage(<SummitGoals />);
    await screen.findByTestId(PROGRESS);
    expect(screen.queryByTestId(BRAIN)).toBeNull();
  });

  it("session unreadable: nothing", async () => {
    svc.getGoalSession.mockRejectedValue(new Error("boom"));
    renderPage(<SummitGoals />);
    await screen.findByTestId("goals-compact-progress-error");
    expect(screen.queryByTestId(BRAIN)).toBeNull();
  });

  it("the condition itself, in each of its four parts", () => {
    const ok = [{ prism_alignment: { relationship: "leverages_strength" } }] as never[];
    expect(brainClaimHolds(ok, false, false)).toBe(true);
    expect(brainClaimHolds(ok, true, false)).toBe(false);
    expect(brainClaimHolds(ok, false, true)).toBe(false);
    expect(brainClaimHolds([], false, false)).toBe(false);
    expect(brainClaimHolds([...ok, {} as never], false, false)).toBe(false);
  });
});

describe("the write paths make the same calls with the switch on and off", () => {
  async function runRoundTrips(on: boolean) {
    mockSwitch.mockResolvedValue(on);
    svc.getGoalSession.mockResolvedValue(session([goal({ goal_id: "g1" }), goal({ goal_id: "g2", title: "Second draft" })]));
    svc.getMyGoals.mockResolvedValue({
      ...PUBLISHED,
      goals: [{ ...(PUBLISHED.goals[0] as object), goalId: "b1", publishedFrom: "g1" }],
    } as unknown as MyGoalsResponse);
    renderPage(<SummitGoals />);
    if (on) await screen.findByTestId(PROGRESS);
    else await settled();

    // Confirm & publish a draft (g2): patch status, then publish.
    fireEvent.click(await screen.findByRole("button", { name: /drafts from your interview/i }));
    fireEvent.click(await screen.findByRole("button", { name: /confirm & publish/i }));
    await waitFor(() => expect(svc.publishGoal).toHaveBeenCalledWith("g2"));

    // The private switch and Unpublish on the published goal (b1 from g1).
    fireEvent.click(screen.getByRole("button", { name: /your goal list/i }));
    fireEvent.click(await screen.findByRole("switch", { name: /keep .* private/i }));
    await waitFor(() => expect(svc.setGoalVisibility).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: /unpublish/i }));
    await waitFor(() => expect(svc.unpublishGoal).toHaveBeenCalled());

    // Add a goal: create, then publish, then the list opens and says so.
    fireEvent.change(screen.getByLabelText(/new goal title/i), { target: { value: "Run a 10k" } });
    fireEvent.click(screen.getByRole("button", { name: /save & publish/i }));
    await waitFor(() => expect(svc.createGoal).toHaveBeenCalled());
    expect(await screen.findByText(/It is now in .*Your Goal list/i)).toBeInTheDocument();

    return JSON.stringify({
      patch: svc.patchGoal.mock.calls,
      publish: svc.publishGoal.mock.calls,
      unpublish: svc.unpublishGoal.mock.calls,
      visibility: svc.setGoalVisibility.mock.calls,
      create: svc.createGoal.mock.calls,
    });
  }

  it("OFF and ON record identical service calls, and they are the expected ones", async () => {
    const off = await runRoundTrips(false);
    const calls = JSON.parse(off);
    expect(calls.patch).toEqual([["g2", { status: "confirmed" }]]);
    expect(calls.publish).toEqual([["g2"], ["new1"]]);
    expect(calls.unpublish).toEqual([["g1"]]);
    expect(calls.visibility).toEqual([["b1", "private"]]);
    expect(calls.create).toEqual([[{ title: "Run a 10k", category: "job" }]]);
  });

  it("with the switch ON the calls are byte-identical", async () => {
    const off = await runRoundTrips(false);
    document.body.innerHTML = "";
    jest.clearAllMocks();
    mockSwitch.mockResolvedValue(true);
    svc.patchGoal.mockResolvedValue({});
    svc.createGoal.mockResolvedValue({ goal_id: "new1" });
    svc.publishGoal.mockResolvedValue({});
    svc.unpublishGoal.mockResolvedValue({});
    svc.setGoalVisibility.mockResolvedValue({});
    const on = await runRoundTrips(true);
    expect(on).toBe(off);
  });
});

describe("Overview is untouched", () => {
  for (const on of [false, true]) {
    it(`renders as before with the switch ${on ? "ON" : "OFF"}`, async () => {
      mockSwitch.mockResolvedValue(on);
      renderPage(<SummitDashboard />);
      expect(await screen.findByText(/1 of 5 categories/i)).toBeInTheDocument();
      expect(screen.getByText(/Finish the Current Job Situation category/i)).toBeInTheDocument();
      expect(screen.queryByTestId(PROGRESS)).toBeNull();
    });
  }
});
