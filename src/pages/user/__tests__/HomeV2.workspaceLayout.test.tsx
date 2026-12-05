/**
 * HOME-1 → HOME-5 (Dec 2026 Home Workspace) — which Home `/home` renders.
 *
 * HOME-1 put the profile pills on today's Home behind `home_workspace_layout`.
 * HOME-5 moved them, with the whole Workspace layout, behind role `user` AND the
 * switch settled on; HOME-7 (2026-12-05) dropped the role half. Anyone while the
 * switch is off or still loading gets today's Home with today's controls and NO
 * pills. The pill
 * row's own position and green states are now asserted where it lives, in
 * `home/__tests__/HomeWorkspace.test.tsx`.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockWorkspaceSwitch = jest.fn((): "loading" | "on" | "off" => "off");
jest.mock("@/hooks/switches/useHomeWorkspaceLayoutEnabled", () => ({
  useHomeWorkspaceLayoutStatus: () => mockWorkspaceSwitch(),
  useHomeWorkspaceLayoutEnabled: () => mockWorkspaceSwitch() === "on",
}));
// The Workspace layout is its own suite; here only WHETHER it is chosen matters.
jest.mock("@/pages/user/home/HomeWorkspace", () => ({
  __esModule: true,
  default: () => <div data-testid="home-workspace-stub" />,
}));
const mockAboutYouSwitch = jest.fn(() => "off");
jest.mock("@/hooks/switches/useHomeAboutYouPanelEnabled", () => ({
  useHomeAboutYouPanelStatus: () => mockAboutYouSwitch(),
}));
jest.mock("@/hooks/prism/usePrismReportDownload", () => ({
  useMyPrismReport: () => ({ data: undefined }),
  useMyPrismReportDownloadUrl: () => ({ mutateAsync: jest.fn() }),
}));
jest.mock("@/hooks/documents/useProfileMaterial", () => ({
  useProfileMaterial: () => ({ data: [], isLoading: false }),
}));
jest.mock("@/layouts/UserLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
const mockRole: { role?: string } = { role: "user" };
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { name: "Test Person", role: mockRole.role } }),
}));
jest.mock("@/hooks/documents/useLatestPrism", () => ({
  useLatestPrism: () => ({
    data: { file_name: "prism.csv", has_scores: true },
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  }),
}));
jest.mock("@/verticals/core", () => ({
  useEnabledVerticals: () => ({ data: [] }),
  useVerticalAccess: () => ({ hasAccess: false, isLoading: false }),
}));
jest.mock("@/hooks/profile/useProfile", () => ({
  useLoadedFrameworks: () => ({ data: [] }),
  useMyProfile: () => ({
    data: { personal_docs: ["resume"] },
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
  profileKeys: { me: () => ["profile", "me"] },
}));
jest.mock("@/hooks/agents/useAgentConversation", () => ({
  useAgentConversation: () => ({ data: undefined, isLoading: false }),
}));
jest.mock("@/hooks/prism/usePrismRequest", () => ({
  useLatestPrismStatus: () => ({ latest: null, isLoading: false, isError: false }),
}));
jest.mock("@/components/dashboard/v2/PrismDataMenu", () => ({
  PrismDataMenu: () => <div data-testid="homev2-prism-data" />,
}));
jest.mock("@/components/prism/ReplacePrismDataButton", () => ({
  ReplacePrismDataDialog: () => null,
}));

import HomeV2 from "@/pages/user/HomeV2";
import { setHomeChoice } from "@/pages/user/home/homeChoice";

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <HomeV2 />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Today's Home with the About-you panel off: the controls that must stay. */
const TODAYS_CONTROLS = [
  "homev2-header",
  "homev2-header-actions",
  "homev2-chat-with-meridian",
  "homev2-prism-data",
  "homev2-request-prism-survey",
  "homev2-personal-info-dropdown",
  "homev2-quick-actions",
];

beforeEach(() => {
  jest.clearAllMocks();
  mockWorkspaceSwitch.mockReturnValue("off");
  mockAboutYouSwitch.mockReturnValue("off");
  mockRole.role = "user";
});

function expectTodaysHome() {
  for (const id of TODAYS_CONTROLS) expect(screen.getByTestId(id)).toBeInTheDocument();
  expect(screen.queryByTestId("profile-pills")).toBeNull();
  expect(screen.queryByTestId("home-workspace-stub")).toBeNull();
}

describe("HomeV2 — home_workspace_layout switch (HOME-1, Dec 2026)", () => {
  it("off: today's controls render and the pills do not", () => {
    wrap();
    for (const id of TODAYS_CONTROLS) expect(screen.getByTestId(id)).toBeInTheDocument();
    expect(screen.queryByTestId("profile-pills")).toBeNull();
    expect(screen.queryByTestId("profile-pill-report")).toBeNull();
  });

  it("off with the About-you panel on: the panel is unchanged and the pills still do not render", () => {
    mockAboutYouSwitch.mockReturnValue("on");
    wrap();
    expect(screen.getByTestId("home-about-you-panel")).toBeInTheDocument();
    expect(screen.queryByTestId("profile-pills")).toBeNull();
  });

  it("on, role user: the Workspace layout replaces today's Home entirely", async () => {
    mockWorkspaceSwitch.mockReturnValue("on");
    wrap();
    expect(await screen.findByTestId("home-workspace-stub")).toBeInTheDocument();
    for (const id of TODAYS_CONTROLS) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.queryByTestId("home-about-you-panel")).toBeNull();
  });

  it("on, role user, any casing of the role: still the Workspace layout", async () => {
    mockWorkspaceSwitch.mockReturnValue("on");
    mockRole.role = "User";
    wrap();
    expect(await screen.findByTestId("home-workspace-stub")).toBeInTheDocument();
  });

  // HOME-7 (owner, 2026-12-05): every role that lands on /home gets the
  // Workspace layout when the switch is on — no longer role `user` only.
  it.each(["super-admin", "manager", "company-admin", "practitioner", "distributor", undefined])(
    "on, role %s: the Workspace layout",
    async (role) => {
      mockWorkspaceSwitch.mockReturnValue("on");
      mockRole.role = role;
      wrap();
      expect(await screen.findByTestId("home-workspace-stub")).toBeInTheDocument();
      for (const id of TODAYS_CONTROLS) expect(screen.queryByTestId(id)).toBeNull();
    },
  );

  it.each(["super-admin", "manager", "practitioner"])("off, role %s: today's Home", (role) => {
    mockRole.role = role;
    wrap();
    expectTodaysHome();
  });

  it("loading, role user: today's Home until the switch settles", () => {
    mockWorkspaceSwitch.mockReturnValue("loading");
    wrap();
    expectTodaysHome();
  });

  it("off, role super-admin, About-you panel on: the panel as today, no pills", () => {
    mockAboutYouSwitch.mockReturnValue("on");
    mockRole.role = "super-admin";
    wrap();
    expect(screen.getByTestId("home-about-you-panel")).toBeInTheDocument();
    expect(screen.queryByTestId("profile-pills")).toBeNull();
    expect(screen.queryByTestId("home-workspace-stub")).toBeNull();
  });
});

// HOME-9 (Dec 2026): the person's New Home / Today's Home choice, once the
// switch is on. Mutation-tested: dropping the `status === "on"` half of the
// toggle's visibility, or the choice half of useHomeWorkspaceSelected, fails.
describe("HomeV2 — New Home / Today's Home toggle (HOME-9, Dec 2026)", () => {
  beforeEach(() => {
    localStorage.clear();
    setHomeChoice("new");
  });
  afterEach(() => {
    localStorage.clear();
    setHomeChoice("new");
  });

  it("on, default choice: the Workspace layout (the toggle lives inside it)", async () => {
    mockWorkspaceSwitch.mockReturnValue("on");
    wrap();
    expect(await screen.findByTestId("home-workspace-stub")).toBeInTheDocument();
    expect(screen.queryByTestId("home-version-toggle")).toBeNull(); // stubbed layout
  });

  it("on, chose today's Home: today's Home with the toggle, current side Today's", () => {
    mockWorkspaceSwitch.mockReturnValue("on");
    setHomeChoice("today");
    wrap();
    expectTodaysHomeControls();
    expect(screen.getByTestId("home-version-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("home-version-toggle-today")).toHaveAttribute("aria-pressed", "true");
  });

  it("on, chose today's Home, then New Home: back to the Workspace layout", async () => {
    mockWorkspaceSwitch.mockReturnValue("on");
    setHomeChoice("today");
    wrap();
    fireEvent.click(screen.getByTestId("home-version-toggle-new"));
    expect(await screen.findByTestId("home-workspace-stub")).toBeInTheDocument();
  });

  it.each(["off", "loading"] as const)("%s, even with 'today' stored: today's Home and NO toggle", (state) => {
    mockWorkspaceSwitch.mockReturnValue(state);
    setHomeChoice("today");
    wrap();
    expectTodaysHomeControls();
    expect(screen.queryByTestId("home-version-toggle")).toBeNull();
  });

  it("off, nothing stored: today's Home and NO toggle (the default path is unchanged)", () => {
    wrap();
    expectTodaysHomeControls();
    expect(screen.queryByTestId("home-version-toggle")).toBeNull();
  });

  it.each(["super-admin", "manager", "practitioner"])("on, role %s, chose today's: today's Home with the toggle", (role) => {
    mockWorkspaceSwitch.mockReturnValue("on");
    mockRole.role = role;
    setHomeChoice("today");
    wrap();
    expectTodaysHomeControls();
    expect(screen.getByTestId("home-version-toggle")).toBeInTheDocument();
  });

  it("the choice never touches new_user_surfaces", () => {
    mockWorkspaceSwitch.mockReturnValue("on");
    setHomeChoice("today");
    wrap();
    fireEvent.click(screen.getByTestId("home-version-toggle-new"));
    expect(localStorage.getItem("new_user_surfaces")).toBeNull();
  });
});

function expectTodaysHomeControls() {
  for (const id of TODAYS_CONTROLS) expect(screen.getByTestId(id)).toBeInTheDocument();
  expect(screen.queryByTestId("home-workspace-stub")).toBeNull();
}
