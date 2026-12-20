/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddOnePerson } from "../AddOnePerson";

const mutate = jest.fn();
let hookState: { isPending: boolean; error: unknown } = { isPending: false, error: null };

jest.mock("@/hooks/manager/useInviteOnePerson", () => ({
  useInviteOnePerson: () => ({ mutate, ...hookState }),
  inviteErrorMessage: (e: { response?: { data?: { detail?: string } }; message: string }) =>
    e.response?.data?.detail || e.message,
}));

async function fill(first = "Ada", last = "Lovelace", email = "ada@example.com") {
  const user = userEvent.setup();
  if (first) await user.type(screen.getByLabelText("First name"), first);
  if (last) await user.type(screen.getByLabelText("Last name"), last);
  if (email) await user.type(screen.getByLabelText("Email"), email);
  await user.click(screen.getByRole("button", { name: /send invitation/i }));
}

describe("AddOnePerson", () => {
  beforeEach(() => {
    mutate.mockReset();
    hookState = { isPending: false, error: null };
  });

  it("has no role or organisation field — the server forces both", () => {
    render(<AddOnePerson managerEmail="boss@example.com" />);
    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/organi[sz]ation/i)).not.toBeInTheDocument();
  });

  it("sends role user and the manager's own email as the reporting line", async () => {
    render(<AddOnePerson managerEmail="boss@example.com" />);
    await fill();
    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
    expect(mutate.mock.calls[0][0]).toEqual({
      first_name: "Ada",
      last_name: "Lovelace",
      email: "ada@example.com",
      role: "user",
      manager_email: "boss@example.com",
    });
  });

  it("does not send when a field is missing or the email is malformed", async () => {
    render(<AddOnePerson />);
    await fill("", "Lovelace", "not-an-email");
    expect(await screen.findByText("First name is required")).toBeInTheDocument();
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("shows the server's own refusal, not a generic failure", () => {
    hookState = {
      isPending: false,
      error: { message: "Request failed", response: { data: { detail: "Role 'manager' is not permitted to invite users" } } },
    };
    render(<AddOnePerson />);
    expect(screen.getByRole("alert")).toHaveTextContent("Role 'manager' is not permitted to invite users");
  });

  it("disables the button while a send is in flight", () => {
    hookState = { isPending: true, error: null };
    render(<AddOnePerson />);
    expect(screen.getByRole("button", { name: /sending/i })).toBeDisabled();
  });
});
