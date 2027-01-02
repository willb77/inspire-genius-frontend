/**
 * @jest-environment jsdom
 */

import { render, screen } from "@testing-library/react";
import ManagerBulkImport from "../BulkImport";

jest.mock("@/layouts/ManagerLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="manager-layout">{children}</div>
  ),
}));

jest.mock("@/components/ui/button", () => ({
  // `asChild` is a Radix Slot prop, not a DOM attribute. Dropped from the
  // spread rather than destructured, so the Join Requests button (a Button
  // wrapping a Link) neither warns nor leaves an unused binding behind.
  Button: (props: {
    children?: React.ReactNode
    onClick?: () => void
    [key: string]: unknown
  }) => {
    const { children, onClick, ...rest } = props
    delete rest.asChild
    return (
      <button onClick={onClick} {...rest}>
        {children}
      </button>
    )
  },
}));

// Join Requests moved onto this page on 2026-09-05, bringing two hooks with it.
jest.mock("react-router-dom", () => ({
  Link: ({ children, to }: { children?: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { org_id: "org-1" } }),
}));

jest.mock("@/hooks/org/useOrgMembership", () => ({
  useJoinRequestQueue: () => ({ data: [{ id: "r1" }, { id: "r2" }] }),
}));

jest.mock("@/components/bulk-import/FileUploader", () => ({
  FileUploader: ({ onParsed }: any) => (
    <div data-testid="file-uploader">
      <button onClick={() => onParsed([{ fname: "Test", lname: "User", email1: "test@test.com" }])}>
        Upload Mock
      </button>
    </div>
  ),
}));

jest.mock("@/components/bulk-import/DataPreviewTable", () => ({
  DataPreviewTable: () => <div data-testid="data-preview-table" />,
}));

jest.mock("@/components/bulk-import/ImportProgress", () => ({
  ImportProgress: () => <div data-testid="import-progress" />,
}));

jest.mock("@/components/bulk-import/InvitationComposer", () => ({
  InvitationComposer: () => <div data-testid="invitation-composer" />,
}));

jest.mock("@/components/bulk-import/RecipientSelector", () => ({
  RecipientSelector: () => <div data-testid="recipient-selector" />,
}));

jest.mock("@/components/bulk-import/DeliveryTracker", () => ({
  DeliveryTracker: () => <div data-testid="delivery-tracker" />,
}));

// The single-person form has its own test; here it is only a marker.
jest.mock("@/components/manager/AddOnePerson", () => ({
  AddOnePerson: ({ managerEmail }: { managerEmail?: string }) => (
    <div data-testid="add-one-person" data-manager-email={managerEmail ?? ""} />
  ),
}));

let mockAccess: { data?: { enabled: boolean } } = {};

jest.mock("@/hooks/useBulkImport", () => ({
  useBulkImportAccess: () => mockAccess,
  useBulkImport: () => ({
    mutate: jest.fn(),
    isPending: false,
    data: null,
  }),
  useBulkDemoInvite: () => ({
    mutate: jest.fn(),
    isPending: false,
    data: undefined,
  }),
  useSendInvitations: () => ({
    mutate: jest.fn(),
    isPending: false,
  }),
  useInvitationStatus: () => ({
    data: undefined,
    isLoading: false,
  }),
  useResendInvitation: () => ({
    mutate: jest.fn(),
    isPending: false,
  }),
}));

describe("ManagerBulkImport", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAccess = {};
  });

  it("renders within ManagerLayout", () => {
    render(<ManagerBulkImport />);
    expect(screen.getByTestId("manager-layout")).toBeInTheDocument();
  });

  it("renders page heading", () => {
    render(<ManagerBulkImport />);
    expect(screen.getByText("Add people")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Upload a file to import team members and send invitation emails"
      )
    ).toBeInTheDocument();
  });

  it("renders step labels", () => {
    render(<ManagerBulkImport />);
    expect(screen.getByText("Upload")).toBeInTheDocument();
    expect(screen.getByText("Validate")).toBeInTheDocument();
    expect(screen.getByText("Import")).toBeInTheDocument();
    expect(screen.getByText("Compose")).toBeInTheDocument();
    expect(screen.getByText("Send")).toBeInTheDocument();
    expect(screen.getByText("Track")).toBeInTheDocument();
  });

  it("renders FileUploader on initial step", () => {
    render(<ManagerBulkImport />);
    expect(screen.getByTestId("file-uploader")).toBeInTheDocument();
  });

  it("does not show Start Over button on first step", () => {
    render(<ManagerBulkImport />);
    expect(screen.queryByText("Start Over")).not.toBeInTheDocument();
  });

  it("surfaces the Join Requests queue, with its pending count", () => {
    // The queue is pull-only — nothing notifies a manager when a request
    // arrives — so moving it off the sidebar only works if the count comes
    // with it. A bare link here would be less visible than the row it replaced.
    render(<ManagerBulkImport />);
    const link = screen.getByRole("link", { name: /join requests/i });
    expect(link).toHaveAttribute("href", "/manager/join-requests");
    expect(screen.getByLabelText("2 pending")).toBeInTheDocument();
  });

  it("has no Skip-onboarding option: demo accounts are a super-admin tool", () => {
    render(<ManagerBulkImport />);
    expect(screen.queryByText(/skip onboarding/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("offers the single-person form beside the file upload", () => {
    render(<ManagerBulkImport />);
    expect(screen.getByTestId("add-one-person")).toBeInTheDocument();
  });

  it("treats an unknown access state (loading or a failed read) as today: the flow renders", () => {
    mockAccess = { data: undefined };
    render(<ManagerBulkImport />);
    expect(screen.getByTestId("file-uploader")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders the flow when the organisation is switched on", () => {
    mockAccess = { data: { enabled: true } };
    render(<ManagerBulkImport />);
    expect(screen.getByTestId("file-uploader")).toBeInTheDocument();
  });

  it("says plainly it is not switched on, and offers no upload, when explicitly disabled", () => {
    mockAccess = { data: { enabled: false } };
    render(<ManagerBulkImport />);
    expect(screen.getByRole("status")).toHaveTextContent(/isn't switched on/i);
    expect(screen.queryByTestId("file-uploader")).not.toBeInTheDocument();
    expect(screen.queryByTestId("add-one-person")).not.toBeInTheDocument();
    // The Join Requests queue is a different feature and stays reachable.
    expect(screen.getByRole("link", { name: /join requests/i })).toBeInTheDocument();
  });
});
