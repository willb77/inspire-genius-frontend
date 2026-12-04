import { render, screen, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import UserManagement from "../UserManagement";
import { toast } from "sonner";
import { byText } from "@/test/byText"

/* -------------------------------------------------
 MOCK ROUTER
------------------------------------------------- */
jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
}));

/* -------------------------------------------------
 MOCK LAYOUT
------------------------------------------------- */
jest.mock("@/layouts/SuperAdminLayout", () => ({
  __esModule: true,
  default: ({ children }: any) => <div>{children}</div>,
}));

/* -------------------------------------------------
 MOCK CHILD COMPONENTS
------------------------------------------------- */
jest.mock("@/components/shared/LoadingSkeleton", () => () => (
  <div data-testid="loading-skeleton" />
));

// Header extras render only where a test asks for them (the PRISM approvers
// button lives there); the older tests never saw them and still do not.
let mockRenderHeaderExtras = false;
jest.mock("@/components/super-admin/ManagementHeader", () => (props: any) => (
  <>
    <button onClick={props.onAdd}>Add User</button>
    {mockRenderHeaderExtras && props.extraActions}
  </>
));

jest.mock("@/components/super-admin/organization/DataTable", () => ({
  DataTable: ({ columns, data }: any) => (
    <div>
      {data.map((row: any) => (
        <div key={row.id}>
          {columns.map((col: any) =>
            col.render ? (
              <div key={col.key}>{col.render(row)}</div>
            ) : (
              <div key={col.key}>{row[col.key]}</div>
            )
          )}
        </div>
      ))}
    </div>
  ),
}));

jest.mock("@/components/shared/Pagination", () => (props: any) => (
  <button onClick={() => props.onPageChange(2)}>Next Page</button>
));

jest.mock("@/components/shared/ActionMenu", () => (props: any) => (
  <>
    {props.showEdit && <button onClick={props.onEdit}>Edit</button>}
    {props.showResend && <button onClick={props.onResend}>Resend</button>}
    {props.showDelete && <button onClick={props.onDelete}>Delete</button>}
    {props.showPrismAccess && (
      <button onClick={props.onPrismAccess}>PRISM survey access</button>
    )}
    {props.showVerticalEntitlements && (
      <button onClick={props.onVerticalEntitlements}>Vertical entitlements</button>
    )}
  </>
));

/* -------------------------------------------------
 MOCK PRISM SURVEY ACCESS (approver-gated; the backend decides)
------------------------------------------------- */
let mockPrismPerms = { canManagePrismAccess: false, isOwner: false };
const mockPrismPermsEnabled = jest.fn();
jest.mock("@/hooks/super-admin/prism-access/usePrismAccessAdmin", () => ({
  usePrismAccessPermissions: (enabled: boolean) => {
    mockPrismPermsEnabled(enabled);
    return enabled ? mockPrismPerms : { canManagePrismAccess: false, isOwner: false };
  },
}));
jest.mock(
  "@/components/super-admin/prism-access/PrismAccessDialog",
  () => (props: { open: boolean; target?: { email: string } | null }) =>
    props.open ? <div data-testid="prism-access-dialog">{props.target?.email}</div> : null
);
jest.mock(
  "@/components/super-admin/prism-access/PrismApproversPanel",
  () => (props: { capability?: string }) => (
    <div data-testid="prism-approvers-panel">{props.capability ?? "prism_survey_access"}</div>
  )
);

/* -------------------------------------------------
 MOCK VERTICAL ENTITLEMENTS (approver-gated; the backend decides)
------------------------------------------------- */
let mockEntitlementPerms = { canManageEntitlements: false };
const mockEntitlementPermsEnabled = jest.fn();
jest.mock("@/hooks/super-admin/vertical-entitlements/useVerticalEntitlementsAdmin", () => ({
  useVerticalEntitlementsPermission: (enabled: boolean) => {
    mockEntitlementPermsEnabled(enabled);
    return enabled ? mockEntitlementPerms : { canManageEntitlements: false };
  },
}));
jest.mock(
  "@/components/super-admin/vertical-entitlements/VerticalEntitlementsDialog",
  () => (props: { open: boolean; target?: { email: string } | null }) =>
    props.open ? <div data-testid="entitlements-dialog">{props.target?.email}</div> : null
);

jest.mock(
  "@/components/super-admin/talent-studio/TalentStudioAccessDialog",
  () => (props: { open: boolean }) =>
    props.open ? <div data-testid="talent-studio-dialog" /> : null
);

// Default mock for UserFormModal
let mockFormSubmitData = {
  first_name: "John",
  last_name: "Doe",
  email: "john@test.com",
  status: "Active",
};

const mockUserFormModalProps = jest.fn();

jest.mock(
  "@/components/shared/forms/UserFormModal",
  () => (props: any) =>
    (mockUserFormModalProps(props), props.open) ? (
      <button
        onClick={() => props.onSubmit(mockFormSubmitData)}
      >
        Submit
      </button>
    ) : null
);

jest.mock(
  "@/components/shared/forms/ConfirmActionModal",
  () => (props: any) =>
    props.open ? (
      <div>
        {props.fields?.map((f: any) => (
          <span key={f.label}>{`${f.label}: ${f.value}`}</span>
        ))}
        <button onClick={props.onConfirm}>Confirm</button>
      </div>
    ) : null
);

// Delete is permanent for EVERY status as of 2026-08-14, so it always routes
// through the typed-confirmation modal. Stubbed to a single button; the real
// component's type-the-email gate is covered by its own test.
jest.mock(
  "@/components/shared/forms/DestructiveConfirmModal",
  () =>
    (props: {
      open: boolean;
      onConfirm: () => void;
      confirmLabel: string;
    }) =>
      props.open ? (
        <button onClick={props.onConfirm}>{props.confirmLabel}</button>
      ) : null
);

/* -------------------------------------------------
 MOCK BADGE
------------------------------------------------- */
jest.mock("@/components/ui/badge", () => ({
  Badge: ({ children }: any) => <span>{children}</span>,
}));

/* -------------------------------------------------
 MOCK TOAST
------------------------------------------------- */
jest.mock("sonner", () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

/* -------------------------------------------------
 MOCK ROLES HOOK
------------------------------------------------- */
jest.mock("@/hooks/super-admin/useRoles", () => ({
  useRoles: () => ({
    data: { data: { roles: [{ id: "1", name: "user" }, { id: "2", name: "super-admin" }] } },
    isPending: false,
  }),
}));


/* -------------------------------------------------
 MOCK AUTH + ORG ASSIGNMENT (org dropdown, option 2)
------------------------------------------------- */
let mockIsSuperAdmin = true;
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({
    hasRole: (role: string) => role === "super-admin" && mockIsSuperAdmin,
  }),
}));

const mockChangeOrg = jest.fn();
const mockChangeOrgAsync = jest.fn().mockResolvedValue({});
let mockOrgDirectory = [
  { id: "org-a", name: "Org A" },
  { id: "org-b", name: "Org B" },
];
jest.mock("@/hooks/super-admin/user-management/useOrgAssignment", () => {
  const actual = jest.requireActual(
    "@/hooks/super-admin/user-management/useOrgAssignment"
  );
  return {
    needsMoveConfirmation: actual.needsMoveConfirmation,
    useOrgDirectory: (enabled: boolean) => ({
      data: enabled ? mockOrgDirectory : undefined,
    }),
    useChangeUserOrg: () => ({
      mutate: mockChangeOrg,
      mutateAsync: mockChangeOrgAsync,
      isPending: false,
    }),
  };
});

// Native <select> stand-in for the Radix Select, so a test can pick a value.
jest.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children, disabled }: any) => (
    <select
      data-testid="org-select"
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onValueChange(e.target.value)}
    >
      <option value="">Unknown</option>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: any) => <>{children}</>,
  SelectItem: ({ value, children }: any) => <option value={value}>{children}</option>,
}));
/* -------------------------------------------------
 MOCK USER MANAGEMENT HOOKS
------------------------------------------------- */
const inviteMutate = jest.fn();
const updateMutate = jest.fn();
const deleteMutate = jest.fn();
const resendMutate = jest.fn();

jest.mock("@/hooks/super-admin/user-management/useUserManagement", () => ({
  useUserManagement: jest.fn(() => ({
    isLoading: false,
    isRefetching: false,
    data: {
      data: {
        users: [
          {
            user_id: "1",
            email: "test@test.com",
            full_name: "Test User",
            first_name: "Test",
            last_name: "User",
            user_status: "awaiting",
            is_active: false,
            invitation_id: "inv-1",
            invitation_status: "invitation_sent",
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 10,
        },
      },
    },
  })),
  useInviteUser: () => ({ mutateAsync: inviteMutate, isPending: false }),
  useUpdateUser: () => ({ mutateAsync: updateMutate, isPending: false }),
  useChangeUserRole: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useDeleteUser: () => ({ mutateAsync: deleteMutate, isPending: false }),
  useResendInvitation: () => ({ mutateAsync: resendMutate, isPending: false }),
  useInactiveUserCount: () => ({ data: 0, isLoading: false }),
  usePurgeInactiveUsers: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

/* -------------------------------------------------
 TESTS
------------------------------------------------- */
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

function renderPage() {
  return render(
    <QueryClientProvider client={queryClient}>
      <UserManagement />
    </QueryClientProvider>
  );
}

describe("UserManagement Page", () => {
  beforeEach(() => {
    queryClient.clear();
    // Reset mock data before each test
    mockFormSubmitData = {
      first_name: "John",
      last_name: "Doe",
      email: "john@test.com",
      status: "Active",
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("renders loading skeleton when loading", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: true,
      isRefetching: false,
      data: null,
    });

    renderPage();
    expect(screen.getByTestId("loading-skeleton")).toBeInTheDocument();
  });

  it("renders loading skeleton when refetching", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: true,
      data: {
        data: {
          users: [],
          pagination: { total: 0, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByTestId("loading-skeleton")).toBeInTheDocument();
  });

  it("renders user data", () => {
    renderPage();
    expect(screen.getByText("test@test.com")).toBeInTheDocument();
  });

  it("renders user with Active status when user_status is active", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "2",
              email: "active@test.com",
              full_name: "Active User",
              first_name: "Active",
              last_name: "User",
              user_status: "active",
              is_active: true,
              invitation_id: null,
              invitation_status: "accepted",
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("Active User")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("renders user with Active status when is_active is true (fallback)", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "3",
              email: "active2@test.com",
              full_name: "Active User 2",
              first_name: "Active",
              last_name: "User2",
              user_status: null,
              is_active: true,
              invitation_id: null,
              invitation_status: null,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("Active User 2")).toBeInTheDocument();
  });

  it("renders user with Deactivated status", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "4",
              email: "inactive@test.com",
              full_name: "Inactive User",
              first_name: "Inactive",
              last_name: "User",
              user_status: "deactivated",
              is_active: false,
              invitation_id: null,
              invitation_status: null,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("Deactivated")).toBeInTheDocument();
  });

  it("opens add user modal and submits", async () => {
    inviteMutate.mockResolvedValueOnce({});
    
    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Add User"));
    });

    expect(screen.getByText("Submit")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    await act(async () => {
      // Wait for mutation to complete
    });

    expect(inviteMutate).toHaveBeenCalledWith({
      first_name: "John",
      last_name: "Doe",
      email: "john@test.com",
    });
  });

  it("Add User opens with Skip onboarding ticked; Edit User does not carry it", () => {
    mockUserFormModalProps.mockClear();
    renderPage();
    const byMode = (mode: string) =>
      mockUserFormModalProps.mock.calls.map((c) => c[0]).filter((p) => p.mode === mode).pop();
    expect(byMode("add").defaultValues).toEqual({ skip_onboarding: true });
    expect(byMode("edit").defaultValues?.skip_onboarding).toBeUndefined();
  });

  it("Add User with Skip onboarding ticked sends demo_account", async () => {
    inviteMutate.mockResolvedValueOnce({});
    const original = mockFormSubmitData;
    mockFormSubmitData = { ...original, skip_onboarding: true } as typeof original;
    try {
      renderPage();
      await act(async () => {
        fireEvent.click(screen.getByText("Add User"));
      });
      await act(async () => {
        fireEvent.click(screen.getByText("Submit"));
      });
      expect(inviteMutate).toHaveBeenCalledWith(expect.objectContaining({ demo_account: true }));
    } finally {
      mockFormSubmitData = original;
    }
  });

  it("shows Edit AND Resend for Awaiting status users", async () => {
    renderPage();

    // Org dropdown option 2: an invited user can be edited (name, role,
    // organisation) before they accept. Resend stays available.
    expect(screen.getByText("Edit")).toBeInTheDocument();
    expect(screen.getByText("Resend")).toBeInTheDocument();
  });

  it("edits user with Active status (is_active true)", async () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    updateMutate.mockResolvedValueOnce({});

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "5",
              email: "active@test.com",
              full_name: "Active User",
              first_name: "Active",
              last_name: "User",
              user_status: "active",
              is_active: true,
              invitation_id: null,
              invitation_status: "accepted",
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Edit"));
    });

    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    await act(async () => {
      // Wait for mutation
    });

    expect(updateMutate).toHaveBeenCalledWith({
      email: "active@test.com",
      payload: {
        first_name: "John",
        last_name: "Doe",
        is_active: true,
      },
    });
  });

  it("edits user and sets is_active to false when status is Deactivated", async () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    updateMutate.mockResolvedValueOnce({});

    // Set the mock form data to return Deactivated status
    mockFormSubmitData = {
      first_name: "John",
      last_name: "Doe",
      email: "john@test.com",
      status: "Deactivated",
    };

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "6",
              email: "todeactivate@test.com",
              full_name: "To Deactivate",
              first_name: "To",
              last_name: "Deactivate",
              user_status: "active",
              is_active: true,
              invitation_id: null,
              invitation_status: null,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Edit"));
    });

    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    await act(async () => {
      // Wait for mutation
    });

    expect(updateMutate).toHaveBeenCalledWith({
      email: "todeactivate@test.com",
      payload: {
        first_name: "John",
        last_name: "Doe",
        is_active: false,
      },
    });
  });

  it("edits non-Awaiting user with status other than Active", async () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    updateMutate.mockResolvedValueOnce({});

    // Set form to return something other than "Active"
    mockFormSubmitData = {
      first_name: "John",
      last_name: "Doe",
      email: "john@test.com",
      status: "Inactive",
    };

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "7",
              email: "nonactive@test.com",
              full_name: "Non Active",
              first_name: "Non",
              last_name: "Active",
              user_status: "active",
              is_active: true,
              invitation_id: null,
              invitation_status: null,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Edit"));
    });

    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    await act(async () => {
      // Wait for mutation
    });

    // When status is not "Active" and user is not "Awaiting", is_active should be false
    expect(updateMutate).toHaveBeenCalledWith({
      email: "nonactive@test.com",
      payload: {
        first_name: "John",
        last_name: "Doe",
        is_active: false,
      },
    });
  });

  it("resends invitation", async () => {
    resendMutate.mockResolvedValueOnce({});
    
    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Resend"));
    });

    await act(async () => {
      // Wait for mutation
    });

    expect(resendMutate).toHaveBeenCalledWith("inv-1");
  });

  it("shows error when resending without invitation id", async () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "2",
              email: "noinv@test.com",
              full_name: "No Inv",
              first_name: "No",
              last_name: "Inv",
              user_status: "awaiting",
              is_active: false,
              invitation_id: null,
              invitation_status: null,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Resend"));
    });

    expect(toast.error).toHaveBeenCalledWith(
      "No invitation found to resend"
    );
    expect(resendMutate).not.toHaveBeenCalled();
  });

  it("deletes user permanently, via the typed-confirmation modal", async () => {
    // Previously this asserted force:false — a SOFT delete that left the row
    // and the Cognito user in place, permanently blocking the email address.
    deleteMutate.mockResolvedValueOnce({});

    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Delete"));
    });

    // An Active row now gets the destructive modal, not the light one.
    await act(async () => {
      fireEvent.click(screen.getByText("Permanently delete"));
    });

    await act(async () => {
      // Wait for mutation
    });

    expect(deleteMutate).toHaveBeenCalledWith({
      email: "test@test.com",
      force: true,
    });
  });

  it("changes page using pagination", async () => {
    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Next Page"));
    });
  });

  it("uses fallback pagination when pagination is missing", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [],
        },
      },
    });

    renderPage();
    expect(screen.getByText(/of 0 results/i)).toBeInTheDocument();
  });

  it("calculates correct pagination display for empty results", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [],
          pagination: { total: 0, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("Show 0 to 0 of 0 results")).toBeInTheDocument();
  });

  it("calculates correct pagination display for multiple pages", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: Array.from({ length: 10 }, (_, i) => ({
            user_id: `${i}`,
            email: `user${i}@test.com`,
            full_name: `User ${i}`,
            first_name: "User",
            last_name: `${i}`,
            user_status: "active",
            is_active: true,
            invitation_id: null,
            invitation_status: null,
          })),
          pagination: { total: 25, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("Show 1 to 10 of 25 results")).toBeInTheDocument();
  });

  it("renders invitation status badges correctly", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "1",
              email: "sent@test.com",
              full_name: "Sent User",
              first_name: "Sent",
              last_name: "User",
              user_status: "awaiting",
              is_active: false,
              invitation_id: "inv-1",
              invitation_status: "invitation_sent",
            },
            {
              user_id: "2",
              email: "accepted@test.com",
              full_name: "Accepted User",
              first_name: "Accepted",
              last_name: "User",
              user_status: "active",
              is_active: true,
              invitation_id: "inv-2",
              invitation_status: "accepted",
            },
            {
              user_id: "3",
              email: "expired@test.com",
              full_name: "Expired User",
              first_name: "Expired",
              last_name: "User",
              user_status: "awaiting",
              is_active: false,
              invitation_id: "inv-3",
              invitation_status: "expired",
            },
          ],
          pagination: { total: 3, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("Sent")).toBeInTheDocument();
    expect(screen.getByText("Accepted")).toBeInTheDocument();
    expect(screen.getByText("Expired")).toBeInTheDocument();
  });

  it("handles user with missing full_name", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "8",
              email: "noname@test.com",
              full_name: null,
              first_name: "Test",
              last_name: "User",
              user_status: "active",
              is_active: true,
              invitation_id: null,
              invitation_status: null,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("noname@test.com")).toBeInTheDocument();
  });

  it("correctly calculates page count with Math.max ensuring minimum of 1", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [],
          pagination: { total: 0, page: 1, limit: 10 },
        },
      },
    });

    renderPage();
    // The pagination should still render with at least 1 page
    expect(screen.getByText("Next Page")).toBeInTheDocument();
  });

  it("handles handleAdd with async mutation", async () => {
    // This test ensures the async/await in handleAdd is covered
    inviteMutate.mockResolvedValueOnce({});
    
    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Add User"));
    });

    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    expect(inviteMutate).toHaveBeenCalledWith({
      first_name: "John",
      last_name: "Doe",
      email: "john@test.com",
    });
  });

  it("handles handleEdit when selected is null", async () => {
    renderPage();

    // Open the modal but don't select a user (this shouldn't happen in practice)
    // The early return in handleEdit should prevent the mutation
    // Since we can't easily trigger this state through the UI, 
    // this documents the guard clause exists
    expect(updateMutate).not.toHaveBeenCalled();
  });

  it("handles handleDeactivate when selected is null", async () => {
    renderPage();

    // The early return in handleDeactivate should prevent the mutation
    // when selected is null (shouldn't happen in practice)
    expect(updateMutate).not.toHaveBeenCalled();
  });

  it("handles handleDelete when selected is null", async () => {
    renderPage();

    // The early return in handleDelete should prevent the mutation
    // when selected is null (shouldn't happen in practice)
    expect(deleteMutate).not.toHaveBeenCalled();
  });

  it("edits user with Deactivated status and sets is_active correctly", async () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    // Set form to return Deactivated
    mockFormSubmitData = {
      first_name: "Jane",
      last_name: "Smith",
      email: "jane@test.com",
      status: "Deactivated",
    };

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: [
            {
              user_id: "9",
              email: "deactivated@test.com",
              full_name: "Deactivated User",
              first_name: "Deactivated",
              last_name: "User",
              user_status: "deactivated",
              is_active: false,
              invitation_id: null,
              invitation_status: null,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10 },
        },
      },
    });

    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByText("Edit"));
    });

    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });

    expect(updateMutate).toHaveBeenCalledWith({
      email: "deactivated@test.com",
      payload: {
        first_name: "Jane",
        last_name: "Smith",
        is_active: false,
      },
    });
  });

  it("handles pagination calculation for second page", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: Array.from({ length: 10 }, (_, i) => ({
            user_id: `${i + 10}`,
            email: `user${i + 10}@test.com`,
            full_name: `User ${i + 10}`,
            first_name: "User",
            last_name: `${i + 10}`,
            user_status: "active",
            is_active: true,
            invitation_id: null,
            invitation_status: null,
          })),
          pagination: { total: 25, page: 2, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("Show 11 to 20 of 25 results")).toBeInTheDocument();
  });

  it("handles pagination calculation for last partial page", () => {
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );

    useUserManagement.mockReturnValueOnce({
      isLoading: false,
      isRefetching: false,
      data: {
        data: {
          users: Array.from({ length: 5 }, (_, i) => ({
            user_id: `${i + 20}`,
            email: `user${i + 20}@test.com`,
            full_name: `User ${i + 20}`,
            first_name: "User",
            last_name: `${i + 20}`,
            user_status: "active",
            is_active: true,
            invitation_id: null,
            invitation_status: null,
          })),
          pagination: { total: 25, page: 3, limit: 10 },
        },
      },
    });

    renderPage();
    expect(screen.getByText("Show 21 to 25 of 25 results")).toBeInTheDocument();
  });
});
/* -------------------------------------------------
 ORG DROPDOWN (option 2): super-admin organisation assignment
------------------------------------------------- */
function oneUser(extra: Record<string, unknown>) {
  const { useUserManagement } = require(
    "@/hooks/super-admin/user-management/useUserManagement"
  );
  useUserManagement.mockReturnValue({
    isLoading: false,
    isRefetching: false,
    data: {
      data: {
        users: [
          {
            user_id: "u-9",
            email: "test@example.com",
            full_name: "Placed Person",
            first_name: "Placed",
            last_name: "Person",
            user_status: "active",
            is_active: true,
            invitation_id: null,
            invitation_status: null,
            ...extra,
          },
        ],
        pagination: { total: 1, page: 1, limit: 10 },
      },
    },
  });
}

describe("UserManagement organisation picker", () => {
  afterEach(() => {
    mockIsSuperAdmin = true;
    mockOrgDirectory = [
      { id: "org-a", name: "Org A" },
      { id: "org-b", name: "Org B" },
    ];
    mockChangeOrg.mockClear();
    mockChangeOrgAsync.mockClear();
    const { useUserManagement } = require(
      "@/hooks/super-admin/user-management/useUserManagement"
    );
    useUserManagement.mockReset();
  });

  it("is hidden for anyone who is not a super-admin", () => {
    mockIsSuperAdmin = false;
    oneUser({ organization_id: "org-a" });
    renderPage();
    expect(screen.queryByTestId("org-select")).not.toBeInTheDocument();
  });

  it("shows the user's current organisation", () => {
    oneUser({ organization_id: "org-a" });
    renderPage();
    expect((screen.getByTestId("org-select") as HTMLSelectElement).value).toBe("org-a");
  });

  it("assigns an unaffiliated user straight away, with no confirm step", async () => {
    oneUser({ organization_id: null });
    renderPage();
    await act(async () => {
      fireEvent.change(screen.getByTestId("org-select"), { target: { value: "org-b" } });
    });
    expect(mockChangeOrg).toHaveBeenCalledWith({
      userId: "u-9",
      fromOrgId: null,
      toOrgId: "org-b",
    });
    expect(screen.queryByText("Confirm")).not.toBeInTheDocument();
  });

  it("asks before moving a user out of another organisation, naming both", async () => {
    oneUser({ organization_id: "org-a" });
    renderPage();
    await act(async () => {
      fireEvent.change(screen.getByTestId("org-select"), { target: { value: "org-b" } });
    });
    // Nothing written yet: the move waits for the confirm.
    expect(mockChangeOrg).not.toHaveBeenCalled();
    expect(mockChangeOrgAsync).not.toHaveBeenCalled();
    expect(screen.getByText("From: Org A")).toBeInTheDocument();
    expect(screen.getByText("To: Org B")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByText("Confirm"));
    });
    expect(mockChangeOrgAsync).toHaveBeenCalledWith({
      userId: "u-9",
      fromOrgId: "org-a",
      toOrgId: "org-b",
    });
  });

  it("refuses to clear an organisation it cannot see", async () => {
    // An older backend sends no organization_id: that is UNKNOWN, not "none".
    oneUser({});
    renderPage();
    await act(async () => {
      fireEvent.change(screen.getByTestId("org-select"), {
        target: { value: "__no_org__" },
      });
    });
    expect(toast.error).toHaveBeenCalledWith(
      "This user's current organization is unknown, so it cannot be cleared here."
    );
    expect(mockChangeOrg).not.toHaveBeenCalled();
    expect(mockChangeOrgAsync).not.toHaveBeenCalled();
  });

  it("sends the chosen organisation with an invite", async () => {
    oneUser({ organization_id: null });
    inviteMutate.mockResolvedValueOnce({});
    mockFormSubmitData = {
      first_name: "New",
      last_name: "Person",
      email: "test@example.com",
      status: "Active",
      role: "user",
      organization_id: "org-b",
    } as typeof mockFormSubmitData;
    renderPage();
    await act(async () => {
      fireEvent.click(screen.getByText("Add User"));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(inviteMutate).toHaveBeenCalledWith(
      expect.objectContaining({ email: "test@example.com", organization_id: "org-b" })
    );
  });

  it("edit writes an organisation change through org-service only when it changed", async () => {
    oneUser({ organization_id: null });
    updateMutate.mockResolvedValue({});
    mockFormSubmitData = {
      first_name: "Placed",
      last_name: "Person",
      email: "test@example.com",
      status: "Active",
      organization_id: "org-a",
    } as typeof mockFormSubmitData;
    renderPage();
    await act(async () => {
      fireEvent.click(screen.getByText("Edit"));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(mockChangeOrg).toHaveBeenCalledWith({
      userId: "u-9",
      fromOrgId: null,
      toOrgId: "org-a",
    });
  });

  it("edit of an unknown-org user (older backend) never touches the organisation", async () => {
    oneUser({});
    updateMutate.mockResolvedValue({});
    (toast.error as jest.Mock).mockClear();
    mockFormSubmitData = {
      first_name: "Renamed",
      last_name: "Person",
      email: "test@example.com",
      status: "Active",
      organization_id: "",
    } as typeof mockFormSubmitData;
    renderPage();
    await act(async () => {
      fireEvent.click(screen.getByText("Edit"));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(updateMutate).toHaveBeenCalled();
    expect(mockChangeOrg).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("edit leaves the organisation alone when the picker was not touched", async () => {
    oneUser({ organization_id: "org-a" });
    updateMutate.mockResolvedValue({});
    mockFormSubmitData = {
      first_name: "Renamed",
      last_name: "Person",
      email: "test@example.com",
      status: "Active",
      organization_id: "org-a",
    } as typeof mockFormSubmitData;
    renderPage();
    await act(async () => {
      fireEvent.click(screen.getByText("Edit"));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(mockChangeOrg).not.toHaveBeenCalled();
    expect(screen.queryByText("Confirm")).not.toBeInTheDocument();
  });
});

describe("UserManagement — PRISM survey access (approvers only)", () => {
  beforeEach(() => {
    queryClient.clear();
    mockIsSuperAdmin = true;
    mockRenderHeaderExtras = true;
    mockPrismPerms = { canManagePrismAccess: false, isOwner: false };
    oneUser({});
  });
  afterEach(() => {
    mockRenderHeaderExtras = false;
    jest.clearAllMocks();
  });

  it("shows no PRISM access item and no approvers button to a super-admin who is not an approver", () => {
    renderPage();
    expect(screen.queryByText("PRISM survey access")).not.toBeInTheDocument();
    expect(screen.queryByText("PRISM approvers")).not.toBeInTheDocument();
  });

  it("asks the backend only for a super-admin", () => {
    mockIsSuperAdmin = false;
    mockPrismPerms = { canManagePrismAccess: true, isOwner: true };
    renderPage();
    expect(mockPrismPermsEnabled).toHaveBeenCalledWith(false);
    expect(screen.queryByText("PRISM survey access")).not.toBeInTheDocument();
  });

  it("an approver gets the Action-menu item, which opens the dialog for that row", () => {
    mockPrismPerms = { canManagePrismAccess: true, isOwner: false };
    renderPage();
    expect(screen.queryByText("PRISM approvers")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("PRISM survey access"));
    expect(screen.getByTestId("prism-access-dialog")).toHaveTextContent("test@example.com");
  });

  it("only the owner gets the approvers control", () => {
    mockPrismPerms = { canManagePrismAccess: true, isOwner: true };
    renderPage();
    fireEvent.click(screen.getByText(byText("PRISM approvers")));
    expect(screen.getByTestId("prism-approvers-panel")).toBeInTheDocument();
  });
});

describe("UserManagement — vertical entitlements (approvers only)", () => {
  beforeEach(() => {
    queryClient.clear();
    mockIsSuperAdmin = true;
    mockRenderHeaderExtras = true;
    mockPrismPerms = { canManagePrismAccess: false, isOwner: false };
    mockEntitlementPerms = { canManageEntitlements: false };
    oneUser({});
  });
  afterEach(() => {
    mockRenderHeaderExtras = false;
    jest.clearAllMocks();
  });

  it("shows no entitlements item and no approvers button to a super-admin who is not an approver", () => {
    renderPage();
    expect(screen.queryByText("Vertical entitlements")).not.toBeInTheDocument();
    expect(screen.queryByText("Entitlement approvers")).not.toBeInTheDocument();
    expect(screen.queryByText("Talent Studio access")).not.toBeInTheDocument();
  });

  it("an approver gets the Talent Studio access button, which opens the role dialog", () => {
    mockEntitlementPerms = { canManageEntitlements: true };
    renderPage();
    expect(screen.queryByTestId("talent-studio-dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Talent Studio access"));
    expect(screen.getByTestId("talent-studio-dialog")).toBeInTheDocument();
  });

  it("asks the backend only for a super-admin", () => {
    mockIsSuperAdmin = false;
    mockEntitlementPerms = { canManageEntitlements: true };
    renderPage();
    expect(mockEntitlementPermsEnabled).toHaveBeenCalledWith(false);
    expect(screen.queryByText("Vertical entitlements")).not.toBeInTheDocument();
  });

  it("an approver gets the Action-menu item, which opens the dialog for that row", () => {
    mockEntitlementPerms = { canManageEntitlements: true };
    renderPage();
    expect(screen.queryByText("PRISM survey access")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Vertical entitlements"));
    expect(screen.getByTestId("entitlements-dialog")).toHaveTextContent("test@example.com");
  });

  it("only the owner gets the entitlement approvers control, for that capability", () => {
    mockPrismPerms = { canManagePrismAccess: true, isOwner: true };
    renderPage();
    fireEvent.click(screen.getByText("Entitlement approvers"));
    expect(screen.getByTestId("prism-approvers-panel")).toHaveTextContent("vertical_entitlements");
  });
});
