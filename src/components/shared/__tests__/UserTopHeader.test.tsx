/**
 * @jest-environment jsdom
 */

/* ---- Module mocks (before imports) ----
   NotificationBell and LanguageSwitcher are stubbed for the same reason the
   super-admin page tests stub their layouts: NotificationBell reaches the real
   `@/lib/axios`, whose module-level `attachInterceptors` runs on import. */

const mockNavigate = jest.fn();
let mockPathname = "/dashboard";
jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: mockPathname }),
}));

let mockUser: Record<string, unknown> | null = {
  id: "u1",
  role: "user",
  email: "will@example.com",
  fullName: "Will Brown",
};
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ logout: jest.fn(), user: mockUser }),
}));
jest.mock("@/components/layout/NotificationBell", () => ({
  __esModule: true,
  default: () => <div data-testid="bell" />,
}));
jest.mock("@/components/LanguageSwitcher", () => ({
  __esModule: true,
  default: () => <div data-testid="lang" />,
}));
jest.mock("@/components/shared/ConfirmDialog", () => ({
  __esModule: true,
  default: ({ trigger }: { trigger: React.ReactNode }) => <>{trigger}</>,
}));

/* ---- Imports (after mocks) ---- */
import { render, screen } from "@testing-library/react";
import UserTopHeader from "@/components/shared/UserTopHeader";

beforeEach(() => {
  localStorage.clear();
  mockPathname = "/dashboard";
  mockUser = {
    id: "u1",
    role: "user",
    email: "will@example.com",
    fullName: "Will Brown",
  };
});

describe("UserTopHeader — My Workspace guide pill is removed everywhere", () => {
  // Bill, 2026-11-30: "Remove this pill from all stable pages". The FE is one
  // build for dev and stable, so it is gone on every route. The film remains
  // in Home's Videos dropdown.
  it.each([
    "/dashboard",
    "/coaches",
    "/documents",
    "/settings",
    "/help",
    "/home",
    "/home/",
    "/home/classic",
    "/meridian/chat",
    "/my/development",
    "/my/goalsx",
    "/super-admin/dashboard",
    "/manager/team",
    "/company-admin/users",
    "/practitioner/clients",
    "/distributor/credits",
  ])("shows no workspace pill on %s", (path) => {
    mockPathname = path;
    render(<UserTopHeader />);
    expect(screen.queryByTestId("workspace-guide-video")).not.toBeInTheDocument();
    expect(screen.queryByText(/My Workspace guide/)).not.toBeInTheDocument();
    // The rest of the header is untouched.
    expect(screen.getByText(/Welcome! Will Brown/)).toBeInTheDocument();
  });

  it("shows no workspace pill on /home with the new surfaces switched off", () => {
    localStorage.setItem("new_user_surfaces", "false");
    mockPathname = "/home";
    render(<UserTopHeader />);
    expect(screen.queryByTestId("workspace-guide-video")).not.toBeInTheDocument();
  });

  it("shows no workspace pill with no user loaded", () => {
    mockUser = null;
    render(<UserTopHeader />);
    expect(screen.queryByTestId("workspace-guide-video")).not.toBeInTheDocument();
    expect(screen.getByText(/Welcome! User/)).toBeInTheDocument();
  });
});

describe("UserTopHeader — interview pages show no guide pill", () => {
  // Bill, 2026-12-01: "Remove it from all interview pages". Every role, with
  // house style on ("Watch: Interviews guide") and off ("Watch: Interview
  // Studio"). The film stays in Home's Videos list.
  afterEach(() => localStorage.clear());

  const INTERVIEW_PAGES = [
    "/super-admin/interview-studio",
    "/super-admin/interview-live",
    "/manager/interview-studio",
    "/manager/interview-live",
    "/manager/interview-live/session-123",
    "/practitioner/interview-studio",
    "/practitioner/interview-studio/setup",
    "/practitioner/interview-live",
    "/practitioner/interview-live/session-123",
    "/interview-practice",
    "/interview-practice/results",
  ];
  const CASES = INTERVIEW_PAGES.flatMap((path) => [
    ["off", path],
    ["on", path],
  ]);

  it.each(CASES)("house style %s: no pill on %s", (style, path) => {
    if (style === "on") localStorage.setItem("house_style_interview", "true");
    mockPathname = path;
    render(<UserTopHeader />);
    expect(screen.queryByTestId("interview-studio-guide-video")).not.toBeInTheDocument();
    expect(screen.queryByTestId("workspace-guide-video")).not.toBeInTheDocument();
    expect(screen.queryByText(/Interviews guide/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Watch: Interview Studio/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Watch:/ })).not.toBeInTheDocument();
  });

  it.each(["/practitioner/interview-live", "/interview-practice"])(
    "control: the rest of the header still renders on %s",
    (path) => {
      mockPathname = path;
      render(<UserTopHeader />);
      expect(screen.getByText(/Welcome! Will Brown/)).toBeInTheDocument();
      expect(screen.getByText(/Your AI coaches are ready/)).toBeInTheDocument();
    },
  );

  it.each([
    // Look-alike routes outside the Interview Studio group: still no pill.
    "/manager/interviews",
    "/manager/interview-prep",
    "/practitioner/interview-prep",
    "/super-admin/interview-studios-archive",
  ])("does not show on %s", (path) => {
    mockPathname = path;
    render(<UserTopHeader />);
    expect(screen.queryByTestId("interview-studio-guide-video")).not.toBeInTheDocument();
  });
});

describe("UserTopHeader — Goals Studio shows no guide pill", () => {
  // The pill was removed on 2026-11-23; the film lives in Home's Videos dropdown.
  it.each([
    "/my/goals",
    "/my/goals/overview",
    "/my/goals/discovery",
    "/my/goals/interview",
    "/my/goals/sharing",
    "/my/goals/coaches",
    "/my/goals/g-123/roadmap",
  ])("shows neither the Goals Studio pill nor the workspace pill on %s", (path) => {
    mockPathname = path;
    render(<UserTopHeader />);
    expect(screen.queryByTestId("goals-studio-guide-video")).not.toBeInTheDocument();
    expect(screen.queryByTestId("workspace-guide-video")).not.toBeInTheDocument();
  });
});

describe("UserTopHeader — Help & Support sits between language and bell (HELP-1)", () => {
  it.each(["/home", "/dashboard", "/super-admin/dashboard", "/manager/team", "/practitioner/clients", "/vertical/lumen/self-portrait"])(
    "renders the help button between the language switcher and the bell on %s",
    (path) => {
      mockPathname = path;
      render(<UserTopHeader />);
      const lang = screen.getByTestId("lang");
      const help = screen.getByTestId("support-agent-launcher");
      const bell = screen.getByTestId("bell");
      // DOCUMENT_POSITION_FOLLOWING (4): the argument comes after the node.
      expect(lang.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(help.compareDocumentPosition(bell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(help.className).not.toContain("fixed");
    },
  );
});

describe("UserTopHeader — header help button is sm-and-up (HELP-1, 320px fit)", () => {
  it("hides below sm and shows from sm, so phones use the floating button", () => {
    render(<UserTopHeader />);
    const help = screen.getByTestId("support-agent-launcher");
    expect(help).toHaveClass("hidden", "sm:flex");
  });
});
