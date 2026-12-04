import { fireEvent, render, screen } from "@testing-library/react";
import TalentStudioAccessDialog from "../TalentStudioAccessDialog";
import type { TalentStudioState } from "@/types/super-admin/talent-studio";

const mutate = jest.fn();
let query: Record<string, unknown> = {};
let pendingMutation = false;

jest.mock("@/hooks/super-admin/talent-studio/useTalentStudioAdmin", () => ({
  useTalentStudioState: () => query,
  useSetTalentStudioRole: () => ({ mutate, isPending: pendingMutation }),
  talentStudioErrorMessage: (_e: unknown, f: string) => f,
}));

function state(extra: Partial<TalentStudioState> = {}): TalentStudioState {
  return {
    switch: "job_fit_v2",
    label: "Talent Studio",
    tier_wide: false,
    tier_wide_row_exists: false,
    orgs: ["o1", "o2"],
    roles: [
      { role: "manager", enabled: true },
      { role: "practitioner", enabled: false },
    ],
    listed_roles: ["manager"],
    person_overrides: { on: 1, off: 2 },
    history: [],
    ...extra,
  };
}

const renderIt = () => render(<TalentStudioAccessDialog open onOpenChange={jest.fn()} />);

describe("TalentStudioAccessDialog", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pendingMutation = false;
  });

  it("shows loading, then a failure that says it is not the same as off, with a retry", () => {
    query = { isLoading: true };
    const { rerender } = renderIt();
    expect(screen.getByText(/Loading Talent Studio access/)).toBeInTheDocument();
    const refetch = jest.fn();
    query = { isError: true, error: new Error("x"), refetch };
    rerender(<TalentStudioAccessDialog open onOpenChange={jest.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("not the same as it being off");
    expect(screen.queryByTestId("talent-studio-roles")).toBeNull();
    fireEvent.click(screen.getByText("Try again"));
    expect(refetch).toHaveBeenCalled();
  });

  it("lists every role with its own On / Off text", () => {
    query = { data: state() };
    renderIt();
    expect(screen.getByTestId("talent-studio-role-state-manager")).toHaveTextContent("On");
    expect(screen.getByTestId("talent-studio-role-state-practitioner")).toHaveTextContent("Off");
  });

  it("asks before changing a role, then sends exactly that role and value", () => {
    query = { data: state() };
    renderIt();
    fireEvent.click(screen.getByTestId("talent-studio-role-practitioner"));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByText(/Turn Talent Studio on for everyone with the practitioner role/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("talent-studio-role-confirm-practitioner"));
    expect(mutate.mock.calls[0][0]).toEqual({ role: "practitioner", enabled: true });
  });

  it("turning a role off asks the same way, and cancel changes nothing", () => {
    query = { data: state() };
    renderIt();
    fireEvent.click(screen.getByTestId("talent-studio-role-manager"));
    expect(screen.getByText(/Turn Talent Studio off for everyone with the manager role/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.queryByTestId("talent-studio-role-confirm-manager")).toBeNull();
  });

  it("warns when it is on platform-wide, and counts the other ways to have it", () => {
    query = { data: state({ tier_wide: true }) };
    renderIt();
    expect(screen.getByTestId("talent-studio-tier-wide")).toBeInTheDocument();
    expect(screen.getByTestId("talent-studio-also")).toHaveTextContent(
      "it is on platform-wide; 2 organisations switched on separately; 1 person switched on and 2 people switched off individually",
    );
  });

  it("does not show the platform-wide warning when it is not on platform-wide", () => {
    query = { data: state({ orgs: ["o1"] }) };
    renderIt();
    expect(screen.queryByTestId("talent-studio-tier-wide")).toBeNull();
    expect(screen.getByTestId("talent-studio-also")).toHaveTextContent("1 organisation switched on separately");
  });

  it("labels the history by what happened, and names an unknown action as it is", () => {
    query = {
      data: state({
        history: [
          { id: "1", action: "talent_studio_role_on", role: "manager", actor_email: "a@example.com", at: "t1", detail: {} },
          { id: "2", action: "talent_studio_role_off", role: "practitioner", actor_email: "a@example.com", at: "t2", detail: {} },
          { id: "3", action: "something_new", role: "user", actor_email: "a@example.com", at: "t3", detail: {} },
        ],
      }),
    };
    renderIt();
    expect(screen.getByText(/Talent Studio turned on for manager by a@example.com/)).toBeInTheDocument();
    expect(screen.getByText(/Talent Studio turned off for practitioner by a@example.com/)).toBeInTheDocument();
    expect(screen.getByText(/Talent Studio something_new for user/)).toBeInTheDocument();
  });

  it("disables the switches while a change is in flight", () => {
    pendingMutation = true;
    query = { data: state() };
    renderIt();
    expect(screen.getByTestId("talent-studio-role-manager")).toBeDisabled();
  });
});
