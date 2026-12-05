/**
 * SupportAgentLauncher tests.
 *
 * The launcher exists because per-page triggers are unreliable in this app —
 * most user pages have a V2 variant that is the DEFAULT, so a button added to
 * the classic page never renders for real users. These tests pin the two
 * properties that make the global approach work: it is always present, and it
 * yields the corner to the popup.
 */
import { render, screen, fireEvent } from "@testing-library/react";

import SupportAgentLauncher from "../SupportAgentLauncher";
import { SupportAgentContext } from "@/context/support-agent-context";

function renderWith(isOpen: boolean, open = jest.fn()) {
  render(
    <SupportAgentContext.Provider
      value={{ isOpen, open, close: jest.fn(), toggle: jest.fn() }}
    >
      <SupportAgentLauncher />
    </SupportAgentContext.Provider>,
  );
  return open;
}

describe("SupportAgentLauncher", () => {
  it("renders when the popup is closed", () => {
    renderWith(false);
    expect(screen.getByTestId("support-agent-launcher")).toBeInTheDocument();
  });

  it("opens the assistant on click", () => {
    const open = renderWith(false);
    fireEvent.click(screen.getByTestId("support-agent-launcher"));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("hides while the popup is open, so the two never overlap", () => {
    renderWith(true);
    expect(screen.queryByTestId("support-agent-launcher")).not.toBeInTheDocument();
  });

  it("is reachable by its accessible name", () => {
    renderWith(false);
    expect(screen.getByRole("button", { name: /help & support/i })).toBeInTheDocument();
  });

  it("carries the universal information glyph", () => {
    // The ONLY assertion guarding the 2026-09-04 glyph swap. Every other test
    // in this file goes through the test id or the aria-label, both of which
    // survive any icon change — so without this, reverting to LifeBuoy leaves
    // the suite fully green. lucide stamps the icon name into the SVG class,
    // which is the one thing that differs between two icons of equal size.
    renderWith(false);
    const svg = screen.getByTestId("support-agent-launcher").querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("class")).toContain("lucide-info");
  });

  it("does not sit on top of AlexFloating's corner", () => {
    renderWith(false);
    // AlexFloating owns bottom-6 right-6; the launcher must be offset left.
    const cls = screen.getByTestId("support-agent-launcher").className;
    expect(cls).toContain("right-24");
    expect(cls).not.toContain("right-6");
  });
});

describe("SupportAgentLauncher — header variant (HELP-1)", () => {
  function renderHeader(isOpen: boolean, toggle = jest.fn()) {
    render(
      <SupportAgentContext.Provider
        value={{ isOpen, open: jest.fn(), close: jest.fn(), toggle }}
      >
        <SupportAgentLauncher variant="header" />
      </SupportAgentContext.Provider>,
    );
    return toggle;
  }

  it("sits in the header flow, not fixed to a corner", () => {
    renderHeader(false);
    const cls = screen.getByTestId("support-agent-launcher").className;
    expect(cls).not.toContain("fixed");
    expect(cls).not.toContain("bottom-6");
  });

  it("matches the notification bell's hit area", () => {
    renderHeader(false);
    expect(screen.getByTestId("support-agent-launcher")).toHaveClass("h-11", "w-11", "md:h-9", "md:w-9");
  });

  it("stays visible while the popup is open and reports it", () => {
    renderHeader(true);
    const btn = screen.getByTestId("support-agent-launcher");
    expect(btn).toHaveAttribute("aria-expanded", "true");
  });

  it("toggles the assistant on click", () => {
    const toggle = renderHeader(false);
    fireEvent.click(screen.getByRole("button", { name: /help & support/i }));
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it("keeps the blue information glyph", () => {
    renderHeader(false);
    const btn = screen.getByTestId("support-agent-launcher");
    expect(btn.querySelector("svg")?.getAttribute("class")).toContain("lucide-info");
    expect(btn.querySelector(".bg-blue-600")).not.toBeNull();
  });
});
