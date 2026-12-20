import { fireEvent, render, screen } from "@testing-library/react";
import OrgPrismAccessDialog from "../OrgPrismAccessDialog";

const mutate = jest.fn();
let query: Record<string, unknown> = {};
let pending = false;
const orgQueryArgs = jest.fn();

jest.mock("@/hooks/super-admin/prism-access/usePrismAccessAdmin", () => ({
  useOrgPrismAccess: (id: string | null, enabled: boolean) => {
    orgQueryArgs(id, enabled);
    return query;
  },
  useSetOrgPrismAccess: () => ({ mutate, isPending: pending }),
  prismAccessErrorMessage: (_e: unknown, f: string) => f,
}));

const target = { id: "o1", name: "Example College" };
const open = (props: Partial<{ open: boolean; target: typeof target | null }> = {}) =>
  render(
    <OrgPrismAccessDialog
      open={props.open ?? true}
      onOpenChange={() => {}}
      target={props.target === undefined ? target : props.target}
    />,
  );

describe("OrgPrismAccessDialog", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    query = { data: { listed: false, tier: false } };
    pending = false;
  });

  it("reads nothing while closed or with no organisation", () => {
    open({ open: false });
    expect(orgQueryArgs).toHaveBeenLastCalledWith("o1", false);
    open({ target: null });
    expect(orgQueryArgs).toHaveBeenLastCalledWith(null, false);
  });

  it("names the organisation and says it is not authorised", () => {
    open();
    expect(screen.getByTestId("org-prism-access-summary")).toHaveTextContent(
      "Not authorised. Members of Example College need an individual approval",
    );
  });

  it("authorising takes a named confirmation and does not write on the first click", () => {
    open();
    fireEvent.click(screen.getByTestId("org-prism-access-authorise"));
    expect(mutate).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Every current and future member of Example College/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("org-prism-access-confirm"));
    expect(mutate).toHaveBeenCalledWith({ orgId: "o1", listed: true }, expect.any(Object));
  });

  it("cancel backs out without writing", () => {
    open();
    fireEvent.click(screen.getByTestId("org-prism-access-authorise"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByTestId("org-prism-access-authorise")).toBeInTheDocument();
  });

  it("when authorised it offers removal only, in one click, and says individuals stay", () => {
    query = { data: { listed: true, tier: false } };
    open();
    expect(screen.getByTestId("org-prism-access-summary")).toHaveTextContent("Authorised. Every member");
    expect(screen.queryByTestId("org-prism-access-authorise")).not.toBeInTheDocument();
    expect(screen.getByText(/does not revoke anyone approved individually/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("org-prism-access-remove"));
    expect(mutate).toHaveBeenCalledWith({ orgId: "o1", listed: false }, expect.any(Object));
  });

  it("notes a tier-wide switch", () => {
    query = { data: { listed: false, tier: true } };
    open();
    expect(screen.getByTestId("org-prism-access-tier")).toHaveTextContent("whole environment is switched on");
  });

  it("shows a failed read, offers retry, and offers no write", () => {
    const refetch = jest.fn();
    query = { isError: true, error: new Error("x"), refetch };
    open();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByTestId("org-prism-access-authorise")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("disables the write while one is in flight", () => {
    pending = true;
    query = { data: { listed: true, tier: false } };
    open();
    expect(screen.getByTestId("org-prism-access-remove")).toBeDisabled();
  });
});
