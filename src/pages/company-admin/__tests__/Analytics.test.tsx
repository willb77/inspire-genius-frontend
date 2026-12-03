/**
 * @jest-environment jsdom
 */

import { render, screen, fireEvent } from "@testing-library/react";
import CompanyAdminAnalytics from "../Analytics";
import { useCompanyAnalytics as useCompanyAnalyticsHookMock } from "@/hooks/analytics/useAnalytics";

jest.mock("@/layouts/CompanyAdminLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="company-admin-layout">{children}</div>
  ),
}));

jest.mock("@/components/dashboard/DataCard", () => ({
  __esModule: true,
  default: ({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) => (
    <div data-testid={`data-card-${title}`} className={className}>
      {children}
    </div>
  ),
}));

jest.mock("@/components/ui/button", () => ({
  Button: ({ children, onClick, ...rest }: { children: React.ReactNode; onClick?: () => void } & Record<string, unknown>) => (
    <button onClick={onClick} {...rest}>
      {children}
    </button>
  ),
}));

jest.mock("@/components/ui/skeleton", () => ({
  Skeleton: () => <div data-testid="skeleton" />,
}));

// Mock recharts so ChartKit renders without needing canvas
jest.mock("recharts", () => ({
  BarChart: ({ children }: { children: React.ReactNode }) => <div data-testid="bar-chart">{children}</div>,
  Bar: () => null,
  PieChart: ({ children }: { children: React.ReactNode }) => <div data-testid="pie-chart">{children}</div>,
  Pie: () => null,
  Cell: () => null,
  LineChart: ({ children }: { children: React.ReactNode }) => <div data-testid="line-chart">{children}</div>,
  Line: () => null,
  AreaChart: ({ children }: { children: React.ReactNode }) => <div data-testid="area-chart">{children}</div>,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Legend: () => null,
}));

jest.mock("sonner", () => ({
  toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() },
}));

const mockRefetch = jest.fn();

jest.mock("@/hooks/analytics/useAnalytics", () => ({
  useCompanyAnalytics: jest.fn(() => ({
    data: undefined,
    isLoading: false,
    error: null,
    refetch: mockRefetch,
  })),
}));

// Mock URL.createObjectURL and URL.revokeObjectURL
global.URL.createObjectURL = jest.fn(() => "blob:mock");
global.URL.revokeObjectURL = jest.fn();

describe("CompanyAdminAnalytics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders within CompanyAdminLayout", () => {
    render(<CompanyAdminAnalytics />);
    expect(screen.getByTestId("company-admin-layout")).toBeInTheDocument();
  });

  it("renders page heading", () => {
    render(<CompanyAdminAnalytics />);
    expect(screen.getByText("Company Analytics")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Organization-level engagement, training, and cost metrics."
      )
    ).toBeInTheDocument();
  });

  it("renders the in-progress notice, not a claim that data is live", () => {
    render(<CompanyAdminAnalytics />);
    expect(
      screen.getByText(/in progress and stay empty until real data exists/i)
    ).toBeInTheDocument();
  });

  it("invents no data: with no series every chart shows its empty state", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: { totalUsers: 10 },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<CompanyAdminAnalytics />);
    expect(screen.getAllByText("No data yet.")).toHaveLength(4);
    expect(screen.queryByText("Engineering")).not.toBeInTheDocument();
  });

  it("renders real series when the backend sends them", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: { departments: [{ name: "Ops", members: 8, prism_coverage: 50 }] },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<CompanyAdminAnalytics />);
    // dept series present -> that chart is not empty; the other three still are
    expect(screen.getAllByText("No data yet.")).toHaveLength(3);
  });

  it("names how many small groups were hidden, and never their names", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: {
        departments: [{ name: "Ops", members: 8, prism_coverage: 50 }],
        hidden_small_groups: 2,
        department_min_group: 5,
      },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<CompanyAdminAnalytics />);
    expect(screen.getByText("Small groups hidden: 2 (fewer than 5 people each)")).toBeInTheDocument();
  });

  it("member activation shows real counts and the PRISM line", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: { activation: { members: 9, with_prism: 4, active_in_window: 6, not_yet_active: 3, window_days: 30 } },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<CompanyAdminAnalytics />);
    expect(screen.getByText("PRISM completed: 4 of 9")).toBeInTheDocument();
    expect(screen.getByTestId("data-card-Member activation")).toBeInTheDocument();
    // activation chart is not empty; the other three still are
    expect(screen.getAllByText("No data yet.")).toHaveLength(3);
  });

  it("activity that could not be read says so, rather than showing zero or no data", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: { activation: { members: 9, with_prism: 4, active_in_window: null, not_yet_active: null, window_days: 30 } },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<CompanyAdminAnalytics />);
    expect(screen.getByText("Activity data is unavailable right now.")).toBeInTheDocument();
  });

  it("CSV export carries the real department rows, quoted", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: { departments: [{ name: 'Ops, "North"', members: 8, prism_coverage: 50 }] },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    const RealBlob = global.Blob;
    const seen: unknown[] = [];
    global.Blob = class {
      constructor(parts: unknown) { seen.push(parts); }
    } as unknown as typeof Blob;
    try {
      render(<CompanyAdminAnalytics />);
      fireEvent.click(screen.getByText("CSV"));
    } finally {
      global.Blob = RealBlob;
    }
    expect(global.URL.createObjectURL).toHaveBeenCalled();
    expect(seen[0]).toEqual(['department,members,prism_coverage\n"Ops, ""North""",8,50']);
  });

  it("export with no data says so instead of downloading an empty file", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<CompanyAdminAnalytics />);
    fireEvent.click(screen.getByText("CSV"));
    expect(global.URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("renders ChartKit chart cards via DataCard titles", () => {
    render(<CompanyAdminAnalytics />);
    expect(
      screen.getByTestId("data-card-Department Comparison")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("data-card-Company Engagement Trend")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("data-card-Member activation")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("data-card-Cost per User Trend")
    ).toBeInTheDocument();
  });

  it("renders export buttons", () => {
    render(<CompanyAdminAnalytics />);
    expect(screen.getByText("JSON")).toBeInTheDocument();
    expect(screen.getByText("CSV")).toBeInTheDocument();
  });

  it("shows error message with retry on error", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error("fail"),
      refetch: mockRefetch,
    });

    render(<CompanyAdminAnalytics />);
    // Two error surfaces: the page-level retry banner + each chart's ErrorPill
    expect(
      screen.getAllByText(/Failed to load analytics data/i).length
    ).toBeGreaterThan(0);
  });

  it("shows ChartKit loading skeletons when loading", () => {
    (useCompanyAnalyticsHookMock as jest.Mock).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
      refetch: mockRefetch,
    });

    render(<CompanyAdminAnalytics />);
    expect(
      screen.getAllByTestId("chartkit-loading-skeleton").length
    ).toBeGreaterThan(0);
  });
});
