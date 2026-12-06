/**
 * Goals Studio layout — the platform chrome around the goals pages.
 *
 * What is pinned here:
 *  - the surface is called Goals Studio, and the seven sections are pills
 *    under that heading (the standalone Summit sidebar is gone);
 *  - the chrome is the signed-in ROLE's own: a manager keeps the manager
 *    menu, a user and a super-admin get UserLayout (which already knows how
 *    to render a super-admin on a user page);
 *  - badges come from the live session, never from fixed numbers.
 */
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import type { ReactNode } from "react";

const mockUser: { role?: string } = { role: "user" };
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { name: "Will Brown", email: "will@example.com", ...mockUser } }),
}));

jest.mock("@/layouts/UserLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div data-testid="user-layout">{children}</div>,
}));
jest.mock("@/layouts/UnifiedLayout", () => ({
  __esModule: true,
  default: ({ role, children }: { role: string; children: ReactNode }) => (
    <div data-testid="unified-layout" data-role={role}>{children}</div>
  ),
}));

const mockSession: { goals: unknown[] } = { goals: [] };
let mockCategories: { status: string }[] = [];
jest.mock("@/hooks/summit/useGoalSession", () => ({
  useGoalSession: () => ({ data: mockSession }),
  useSummitCategories: () => mockCategories,
}));

let mockEntitled = false;
// The header's "My journey" door reads the entitlement through React Query. These
// tests are about the pills and the chrome, so they run as a person without the
// journey (the link renders nothing); goalsJourneyLink.test.tsx covers the link.
jest.mock("@/verticals/core", () => ({
  ...jest.requireActual("@/verticals/core"),
  useVerticalAccess: () => ({ hasAccess: mockEntitled, isLoading: false, enabledVerticals: [] }),
}));

// GS-1: the compact layout is read from the `goals_compact_layout` server switch.
let mockCompact = false;
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled", () => ({
  useGoalsCompactLayoutEnabled: () => mockCompact,
  useGoalsCompactLayoutStatus: () => (mockCompact ? "on" : "off"),
}));

import GoalsStudioLayout from "@/pages/summit/GoalsStudioLayout";

function renderAt(path = "/my/goals") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/my/goals" element={<GoalsStudioLayout />}>
          <Route index element={<div data-testid="page">index</div>} />
          <Route path="sharing" element={<div data-testid="page">sharing</div>} />
          <Route path="interview" element={<div data-testid="page">interview</div>} />
          <Route path="overview" element={<div data-testid="page">overview</div>} />
          <Route path="discovery" element={<div data-testid="page">discovery</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockUser.role = "user";
  mockSession.goals = [];
  mockCategories = [];
  mockCompact = false;
  mockEntitled = false;
});

describe("GoalsStudioLayout", () => {
  it("is called Goals Studio and lists the six sections as pills, with the page beneath", () => {
    renderAt();
    expect(screen.getByRole("heading", { name: "Goals Studio" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Goals Studio sections" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent?.trim())).toEqual([
      "My Goals", "Interview", "Sharing", "Overview", "Discovery", "Coming soon",
    ]);
    expect(screen.getByTestId("page")).toHaveTextContent("index");
    // The standalone Summit chrome is gone: no wordmark, no "Back to Home".
    expect(screen.queryByText("Summit")).not.toBeInTheDocument();
    expect(screen.queryByText("Goal Setting")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Back to Home/ })).not.toBeInTheDocument();
  });

  it("uses the platform's user chrome for a user and for a super-admin", () => {
    renderAt();
    expect(screen.getByTestId("user-layout")).toBeInTheDocument();
    expect(screen.queryByTestId("unified-layout")).not.toBeInTheDocument();
  });

  // RM-9a: the role's own menu is resolved inside UserLayout since RM-9a; src/hooks/nav/__tests__/rm9a-tier-menus.test.tsx pins the real menu per role.
  it.each(["user", "manager", "company-admin", "practitioner", "distributor", "super-admin"])(
    "renders inside UserLayout for %s (which resolves the role's own menu)",
    (role) => {
      mockUser.role = role;
      renderAt("/my/goals/sharing");
      expect(screen.getByTestId("user-layout")).toBeInTheDocument();
      expect(screen.queryByTestId("unified-layout")).not.toBeInTheDocument();
      expect(screen.getByTestId("page")).toHaveTextContent("sharing");
    },
  );

  it("badges come from the session, and only when earned", () => {
    renderAt();
    const nav = screen.getByRole("navigation", { name: "Goals Studio sections" });
    expect(within(nav).getByRole("link", { name: /My Goals/ })).toHaveTextContent(/^My Goals$/);

    mockSession.goals = [{}, {}];
    mockCategories = [{ status: "explored" }, { status: "todo" }, { status: "todo" }];
    renderAt();
    const navs = screen.getAllByRole("navigation", { name: "Goals Studio sections" });
    const fresh = navs[navs.length - 1];
    expect(within(fresh).getByRole("link", { name: /My Goals/ })).toHaveTextContent("2");
    expect(within(fresh).getByRole("link", { name: /Discovery/ })).toHaveTextContent("1/3");
  });
});

// GS-1 — the compact shell, behind the `goals_compact_layout` server switch.
// Every "absent" below has its control in the same block: the entitled person
// with the switch OFF DOES see My journey, and Overview/Discovery DO render.
describe("GoalsStudioLayout — compact layout (GS-1)", () => {
  const pills = () =>
    within(screen.getByRole("navigation", { name: "Goals Studio sections" }))
      .getAllByRole("link")
      .map((a) => a.textContent?.trim());

  it("switch ON: three pills — My goals, Talk it through, Who can see them", () => {
    mockCompact = true;
    renderAt();
    expect(pills()).toEqual(["My goals", "Talk it through", "Who can see them"]);
  });

  it("switch ON: no My journey link, even for a person who holds the journey", () => {
    mockCompact = true;
    mockEntitled = true;
    renderAt();
    expect(screen.queryByTestId("goals-journey-link")).not.toBeInTheDocument();
  });

  it("control — switch OFF: the same entitled person still sees My journey and six pills", () => {
    mockCompact = false;
    mockEntitled = true;
    renderAt();
    expect(screen.getByTestId("goals-journey-link")).toBeInTheDocument();
    expect(pills()).toHaveLength(6);
  });

  it("switch ON: Overview lands on My goals and Discovery on Talk it through", () => {
    mockCompact = true;
    renderAt("/my/goals/overview");
    expect(screen.getByTestId("page")).toHaveTextContent("index");
    renderAt("/my/goals/discovery");
    const pages = screen.getAllByTestId("page");
    expect(pages[pages.length - 1]).toHaveTextContent("interview");
  });

  it("control — switch OFF: Overview and Discovery render where they are, no redirect", () => {
    mockCompact = false;
    renderAt("/my/goals/overview");
    expect(screen.getByTestId("page")).toHaveTextContent("overview");
    renderAt("/my/goals/discovery");
    const pages = screen.getAllByTestId("page");
    expect(pages[pages.length - 1]).toHaveTextContent("discovery");
  });

  it("switch ON: the Talk it through pill still carries the progress badge", () => {
    mockCompact = true;
    mockCategories = [{ status: "explored" }, { status: "todo" }];
    renderAt();
    expect(pills()[1]).toBe("Talk it through1/2");
  });
});
