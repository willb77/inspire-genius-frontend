import { render, screen, waitFor, fireEvent } from "@testing-library/react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { BrowserRouter } from "react-router-dom";

import Settings from "../Settings";

import { useMe } from "@/hooks/user/useMe";

import { useChangePassword } from "@/hooks/user/useChangePassword";

import { useUpdateProfile } from "@/hooks/onboarding/useUpdateProfile";

import { useAuth } from "@/context/useAuth";

import { toast } from "sonner";

import { ROLES } from "@/constants/routes";



/* -------------------- MOCKS -------------------- */



// Prevent axios import.meta issues

jest.mock("@/lib/axios", () => ({

  __esModule: true,

  default: {

    get: jest.fn(),

    post: jest.fn(),

    put: jest.fn(),

    patch: jest.fn(),

    delete: jest.fn(),

  },

  attachInterceptors: jest.fn(),

}));

jest.mock("@/lib/agentApi", () => ({
  getApi: () => ({
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  }),
  agentApi: {
    get: jest.fn(),
    defaults: { headers: { common: {} } },
  },
}));



jest.mock("@/hooks/user/useMe");

jest.mock("@/hooks/user/useChangePassword");

jest.mock("@/hooks/onboarding/useUpdateProfile");

jest.mock("@/context/useAuth");

jest.mock("sonner");



jest.mock("@/components/shared/SearchBar", () => ({

  __esModule: true,

  default: () => <div data-testid="search-bar">SearchBar</div>,

}));



jest.mock("@/components/settings/AccountSettings", () => ({

  __esModule: true,

  default: (props: any) => (

    <div data-testid="account-settings">

      <button

        data-testid="change-password-btn"

        onClick={() =>

          props.onChangePassword({
            current_password: process.env.FAKE_TEST_CHANGE_PASSWORD_CURRENT_TINY as string,
            new_password: process.env.FAKE_TEST_CHANGE_PASSWORD_NEW_TINY as string,
            confirm_password: process.env.FAKE_TEST_CHANGE_PASSWORD_NEW_TINY as string,
          })

        }

      >

        Change Password

      </button>



      <button

        data-testid="edit-profile-btn"

        onClick={() =>

          props.onEditProfileSubmit({

            firstName: "John",

            lastName: "Doe",

            email: "john@example.com",

            dateOfBirth: "1990-01-01",

            additionalInfo: "Test info",

          })

        }

      >

        Edit Profile

      </button>



      <button data-testid="logout-btn" onClick={props.onLogout}>

        Logout

      </button>

    </div>

  ),

}));



/* D9: the code card is also gated on the server's Practitioner Programme
   switch. ON by default here; the dark test flips it. */
const mockProgrammeOn = jest.fn(() => true);
jest.mock("@/hooks/switches/usePractitionerProgrammeEnabled", () => ({
  usePractitionerProgrammeEnabled: () => mockProgrammeOn(),
}));

jest.mock("@/components/settings/PractitionerCodeCard", () => ({
  __esModule: true,
  default: () => <div data-testid="practitioner-code-card" />,
}));

jest.mock("@/components/settings/PractitionerInvitationsCard", () => ({
  __esModule: true,
  default: () => <div data-testid="practitioner-invitations-card" />,
}));

jest.mock("@/components/settings/MeetingLocationSettings", () => ({
  __esModule: true,
  default: () => <div data-testid="meeting-location-card" />,
}));

jest.mock("@/components/profile/ReadingLevelSlider", () => ({
  __esModule: true,
  ReadingLevelSlider: ({ layout }: { layout?: string }) => (
    <div data-testid="reading-level-slot" data-layout={layout} />
  ),
}));

jest.mock("@/components/settings/AgentEngineToggle", () => ({
  __esModule: true,
  default: () => <div data-testid="agent-engine-toggle" />,
}));

jest.mock("@/components/settings/NotificationSettings", () => ({

  __esModule: true,

  default: (props: any) => (

    <div data-testid="notification-settings">

      <input

        data-testid="push-notifications"

        type="checkbox"

        checked={props.pushNotifications}

        onChange={(e) => props.onPushNotificationsChange(e.target.checked)}

      />

    </div>

  ),

}));



/* -------------------- TYPED MOCKS -------------------- */



const mockUseMe = useMe as jest.MockedFunction<typeof useMe>;

const mockUseChangePassword =

  useChangePassword as jest.MockedFunction<typeof useChangePassword>;

const mockUseUpdateProfile =

  useUpdateProfile as jest.MockedFunction<typeof useUpdateProfile>;

const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

const mockToast = toast as jest.Mocked<typeof toast>;



/* -------------------- WRAPPER -------------------- */



const createWrapper = () => {

  const queryClient = new QueryClient({

    defaultOptions: {

      queries: { retry: false },

      mutations: { retry: false },

    },

  });



  return ({ children }: { children: React.ReactNode }) => (

    <QueryClientProvider client={queryClient}>

      <BrowserRouter>{children}</BrowserRouter>

    </QueryClientProvider>

  );

};



/* -------------------- TESTS -------------------- */



describe("Settings Component", () => {

  const mockMarkFullName = jest.fn();

  const mockChangePasswordMutate = jest.fn();

  const mockUpdateProfileMutate = jest.fn();



  beforeEach(() => {

    jest.clearAllMocks();

    window.confirm = jest.fn(() => true);

    window.alert = jest.fn();



    mockUseAuth.mockReturnValue({

      user: { role: ROLES.USER },

      markFullName: mockMarkFullName,

    } as any);



    mockUseMe.mockReturnValue({

      data: {

        data: {

          email: "test@example.com",

          first_name: "Test",

          last_name: "User",

          date_of_birth: "1990-01-01",

          additional_info: "Additional info",

          is_password_change_allowed: true,

          role: ROLES.USER,

        },

      },

      isPending: false,

    } as any);



    mockUseChangePassword.mockReturnValue({

      mutate: mockChangePasswordMutate,

      isPending: false,

    } as any);



    mockUseUpdateProfile.mockReturnValue({

      mutate: mockUpdateProfileMutate,

      isPending: false,

    } as any);



    mockToast.success = jest.fn();

    mockToast.error = jest.fn();

  });



  /* ---------- Rendering ---------- */



  it("renders all sections for USER role", () => {

    render(<Settings />, { wrapper: createWrapper() });



    expect(screen.getByTestId("account-settings")).toBeInTheDocument();

    // The old cosmetic "Push Notifications" card was removed (2026-09-01):
    // its Switch was hard-coded disabled and persisted nothing, and it
    // duplicated the title of the working <NotificationPreferences> card.
    expect(screen.queryByTestId("notification-settings")).not.toBeInTheDocument();

    expect(screen.getByText("Legal")).toBeInTheDocument();

    expect(screen.getByText("Terms of Use")).toBeInTheDocument();

    expect(screen.getByText("Privacy Policy")).toBeInTheDocument();

  });



  it("hides notification and legal sections for ADMIN", () => {

    mockUseAuth.mockReturnValue({

      user: { role: "ADMIN" },

      markFullName: mockMarkFullName,

    } as any);



    render(<Settings />, { wrapper: createWrapper() });



    expect(screen.getByTestId("account-settings")).toBeInTheDocument();

    expect(screen.queryByTestId("notification-settings")).not.toBeInTheDocument();

    expect(screen.queryByText("Legal")).not.toBeInTheDocument();

  });



  /* ---------- Change Password ---------- */



  it("handles successful password change", async () => {

    mockChangePasswordMutate.mockImplementation((_, options) => {

      options?.onSuccess?.({ message: "Password changed successfully" } as any);

    });



    render(<Settings />, { wrapper: createWrapper() });



    fireEvent.click(screen.getByTestId("change-password-btn"));



    await waitFor(() => {

      expect(mockToast.success).toHaveBeenCalledWith(

        "Password changed successfully"

      );

    });

  });



  it("shows error message on password change failure", async () => {

    mockChangePasswordMutate.mockImplementation((_, options) => {

      options?.onError?.({

        response: { data: { message: "Invalid current password" } },

      } as any);

    });



    render(<Settings />, { wrapper: createWrapper() });



    fireEvent.click(screen.getByTestId("change-password-btn"));



    await waitFor(() => {

      expect(mockToast.error).toHaveBeenCalledWith(

        "Invalid current password"

      );

    });

  });



  /* ---------- Edit Profile ---------- */



  it("updates profile successfully", async () => {

    mockUpdateProfileMutate.mockImplementation((_, options) => {

      options?.onSuccess?.({ message: "Profile updated successfully" } as any);

    });



    render(<Settings />, { wrapper: createWrapper() });



    fireEvent.click(screen.getByTestId("edit-profile-btn"));



    await waitFor(() => {

      expect(mockToast.success).toHaveBeenCalledWith(

        "Profile updated successfully"

      );

      expect(mockMarkFullName).toHaveBeenCalledWith("John Doe");

    });

  });



  it("shows error on profile update failure", async () => {

    mockUpdateProfileMutate.mockImplementation((_, options) => {

      options?.onError?.({

        response: { data: { message: "Validation error" } },

      } as any);

    });



    render(<Settings />, { wrapper: createWrapper() });



    fireEvent.click(screen.getByTestId("edit-profile-btn"));



    await waitFor(() => {

      expect(mockToast.error).toHaveBeenCalledWith("Validation error");

    });

  });



  /* ---------- Logout ---------- */



  it("logs out after confirmation", () => {

    render(<Settings />, { wrapper: createWrapper() });



    fireEvent.click(screen.getByTestId("logout-btn"));



    expect(window.confirm).toHaveBeenCalled();

    expect(window.alert).toHaveBeenCalledWith("Logged out successfully!");

  });



  it("does not logout if confirmation is cancelled", () => {

    (window.confirm as jest.Mock).mockReturnValue(false);



    render(<Settings />, { wrapper: createWrapper() });



    fireEvent.click(screen.getByTestId("logout-btn"));



    expect(window.alert).not.toHaveBeenCalled();

  });



  /* ---------- Notification Settings ---------- */



  it("no longer renders the disabled duplicate push-notifications card", () => {
    render(<Settings />, { wrapper: createWrapper() });

    // Settings used to show TWO cards titled "Push Notifications": this one,
    // whose Switch was `disabled={true}` and backed by state nothing read,
    // and the real <NotificationPreferences>. Only the working one remains,
    // so there must be exactly one such heading and no dead checkbox.
    expect(screen.queryByTestId("push-notifications")).not.toBeInTheDocument();
    expect(screen.queryByTestId("notification-settings")).not.toBeInTheDocument();
  });




  /* ---------- Agent Engine Routing surface gate ---------- */

  it("hides Agent Engine Routing from a super-admin on a NON-admin surface", () => {
    // The gate used to be role-only, so a super-admin saw this operator
    // diagnostic on /settings, /manager/settings and every other role page —
    // all six mount this same component. Same privileged user, ordinary
    // surface: the tile must not appear.
    mockUseAuth.mockReturnValue({
      user: { role: ROLES.SUPER_ADMIN },
      markFullName: mockMarkFullName,
    } as any);

    render(<Settings />, { wrapper: createWrapper() });

    expect(screen.queryByTestId("agent-engine-toggle")).not.toBeInTheDocument();
  });

  it("shows Agent Engine Routing to a super-admin on the Administration surface", () => {
    mockUseAuth.mockReturnValue({
      user: { role: ROLES.SUPER_ADMIN },
      markFullName: mockMarkFullName,
    } as any);

    render(<Settings surface="administration" />, { wrapper: createWrapper() });

    expect(screen.getByTestId("agent-engine-toggle")).toBeInTheDocument();
  });

  it("never shows Agent Engine Routing to a non-super-admin, even on the admin surface", () => {
    // Belt and braces: the surface prop must not become a way around the
    // role check for anyone who reaches that route.
    mockUseAuth.mockReturnValue({
      user: { role: ROLES.MANAGER },
      markFullName: mockMarkFullName,
    } as any);

    render(<Settings surface="administration" />, { wrapper: createWrapper() });

    expect(screen.queryByTestId("agent-engine-toggle")).not.toBeInTheDocument();
  });

  /* ---------- Legal Links ---------- */



  // PC-1c: clients hold the user role; the practitioner-code card is theirs.
  it("shows the practitioner-code card to the user role only", () => {
    const { unmount } = render(<Settings />, { wrapper: createWrapper() });
    expect(screen.getByTestId("practitioner-code-card")).toBeInTheDocument();
    unmount();
    for (const role of [ROLES.PRACTITIONER, ROLES.MANAGER, ROLES.SUPER_ADMIN]) {
      mockUseAuth.mockReturnValue({ user: { role }, markFullName: mockMarkFullName } as unknown as ReturnType<typeof useAuth>);
      const r = render(<Settings />, { wrapper: createWrapper() });
      expect(screen.queryByTestId("practitioner-code-card")).not.toBeInTheDocument();
      r.unmount();
    }
  });

  // Personal Data card: the user role always had it; super-admin was added
  // (owner request, 2026-12-31) with View / Replace Resume. Nobody else.
  it("shows the Personal Data card to user, super-admin, manager and practitioner only, with the résumé manager for all but the user role", () => {
    const visibleTo: string[] = [ROLES.USER, ROLES.SUPER_ADMIN, ROLES.MANAGER, ROLES.PRACTITIONER];
    for (const role of [...visibleTo, ROLES.COMPANY_ADMIN, ROLES.DISTRIBUTOR]) {
      mockUseAuth.mockReturnValue({ user: { role }, markFullName: mockMarkFullName } as unknown as ReturnType<typeof useAuth>);
      const r = render(<Settings />, { wrapper: createWrapper() });
      const card = screen.queryByTestId("personal-data-settings");
      if (visibleTo.includes(role)) expect(card).toBeInTheDocument();
      else expect(card).not.toBeInTheDocument();
      // The résumé manager (View / Replace Resume) is for super-admin, manager
      // and practitioner; the user role keeps the plain upload row it always had.
      if (visibleTo.includes(role) && role !== ROLES.USER) expect(screen.getByTestId("pds-resume-manager")).toBeInTheDocument();
      else expect(screen.queryByTestId("pds-resume-manager")).not.toBeInTheDocument();
      r.unmount();
    }
  });

  // STUDIO-ACT P4: the emailed-invitation accept step has the code card's audience and switch.
  it("mounts the practitioner-invitations card for the user role only, and only with the programme on", () => {
    const { unmount } = render(<Settings />, { wrapper: createWrapper() });
    expect(screen.getByTestId("practitioner-invitations-card")).toBeInTheDocument();
    unmount();
    for (const role of [ROLES.PRACTITIONER, ROLES.MANAGER, ROLES.SUPER_ADMIN]) {
      mockUseAuth.mockReturnValue({ user: { role }, markFullName: mockMarkFullName } as unknown as ReturnType<typeof useAuth>);
      const r = render(<Settings />, { wrapper: createWrapper() });
      expect(screen.queryByTestId("practitioner-invitations-card")).not.toBeInTheDocument();
      r.unmount();
    }
    mockUseAuth.mockReturnValue({ user: { role: ROLES.USER }, markFullName: mockMarkFullName } as unknown as ReturnType<typeof useAuth>);
    mockProgrammeOn.mockReturnValue(false);
    try {
      render(<Settings />, { wrapper: createWrapper() });
      expect(screen.queryByTestId("practitioner-invitations-card")).not.toBeInTheDocument();
    } finally {
      mockProgrammeOn.mockReturnValue(true);
    }
  });

  // TDS A1: every role records its own prior assessments.
  it("shows the Other Assessments card to all six roles", () => {
    const roles = [ROLES.USER, ROLES.MANAGER, ROLES.COMPANY_ADMIN, ROLES.PRACTITIONER, ROLES.DISTRIBUTOR, ROLES.SUPER_ADMIN];
    for (const role of roles) {
      mockUseAuth.mockReturnValue({ user: { role }, markFullName: mockMarkFullName } as unknown as ReturnType<typeof useAuth>);
      const r = render(<Settings />, { wrapper: createWrapper() });
      expect(screen.getByTestId("assessments-settings")).toBeInTheDocument();
      r.unmount();
    }
  });

  // MSCH-2: the default meeting location is for the roles the team scheduler admits.
  it("shows the meeting-location card to manager, company-admin and super-admin only", () => {
    const visibleTo: string[] = [ROLES.MANAGER, ROLES.COMPANY_ADMIN, ROLES.SUPER_ADMIN];
    for (const role of [...visibleTo, ROLES.USER, ROLES.PRACTITIONER, ROLES.DISTRIBUTOR]) {
      mockUseAuth.mockReturnValue({ user: { role }, markFullName: mockMarkFullName } as unknown as ReturnType<typeof useAuth>);
      const r = render(<Settings />, { wrapper: createWrapper() });
      const card = screen.queryByTestId("meeting-location-card");
      if (visibleTo.includes(role)) expect(card).toBeInTheDocument();
      else expect(card).not.toBeInTheDocument();
      r.unmount();
    }
  });

  // D-15 Q2: reading level on the user Settings surface (user + super-admin),
  // never the Administration surface. The card itself hides unless enabled.
  it("mounts the reading-level card for user and super-admin on the role surface only", () => {
    const visibleTo: string[] = [ROLES.USER, ROLES.SUPER_ADMIN];
    for (const role of [...visibleTo, ROLES.MANAGER, ROLES.COMPANY_ADMIN, ROLES.PRACTITIONER, ROLES.DISTRIBUTOR]) {
      mockUseAuth.mockReturnValue({ user: { role }, markFullName: mockMarkFullName } as unknown as ReturnType<typeof useAuth>);
      const r = render(<Settings />, { wrapper: createWrapper() });
      const slot = screen.queryByTestId("reading-level-slot");
      if (visibleTo.includes(role)) expect(slot).toHaveAttribute("data-layout", "card");
      else expect(slot).not.toBeInTheDocument();
      r.unmount();
    }
    mockUseAuth.mockReturnValue({ user: { role: ROLES.SUPER_ADMIN }, markFullName: mockMarkFullName } as unknown as ReturnType<typeof useAuth>);
    render(<Settings surface="administration" />, { wrapper: createWrapper() });
    expect(screen.queryByTestId("reading-level-slot")).not.toBeInTheDocument();
  });

  it("hides the practitioner-code card while the programme is switched off", () => {
    mockProgrammeOn.mockReturnValue(false);
    try {
      render(<Settings />, { wrapper: createWrapper() });
      expect(screen.queryByTestId("practitioner-code-card")).not.toBeInTheDocument();
    } finally {
      mockProgrammeOn.mockReturnValue(true);
    }
  });

  it("renders legal links correctly", () => {

    render(<Settings />, { wrapper: createWrapper() });



    expect(screen.getByText("Terms of Use")).toHaveAttribute("href", "/terms");

    expect(screen.getByText("Privacy Policy")).toHaveAttribute(

      "href",

      "/privacy"

    );

  });

  /* ---------- V2 surface ---------- */

  it("renders the V2 cream frame + eyebrow header when variant=v2", () => {
    const { container } = render(<Settings variant="v2" />, {
      wrapper: createWrapper(),
    });
    // V2-only eyebrow/serif header — absent in classic.
    expect(screen.getByTestId("settings-v2-header")).toBeInTheDocument();
    // The cream V2Panel page frame carries the bg-panel token.
    expect(container.querySelector(".bg-panel")).toBeInTheDocument();
    // Shared child cards + logic are unchanged in V2.
    expect(screen.getByTestId("account-settings")).toBeInTheDocument();
    // The old cosmetic "Push Notifications" card was removed (2026-09-01):
    // its Switch was hard-coded disabled and persisted nothing, and it
    // duplicated the title of the working <NotificationPreferences> card.
    expect(screen.queryByTestId("notification-settings")).not.toBeInTheDocument();
    expect(screen.getByText("Legal")).toBeInTheDocument();
    expect(screen.getByText("Terms of Use")).toHaveAttribute("href", "/terms");
  });

  it("classic variant has no V2 header or cream frame", () => {
    const { container } = render(<Settings variant="classic" />, {
      wrapper: createWrapper(),
    });
    expect(screen.queryByTestId("settings-v2-header")).not.toBeInTheDocument();
    expect(container.querySelector(".bg-panel")).toBeNull();
    // Classic still renders all the shared sections.
    expect(screen.getByTestId("account-settings")).toBeInTheDocument();
  });

});

