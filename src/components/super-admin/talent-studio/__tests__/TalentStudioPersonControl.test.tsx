import { fireEvent, render, screen } from "@testing-library/react";
import TalentStudioPersonControl from "../TalentStudioPersonControl";
import type { TalentStudioPerson } from "@/types/super-admin/talent-studio";

const mutate = jest.fn();
let query: Record<string, unknown> = {};

jest.mock("@/hooks/super-admin/talent-studio/useTalentStudioAdmin", () => ({
  useTalentStudioPerson: () => query,
  useSetTalentStudioPerson: () => ({ mutate, isPending: false }),
  talentStudioErrorMessage: (_e: unknown, f: string) => f,
}));

function person(extra: Partial<TalentStudioPerson> = {}): TalentStudioPerson {
  return {
    user_id: "u1",
    email: "pat@example.com",
    switch: "job_fit_v2",
    label: "Talent Studio",
    override: "default",
    follows: { tier: false, org: false, role: true },
    effective: true,
    history: [],
    ...extra,
  };
}

const renderIt = () => render(<TalentStudioPersonControl userId="u1" enabled />);
const checked = (state: string) =>
  screen.getByTestId(`talent-studio-person-${state}`).getAttribute("aria-checked");

describe("TalentStudioPersonControl", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows loading, then a failure that is not 'Off', with a retry", () => {
    query = { isLoading: true };
    const { rerender } = renderIt();
    expect(screen.getByText(/Loading Talent Studio access/)).toBeInTheDocument();
    const refetch = jest.fn();
    query = { isError: true, error: new Error("x"), refetch };
    rerender(<TalentStudioPersonControl userId="u1" enabled />);
    expect(screen.getByRole("alert")).toHaveTextContent("not the same as it being off");
    expect(screen.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(screen.getByText("Try again"));
    expect(refetch).toHaveBeenCalled();
  });

  it("Default: marks Default, and says they follow their role", () => {
    query = { data: person() };
    renderIt();
    expect(checked("default")).toBe("true");
    expect(checked("on")).toBe("false");
    expect(checked("off")).toBe("false");
    expect(screen.getByTestId("talent-studio-person-effective")).toHaveTextContent(
      "They have Talent Studio — following their role.",
    );
  });

  it("Default with nothing switching it on says so", () => {
    query = { data: person({ effective: false, follows: { tier: false, org: false, role: false } }) };
    renderIt();
    expect(screen.getByTestId("talent-studio-person-effective")).toHaveTextContent(
      "They do not have Talent Studio — nothing switches it on for them.",
    );
  });

  it("On: marks On and says it was set for them individually", () => {
    query = { data: person({ override: "on", effective: true, follows: { tier: false, org: false, role: false } }) };
    renderIt();
    expect(checked("on")).toBe("true");
    expect(screen.getByTestId("talent-studio-person-effective")).toHaveTextContent("switched on for them individually");
    expect(screen.queryByTestId("talent-studio-person-blocked")).toBeNull();
  });

  it("Off: marks Off, says what they would otherwise follow", () => {
    query = { data: person({ override: "off", effective: false, follows: { tier: true, org: true, role: true } }) };
    renderIt();
    expect(checked("off")).toBe("true");
    expect(screen.getByTestId("talent-studio-person-effective")).toHaveTextContent(
      "They do not have Talent Studio — switched off for them individually.",
    );
    expect(screen.getByTestId("talent-studio-person-blocked")).toHaveTextContent(
      "the platform-wide setting, their organisation, their role",
    );
  });

  it("clicking another state sends exactly that state; clicking the current one sends nothing", () => {
    query = { data: person() };
    renderIt();
    fireEvent.click(screen.getByTestId("talent-studio-person-default"));
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("talent-studio-person-off"));
    expect(mutate).toHaveBeenCalledWith({ userId: "u1", state: "off" });
    fireEvent.click(screen.getByTestId("talent-studio-person-on"));
    expect(mutate).toHaveBeenLastCalledWith({ userId: "u1", state: "on" });
  });
});
