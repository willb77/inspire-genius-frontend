/**
 * GS-3 — Talk it through absorbs Discovery behind the `goals_compact_layout`
 * switch; the Sharing page trims its own copy under the same switch.
 *
 * Pinned here, each one mutation-tested:
 *  - the gate, over the REAL switch hook with a mocked service: OFF / loading /
 *    404 render today's pages, ON renders the compact ones, whatever the `goals`
 *    house flag says;
 *  - the chips carry per-area counts, never read as zero on a failed read;
 *  - "Your why": collapsed, counted, only the person's own roots, no fixed
 *    WHY-ladder example anywhere;
 *  - the interview panel is the same JSX with the same props in both branches;
 *  - Sharing: only page-level copy changes; everything else on the page is
 *    byte-identical (SharingCore is shared with Settings > Privacy);
 *  - Discovery is unchanged either way.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { MyGoalsResponse, SummitSession } from "@/types/summit";
import type { VisibilityPerson } from "@/types/consent";

const mockSwitch = jest.fn();
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}));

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

const svc = {
  getPeople: jest.fn(),
  getMyGrants: jest.fn(),
  getAccessLog: jest.fn(),
  getCategories: jest.fn(),
};
jest.mock("@/services/consent/visibility.service", () => ({
  getPeople: () => svc.getPeople(),
  getMyGrants: () => svc.getMyGrants(),
  getAccessLog: () => svc.getAccessLog(),
  getAccessLogPage: async () => ({ rows: [], hasMore: false, nextBefore: null }),
  getCategories: () => svc.getCategories(),
  lookupPerson: jest.fn(),
  offerAccess: jest.fn(),
  extendGrant: jest.fn(),
  revokeGrant: jest.fn(),
  respondToRequest: jest.fn(),
}));

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { name: "Test Person", email: "test@example.com" } }),
}));

jest.mock("@/components/manager/development/tabs/GoalsPanel", () => ({
  CoachGoalCard: ({ goal }: { goal: { title: string } }) => <div data-testid="coach-goal-card">{goal.title}</div>,
}));
jest.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DialogContent: ({ children, ...p }: { children: React.ReactNode } & Record<string, unknown>) => <div {...p}>{children}</div>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));

// The interview panel has its own tests. The stand-in records the props it was
// mounted with and can fire "goals drafted", so the page's wiring is observable.
const mockPanelProps = jest.fn();
jest.mock("@/components/direction-setting/GoalInterviewPanel", () => ({
  __esModule: true,
  default: (props: { onGoalsSynthesised: (n: number) => void }) => {
    mockPanelProps(Object.keys(props).sort());
    return (
      <div data-testid="interview-panel">
        <button type="button" onClick={() => props.onGoalsSynthesised(2)}>draft two</button>
      </div>
    );
  },
}));

import SummitInterview from "@/pages/summit/SummitInterview";
import SummitSharing from "@/pages/summit/SummitSharing";
import SummitDiscovery from "@/pages/summit/SummitDiscovery";

const CATS: SummitSession["categories"] = {
  history: { label: "Career History", status: "explored", answers: [{ q: "a" }, { q: "b" }, { q: "c" }], summary: "Did ops for ten years." },
  job: { label: "Current Job Situation", status: "active", answers: [{ q: "a" }], summary: "" },
  workplace: { label: "Workplace Situation", status: "todo", answers: [], summary: "" },
  ambitions: { label: "Career Ambitions", status: "todo", answers: [], summary: "" },
  personal: { label: "Personal Goals", status: "todo", answers: [], summary: "" },
} as unknown as SummitSession["categories"];

const ROOTS = [
  { stated_goal: "Lead through change", root: "Protecting how my team sees me under pressure" },
  { stated_goal: "Get promoted", root: "" },
];

function session(over: Partial<SummitSession> = {}): SummitSession {
  return {
    version: 1,
    categories: CATS,
    goals: [{ goal_id: "g1", title: "Automate it", category: "history", status: "proposed" }],
    why_roots: ROOTS,
    ...over,
  } as SummitSession;
}

const NOTHING: MyGoalsResponse = { memberId: "m1", goals: [], coverage: [] };

function renderPage(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const STRIP = "goals-progress-strip";
const COUNTS = "goals-strip-counts";
const WHY = "goals-why-row";
const OLD_SUB = /a category at a time, with the WHY ladder underneath each stated goal/i;
const EYEBROW = /A conversation, not a form/i;
const TITLE = /Talk it through with Goals Studio/i;

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  mockSwitch.mockResolvedValue(false);
  mockGetGoalSession.mockResolvedValue(session());
  mockGetMyGoals.mockResolvedValue(NOTHING);
  svc.getPeople.mockResolvedValue({
    people: [{ userId: "u-mgr", displayName: "Morgan Manager", email: "morgan@example.com", kinds: ["manager_of_record"], grant: null } as VisibilityPerson],
    sources: { managers_of_record: "ok", roster_managers: "ok", practitioners: "ok", requesters: "ok" },
  });
  svc.getMyGrants.mockResolvedValue([]);
  svc.getAccessLog.mockResolvedValue([]);
  svc.getCategories.mockResolvedValue({ categories: [], details: [], notGrantable: [] });
});
afterAll(() => localStorage.clear());

async function interviewReady() {
  await screen.findByTestId("interview-panel");
  await waitFor(() => expect(mockSwitch).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 0));
}

describe("Talk it through — the gate", () => {
  it("OFF, house flag off: today's page (no strip, eyebrow + sub heading)", async () => {
    renderPage(<SummitInterview />);
    await interviewReady();
    expect(screen.getByText(EYEBROW)).toBeInTheDocument();
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument();
    expect(screen.queryByTestId(STRIP)).toBeNull();
    expect(screen.queryByTestId(WHY)).toBeNull();
  });

  it("OFF, house flag on: today's page (the plain strip, no counts, no why row)", async () => {
    localStorage.setItem("house_style_goals", "true");
    renderPage(<SummitInterview />);
    expect(await screen.findByTestId(STRIP)).toBeInTheDocument();
    await interviewReady();
    expect(screen.queryByTestId(COUNTS)).toBeNull();
    expect(screen.queryByTestId(WHY)).toBeNull();
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument();
  });

  for (const house of [false, true]) {
    it(`ON (house flag ${house}): chips with counts, why row, a one-line heading`, async () => {
      if (house) localStorage.setItem("house_style_goals", "true");
      mockSwitch.mockResolvedValue(true);
      renderPage(<SummitInterview />);
      expect(await screen.findByTestId(WHY)).toBeInTheDocument();
      expect(screen.getByTestId(STRIP)).toBeInTheDocument();
      expect(screen.getAllByTestId(COUNTS)).toHaveLength(5);
      expect(screen.getByRole("heading", { level: 1, name: TITLE })).toBeInTheDocument();
      expect(screen.queryByText(EYEBROW)).toBeNull();
      expect(screen.queryByText(OLD_SUB)).toBeNull();
    });
  }

  it("a 404 from an engine without the route reads as OFF", async () => {
    mockSwitch.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
    renderPage(<SummitInterview />);
    await interviewReady();
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument();
    expect(screen.queryByTestId(WHY)).toBeNull();
  });

  it("while the switch is loading the page is today's page", async () => {
    mockSwitch.mockReturnValue(new Promise(() => undefined));
    renderPage(<SummitInterview />);
    await screen.findByTestId("interview-panel");
    expect(screen.getByText(OLD_SUB)).toBeInTheDocument();
    expect(screen.queryByTestId(WHY)).toBeNull();
  });
});

describe("the chips (ON)", () => {
  beforeEach(() => mockSwitch.mockResolvedValue(true));

  it("show status and per-area goal and question counts from the live session", async () => {
    renderPage(<SummitInterview />);
    const strip = await screen.findByTestId(STRIP);
    expect(within(strip).getByText(/1 of 5 areas explored/i)).toBeInTheDocument();
    const chip = (label: string) =>
      within(strip).getAllByRole("listitem").find((li) => li.textContent?.includes(label)) as HTMLElement;
    const history = chip("Career History");
    expect(history).toHaveTextContent(/1 goal surfaced/);
    expect(history).toHaveTextContent(/3 questions answered/);
    const job = chip("Current Job Situation");
    expect(job).toHaveTextContent(/0 goals surfaced/);
    expect(job).toHaveTextContent(/1 question answered/);
  });

  it("a failed read says so and NEVER reads as zero", async () => {
    mockGetGoalSession.mockRejectedValue(new Error("boom"));
    renderPage(<SummitInterview />);
    expect(await screen.findByText(/couldn.t read your progress/i)).toBeInTheDocument();
    expect(screen.queryByText(/of 5 areas explored/i)).toBeNull();
    expect(screen.queryByTestId(COUNTS)).toBeNull();
  });
});

describe("Your why (ON)", () => {
  beforeEach(() => mockSwitch.mockResolvedValue(true));

  it("is collapsed by default, counts only real roots, and opens to the person's own pairs", async () => {
    renderPage(<SummitInterview />);
    const row = await screen.findByTestId(WHY);
    const toggle = within(row).getByRole("button", { name: /your why/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(toggle).getByText("1")).toBeInTheDocument(); // the empty root is not counted
    const panel = document.getElementById(toggle.getAttribute("aria-controls") as string) as HTMLElement;
    expect(panel).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel).toBeVisible();
    expect(within(panel).getByText(/Lead through change/)).toBeInTheDocument();
    expect(within(panel).getByText(/Protecting how my team sees me under pressure/)).toBeInTheDocument();
    expect(within(panel).queryByText(/Get promoted/)).toBeNull();
  });

  it("renders nothing, and no fixed example, when there are no roots", async () => {
    mockGetGoalSession.mockResolvedValue(session({ why_roots: [] }));
    renderPage(<SummitInterview />);
    await screen.findByTestId(STRIP);
    expect(screen.queryByTestId(WHY)).toBeNull();
    expect(screen.queryByText(/How it works/i)).toBeNull();
    expect(screen.queryByText(/reorg keeps shifting/i)).toBeNull();
    expect(screen.queryByText(/True motivation/i)).toBeNull();
  });
});

describe("the interview itself is untouched", () => {
  for (const on of [false, true]) {
    it(`mounts the panel with the same props and still drives the drafted callout (switch ${on ? "ON" : "OFF"})`, async () => {
      mockSwitch.mockResolvedValue(on);
      renderPage(<SummitInterview />);
      await interviewReady();
      expect(mockPanelProps).toHaveBeenCalledWith(["onGoalsSynthesised"]);
      fireEvent.click(screen.getByRole("button", { name: /draft two/i }));
      expect(await screen.findByText(/2 goals drafted from this conversation/i)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /review and publish them/i })).toBeInTheDocument();
    });
  }
});

describe("Sharing — page copy only", () => {
  // withPrism splits the word PRISM into its own element, so match the text after it.
  const SUB_OLD = /You share each with a specific person for a year, can renew/i;
  const SUB_NEW = /You share with each person individually, for a year/i;
  const NOTE = "sharing-preview-note";

  async function ready() {
    await screen.findAllByText(/Morgan Manager/);
    await waitFor(() => expect(mockSwitch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
  }

  const PUBLISHED = {
    memberId: "m1",
    coverage: [],
    goals: [{ goalId: "b1", publishedFrom: "g1", title: "Automate it", category: "job", status: "confirmed", visibility: "shareable", horizon: "short", source: "member", createdAt: "2026-12-01T10:00:00Z" }],
  } as unknown as MyGoalsResponse;

  it("OFF: today's sub and preview note", async () => {
    localStorage.setItem("house_style_goals", "true");
    mockGetMyGoals.mockResolvedValue(PUBLISHED);
    renderPage(<SummitSharing />);
    await ready();
    expect(screen.getByText(SUB_OLD)).toBeInTheDocument();
    expect(screen.queryByText(SUB_NEW)).toBeNull();
    expect(await screen.findByTestId(NOTE)).toBeInTheDocument();
  });

  it("ON: the trimmed sub, no preview note", async () => {
    localStorage.setItem("house_style_goals", "true");
    mockSwitch.mockResolvedValue(true);
    mockGetMyGoals.mockResolvedValue(PUBLISHED);
    renderPage(<SummitSharing />);
    expect(await screen.findByText(SUB_NEW)).toBeInTheDocument();
    expect(screen.queryByText(SUB_OLD)).toBeNull();
    // The owner kept the private-goal sentence on the compact page (12-06).
    expect(screen.getByText(/A goal you mark private stays hidden even from them\./i)).toBeInTheDocument();
    await screen.findByTestId("coach-goal-card");
    expect(screen.queryByTestId(NOTE)).toBeNull();
  });

  it("every locale's compact sub ends with that locale's own private-goal sentence", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest reads the locale files from disk
    const fs = require("fs") as typeof import("fs");
    for (const l of ["en", "es", "fr", "pt", "it", "pl", "cs"]) {
      const d = JSON.parse(fs.readFileSync(`public/locales/${l}/summitPages.json`, "utf8"));
      const last = (d.sharing.sub as string).split(/(?<=[.!?])\s+/).pop() as string;
      expect(last.length).toBeGreaterThan(10);
      expect((d.sharingCompact.sub as string).endsWith(last)).toBe(true);
    }
  });

  it("everything except the page head and the preview note is byte-identical ON vs OFF", async () => {
    localStorage.setItem("house_style_goals", "true");
    mockGetMyGoals.mockResolvedValue(PUBLISHED);
    const strip = (root: HTMLElement) => {
      root.querySelector("h1")?.parentElement?.remove(); // the page head
      root.querySelector(`[data-testid="${NOTE}"]`)?.remove();
      return root.innerHTML;
    };

    const off = renderPage(<SummitSharing />);
    await ready();
    await screen.findByTestId("coach-goal-card");
    const offHtml = strip(off.container);
    off.unmount();

    mockSwitch.mockResolvedValue(true);
    const on = renderPage(<SummitSharing />);
    await screen.findByText(SUB_NEW);
    await screen.findByTestId("coach-goal-card");
    const onHtml = strip(on.container);

    expect(offHtml.length).toBeGreaterThan(500); // a populated control: the core really rendered
    expect(onHtml).toBe(offHtml);
  });
});

describe("Discovery is unchanged", () => {
  for (const on of [false, true]) {
    it(`still shows its summaries, counts and ladder illustration (switch ${on ? "ON" : "OFF"})`, async () => {
      mockSwitch.mockResolvedValue(on);
      mockGetGoalSession.mockResolvedValue(session({ why_roots: [] }));
      renderPage(<SummitDiscovery />);
      expect(await screen.findByText(/Did ops for ten years/)).toBeInTheDocument();
      expect(screen.getByText(/3 questions answered/)).toBeInTheDocument();
      expect(screen.getByText(/How it works/i)).toBeInTheDocument();
    });
  }
});
