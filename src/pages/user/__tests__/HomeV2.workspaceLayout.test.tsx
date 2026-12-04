/**
 * HOME-1 (Dec 2026 Home Workspace) — the profile pills on Home, behind the
 * `home_workspace_layout` switch. Off must be Home exactly as it is today:
 * today's controls present, no pills. On adds the pill row under the greeting
 * and changes nothing else.
 */
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockWorkspaceSwitch = jest.fn(() => false);
jest.mock("@/hooks/switches/useHomeWorkspaceLayoutEnabled", () => ({
  useHomeWorkspaceLayoutEnabled: () => mockWorkspaceSwitch(),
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
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { name: "Test Person" } }),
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
  mockWorkspaceSwitch.mockReturnValue(false);
  mockAboutYouSwitch.mockReturnValue("off");
});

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

  it("on: the pill row sits under the greeting, above the tile, and nothing else moves", () => {
    mockWorkspaceSwitch.mockReturnValue(true);
    wrap();
    const pills = screen.getByTestId("profile-pills");
    const header = screen.getByTestId("homev2-header");
    const quick = screen.getByTestId("homev2-quick-actions");
    expect(header.compareDocumentPosition(pills) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pills.compareDocumentPosition(quick) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Green from the same reads Home uses: report + scores loaded, résumé on file, no bio.
    expect(screen.getByTestId("profile-pill-report")).toHaveAttribute("data-state", "present");
    expect(screen.getByTestId("profile-pill-scores")).toHaveAttribute("data-state", "present");
    expect(screen.getByTestId("profile-pill-resume")).toHaveAttribute("data-state", "present");
    expect(screen.getByTestId("profile-pill-bio")).toHaveAttribute("data-state", "absent");
    // This switch does not take over the About-you panel's job: today's controls stay.
    for (const id of TODAYS_CONTROLS) expect(screen.getByTestId(id)).toBeInTheDocument();
  });
});
