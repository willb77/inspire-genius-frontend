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

describe("UserTopHeader — Interview Studio guide pill", () => {
  const INTERVIEW_URL =
    "https://ig-demo-public-videos.s3.amazonaws.com/IG_Interview_Studio.mp4";

  it.each([
    "/super-admin/interview-studio",
    "/super-admin/interview-live",
    "/manager/interview-studio",
    "/manager/interview-live",
    "/practitioner/interview-studio",
    "/practitioner/interview-live",
    "/interview-practice",
  ])("shows the Interview pill on %s", (path) => {
    mockPathname = path;
    render(<UserTopHeader />);
    const pill = screen.getByTestId("interview-studio-guide-video");
    expect(pill).toHaveTextContent("Watch: Interview Studio");
    expect(pill).toHaveAttribute("href", INTERVIEW_URL);
    expect(pill).toHaveAttribute("target", "_blank");
    expect(pill.getAttribute("rel")).toContain("noopener");
    // One pill, not two.
    expect(
      screen.queryByTestId("workspace-guide-video"),
    ).not.toBeInTheDocument();
  });

  it.each([
    // Look-alike routes outside the Interview Studio group.
    "/manager/interviews",
    "/manager/interview-prep",
    "/practitioner/interview-prep",
    "/super-admin/interview-studios-archive",
  ])("does not show on %s", (path) => {
    mockPathname = path;
    render(<UserTopHeader />);
    expect(
      screen.queryByTestId("interview-studio-guide-video"),
    ).not.toBeInTheDocument();
  });

  it("shows no guide pill at all on the other user pages", () => {
    mockPathname = "/dashboard";
    render(<UserTopHeader />);
    expect(
      screen.queryByTestId("interview-studio-guide-video"),
    ).not.toBeInTheDocument();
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

describe("UserTopHeader — interview guide film title (house style, interview area)", () => {
  afterEach(() => localStorage.clear());

  it("OFF: keeps today's title", () => {
    mockPathname = "/interview-practice";
    render(<UserTopHeader />);
    expect(screen.getByTestId("interview-studio-guide-video")).toHaveTextContent("Watch: Interview Studio");
  });

  it.each(["/manager/interview-studio", "/practitioner/interview-live", "/interview-practice"])(
    "ON: titles the same film for every interview page on %s",
    (path) => {
      localStorage.setItem("house_style_interview", "true");
      mockPathname = path;
      render(<UserTopHeader />);
      const pill = screen.getByTestId("interview-studio-guide-video");
      expect(pill).toHaveTextContent("Watch: Interviews guide");
      expect(pill).not.toHaveTextContent("Interview Studio");
      // Same film: only the title changes.
      expect(pill).toHaveAttribute("href", expect.stringContaining("IG_Interview_Studio.mp4"));
    },
  );

  it("ON: adds no pill on other pages", () => {
    localStorage.setItem("house_style_interview", "true");
    mockPathname = "/dashboard";
    render(<UserTopHeader />);
    expect(screen.queryByTestId("workspace-guide-video")).not.toBeInTheDocument();
    expect(screen.queryByTestId("interview-studio-guide-video")).not.toBeInTheDocument();
  });
});
