/**
 * @jest-environment jsdom
 */

/* ---- Module mocks (before imports) ---- */

const mockSetUIFlag = jest.fn();
const mockGetUIFlag = jest.fn(() => true);
// Saved group state: an in-memory stand-in for the `ui_nav_sections_open` map.
let mockSectionMap: Record<string, boolean> = {};
const mockSetSection = jest.fn((_k: string, name: string, v: boolean) => {
  mockSectionMap = { ...mockSectionMap, [name]: v };
});
jest.mock("@/lib/storage", () => ({
  setUIFlag: (k: string, v: boolean) => mockSetUIFlag(k, v),
  getUIFlag: () => mockGetUIFlag(),
  getUIFlagMap: () => mockSectionMap,
  setUIFlagMapEntry: (k: string, name: string, v: boolean) => mockSetSection(k, name, v),
}));

const mockNavigate = jest.fn();
let mockPathname = "/home";
jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: mockPathname }),
}));

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ logout: jest.fn(), user: { id: "u1", role: "user" } }),
}));
jest.mock("@/hooks/useNotificationInbox", () => ({ useNotificationToasts: jest.fn() }));
jest.mock("@/components/shared/UserTopHeader", () => ({
  __esModule: true,
  default: () => <div data-testid="top-header" />,
}));
jest.mock("@/components/shared/VoiceDeskWidget", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/shared/BroadcastAlertBanner", () => ({
  BroadcastAlertBanner: () => null,
}));
jest.mock("@/components/shared/ConfirmDialog", () => ({
  __esModule: true,
  default: ({ trigger }: { trigger: React.ReactNode }) => <>{trigger}</>,
}));

/* ---- Imports (after mocks) ---- */

// shadcn's `useIsMobile` reads matchMedia, which jsdom does not implement.
// Report desktop so the sidebar renders its inline (non-Sheet) form.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }),
});

import { render, screen, fireEvent } from "@testing-library/react";
import { Home, Wallet } from "lucide-react";
import SidebarScaffold from "../SidebarScaffold";

const ITEMS = [
  { to: "/home", icon: Home, label: "Home" },
  { to: "/vertical/grant/dashboard", icon: Wallet, label: "Financial Aid", disabled: true },
];

function renderScaffold(props: Partial<React.ComponentProps<typeof SidebarScaffold>> = {}) {
  return render(
    <SidebarScaffold navItems={ITEMS} {...props}>
      <div data-testid="child" />
    </SidebarScaffold>,
  );
}

describe("SidebarScaffold — disabled (unentitled) nav items", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUIFlag.mockReturnValue(true);
  });

  it("lists an unentitled vertical rather than hiding it", () => {
    renderScaffold();
    expect(screen.getByText("Financial Aid")).toBeInTheDocument();
  });

  it("marks it disabled for assistive tech", () => {
    renderScaffold();
    const locked = screen.getByRole("button", { name: "Financial Aid" });
    expect(locked).toBeDisabled();
  });

  it("does NOT navigate when a locked item is clicked", () => {
    renderScaffold();
    fireEvent.click(screen.getByRole("button", { name: "Financial Aid" }));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("still navigates for an entitled item", () => {
    renderScaffold();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(mockNavigate).toHaveBeenCalledWith("/home", undefined);
  });
});

describe("SidebarScaffold — activePrefix", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUIFlag.mockReturnValue(true);
    mockPathname = "/vertical/grant/loans";
  });
  afterEach(() => {
    mockPathname = "/home";
  });

  it("marks an item active for a deeper route under its prefix", () => {
    // Location is /vertical/grant/loans (see the react-router mock); the entry
    // links to the vertical's HOME page, so an exact match would miss.
    renderScaffold({
      navItems: [
        {
          to: "/vertical/grant/dashboard",
          icon: Wallet,
          label: "GRANT",
          activePrefix: "/vertical/grant",
        },
      ],
    });
    expect(screen.getByRole("button", { name: "GRANT" })).toHaveAttribute(
      "data-active",
      "true",
    );
  });

  it("leaves an unrelated prefix inactive", () => {
    renderScaffold({
      navItems: [
        {
          to: "/vertical/lumen/dashboard",
          icon: Wallet,
          label: "Lumen",
          activePrefix: "/vertical/lumen",
        },
      ],
    });
    expect(screen.getByRole("button", { name: "Lumen" })).not.toHaveAttribute(
      "data-active",
      "true",
    );
  });
});

describe("SidebarScaffold — collapseOnMount", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUIFlag.mockReturnValue(true);
  });

  it("does NOT persist the forced-collapsed state", () => {
    // The trap this guards: persisting the forced collapse would leave every
    // OTHER page collapsed too, silently overwriting the user's preference.
    renderScaffold({ collapseOnMount: true });
    expect(mockSetUIFlag).not.toHaveBeenCalled();
  });

  it("persists normally when the page does not force a collapse", () => {
    renderScaffold();
    expect(mockSetUIFlag).toHaveBeenCalled();
  });

  it("renders a `collapsible` section OPEN but with a clickable header", () => {
    // The active vertical's sub-nav: opens on arrival, can still be rolled up.
    // On a page outside the section, so the active-route rule is not what opens it.
    mockPathname = "/elsewhere";
    mockSectionMap = {};
    renderScaffold({
      navSections: [{ label: "Aid pages", items: ITEMS, collapsible: true }],
    });
    const header = screen.getByRole("button", { name: /aid pages/i });
    expect(header).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Home")).toBeInTheDocument();
    fireEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Home")).toBeNull();
  });

  it("`defaultCollapsed` still wins — collapsible-and-closed", () => {
    mockPathname = "/elsewhere";
    mockSectionMap = {};
    renderScaffold({
      navSections: [
        { label: "My Workspace", items: ITEMS, defaultCollapsed: true, collapsible: true },
      ],
    });
    const header = screen.getByRole("button", { name: /my workspace/i });
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Home")).toBeNull();
  });

  it("hides expanded-section headers in icon mode so they cannot clip", () => {
    // Caught by eye, not by a test: in the 48px rail an always-expanded section
    // header rendered as "MY WOR" / "VERT" / "ADMI". Load-bearing now that
    // Meridian Chat opens with the rail collapsed.
    renderScaffold({
      navSections: [{ label: "Verticals", items: ITEMS }],
    });
    expect(screen.getByText("Verticals")).toHaveClass(
      "group-data-[collapsible=icon]:hidden",
    );
  });
});

describe("SidebarScaffold — nested items (2026-09-23 studio groups)", () => {
  const GROUPED = [
    { to: "/home", icon: Home, label: "Home" },
    {
      to: "",
      icon: Wallet,
      label: "Career Studio",
      children: [
        { to: "/vertical/job-blueprint/dashboard", icon: Wallet, label: "Role Blueprints", activePrefix: "/vertical/job-blueprint" },
        { to: "/vertical/job-fit/matches", icon: Wallet, label: "Career Fit", disabled: true },
      ],
    },
    {
      to: "/manager/interview-studio",
      icon: Wallet,
      label: "Interview Studio",
      children: [
        { to: "/manager/interview-live", icon: Wallet, label: "Live Interview" },
        { to: "/interview-practice", icon: Wallet, label: "Practice Interview" },
      ],
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUIFlag.mockReturnValue(true);
    mockPathname = "/home";
  });
  afterEach(() => {
    mockPathname = "/home";
  });

  it("starts a group closed and opens it when its row is clicked (pure group, no page)", () => {
    renderScaffold({ navItems: GROUPED });
    expect(screen.queryByRole("button", { name: "Role Blueprints" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Career Studio" }));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Role Blueprints" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Career Fit" })).toHaveAttribute("aria-disabled", "true");
  });

  it("a parent with its own page navigates AND opens; the chevron alone toggles", () => {
    renderScaffold({ navItems: GROUPED });
    fireEvent.click(screen.getByRole("button", { name: "Interview Studio" }));
    expect(mockNavigate).toHaveBeenCalledWith("/manager/interview-studio", undefined);
    expect(screen.getByRole("button", { name: "Live Interview" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Collapse Interview Studio" }));
    expect(screen.queryByRole("button", { name: "Live Interview" })).not.toBeInTheDocument();
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it("a child navigates to its own route; a locked child does not", () => {
    renderScaffold({ navItems: GROUPED });
    fireEvent.click(screen.getByRole("button", { name: "Career Studio" }));
    fireEvent.click(screen.getByRole("button", { name: "Role Blueprints" }));
    expect(mockNavigate).toHaveBeenCalledWith("/vertical/job-blueprint/dashboard", undefined);
    fireEvent.click(screen.getByRole("button", { name: "Career Fit" }));
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it("opens by itself when a child is the active route, and marks that child active", () => {
    mockPathname = "/vertical/job-blueprint/authoring";
    renderScaffold({ navItems: GROUPED });
    expect(screen.getByRole("button", { name: "Role Blueprints" })).toHaveAttribute("data-active", "true");
    expect(screen.getByRole("button", { name: "Career Studio" })).toHaveAttribute("aria-expanded", "true");
  });
});

describe("SidebarScaffold — group state across pages (2026-10-12)", () => {
  // Every page mounts its own layout, so each test's render is "arriving on a
  // page"; a second render is the next navigation.
  const TOOLS = [
    { to: "/goals", icon: Wallet, label: "Goals Studio" },
    {
      to: "",
      icon: Wallet,
      label: "Career Studio",
      children: [{ to: "/vertical/job-fit/matches", icon: Wallet, label: "Career Fit", activePrefix: "/vertical/job-fit" }],
    },
  ];
  const SECTIONS = [
    { label: "My Workspace", items: ITEMS },
    { label: "Tools", items: TOOLS, defaultCollapsed: true },
  ];
  const toolsHeader = () => screen.getByRole("button", { name: /^tools$/i });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUIFlag.mockReturnValue(true);
    mockSectionMap = {};
    mockPathname = "/home";
  });

  it("starts a closed group closed on a page outside it; the plain group stays visible", () => {
    renderScaffold({ navSections: SECTIONS });
    expect(toolsHeader()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Goals Studio")).toBeNull();
    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /my workspace/i })).toBeNull();
  });

  it("opens the group that holds the current page, and does not save that", () => {
    mockPathname = "/goals";
    renderScaffold({ navSections: SECTIONS });
    expect(toolsHeader()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Goals Studio" })).toHaveAttribute("data-active", "true");
    expect(mockSetSection).not.toHaveBeenCalled();
  });

  it("opens the group when the current page is a nested child of one of its items", () => {
    mockPathname = "/vertical/job-fit/matches/42";
    renderScaffold({ navSections: SECTIONS });
    expect(toolsHeader()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Career Fit" })).toHaveAttribute("data-active", "true");
  });

  it("the current page wins over a saved 'closed'", () => {
    mockSectionMap = { Tools: false };
    mockPathname = "/goals";
    renderScaffold({ navSections: SECTIONS });
    expect(toolsHeader()).toHaveAttribute("aria-expanded", "true");
  });

  it("a group the user opens stays open on the next page", () => {
    const first = renderScaffold({ navSections: SECTIONS });
    fireEvent.click(toolsHeader());
    expect(mockSetSection).toHaveBeenCalledWith("ui_nav_sections_open", "Tools", true);
    first.unmount();
    renderScaffold({ navSections: SECTIONS });
    expect(toolsHeader()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Goals Studio")).toBeInTheDocument();
  });

  it("a group the user closes stays closed, even one that defaults open", () => {
    const sections = [{ label: "Aid pages", items: TOOLS, collapsible: true }];
    const first = renderScaffold({ navSections: sections });
    fireEvent.click(screen.getByRole("button", { name: /aid pages/i }));
    expect(mockSetSection).toHaveBeenCalledWith("ui_nav_sections_open", "Aid pages", false);
    first.unmount();
    renderScaffold({ navSections: sections });
    expect(screen.getByRole("button", { name: /aid pages/i })).toHaveAttribute("aria-expanded", "false");
  });

  it("opens when the page moves into the group without a remount (VerticalShell keeps the scaffold mounted)", () => {
    const view = renderScaffold({ navSections: SECTIONS });
    expect(toolsHeader()).toHaveAttribute("aria-expanded", "false");
    mockPathname = "/goals";
    view.rerender(
      <SidebarScaffold navItems={ITEMS} navSections={SECTIONS}>
        <div data-testid="child" />
      </SidebarScaffold>,
    );
    expect(toolsHeader()).toHaveAttribute("aria-expanded", "true");
    expect(mockSetSection).not.toHaveBeenCalled();
  });

  it("a saved state belongs to its own label only", () => {
    mockSectionMap = { "Role Views": true };
    renderScaffold({ navSections: SECTIONS });
    expect(toolsHeader()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("SidebarScaffold — pinned sections (RM-8, O-RM4W-a)", () => {
  const OWN = { label: "", items: [{ to: "/home", icon: Home, label: "Home" }] };
  const FOOT = [
    { to: "/settings", icon: Home, label: "Settings" },
    { to: "/help", icon: Wallet, label: "Help & Support" },
  ];
  const area = (label: string) => {
    const el = screen.getByText(label);
    if (el.closest('[data-sidebar="footer"]')) return "footer";
    if (el.closest('[data-sidebar="content"]')) return "content";
    return "elsewhere";
  };

  beforeEach(() => {
    mockPathname = "/home";
  });

  it("renders a pinned section in the footer, above Logout, outside the scrolling menu", () => {
    renderScaffold({ navSections: [OWN, { label: "", items: FOOT, pinned: true }] });
    expect(area("Settings")).toBe("footer");
    expect(area("Help & Support")).toBe("footer");
    expect(area("Home")).toBe("content");
    expect(screen.getAllByTestId("sidebar-pinned-section")).toHaveLength(1);
    // Above Logout: the pinned rows come first in the footer.
    const footer = screen.getByText("Settings").closest('[data-sidebar="footer"]') as HTMLElement;
    const text = footer.textContent ?? "";
    expect(text.indexOf("Help & Support")).toBeLessThan(text.indexOf("Logout"));
  });

  it("without the flag, the same section stays in the scrolling menu, as before", () => {
    renderScaffold({ navSections: [OWN, { label: "", items: FOOT }] });
    expect(area("Settings")).toBe("content");
    expect(area("Help & Support")).toBe("content");
    expect(screen.queryByTestId("sidebar-pinned-section")).toBeNull();
  });
});

describe("SidebarScaffold — HOME-9 opt-in description and expandWhenActive", () => {
  const sub = [{ to: "/my/goals/overview", icon: Wallet, label: "Overview" }];
  const parent = (extra: Record<string, unknown> = {}) => ({
    to: "/my/goals",
    icon: Wallet,
    label: "My Goals",
    children: sub,
    ...extra,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUIFlag.mockReturnValue(true);
    mockPathname = "/my/goals";
  });
  afterEach(() => {
    mockPathname = "/home";
  });

  it("without expandWhenActive, an active parent with no active child stays closed (unchanged default)", () => {
    renderScaffold({ navItems: [parent()] });
    expect(screen.getByRole("button", { name: "My Goals" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Overview" })).toBeNull();
  });

  it("with expandWhenActive, the group opens while the parent itself is the page", () => {
    renderScaffold({ navItems: [parent({ expandWhenActive: true })] });
    expect(screen.getByRole("button", { name: "My Goals" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Overview" })).toBeInTheDocument();
  });

  it("with expandWhenActive, the group stays closed on an unrelated page", () => {
    mockPathname = "/home";
    renderScaffold({ navItems: [parent({ expandWhenActive: true })] });
    expect(screen.queryByRole("button", { name: "Overview" })).toBeNull();
  });

  it("the sub-menu is hidden in the collapsed icon rail", () => {
    renderScaffold({ navItems: [parent({ expandWhenActive: true })] });
    const list = screen.getByRole("button", { name: "Overview" }).closest("ul");
    expect(list?.className).toContain("group-data-[collapsible=icon]:hidden");
  });

  it("a description becomes the hover title and the accessible description, on a group and a plain row", () => {
    renderScaffold({
      navItems: [
        // Labels with no shellUi entry, so the declared English is what paints
        // (the workspace rows' translated text is pinned in home6UserMenu.test).
        parent({ label: "Sample Goals", description: "Your goals and who sees them." }),
        { to: "/sample/profile", icon: Home, label: "Sample Profile", description: "Your profile material." },
      ],
    });
    const group = screen.getByRole("button", { name: "Sample Goals" });
    expect(group).toHaveAttribute("title", "Your goals and who sees them.");
    expect(group).toHaveAccessibleDescription("Your goals and who sees them.");
    const row = screen.getByRole("button", { name: "Sample Profile" });
    expect(row).toHaveAttribute("title", "Your profile material.");
    expect(row).toHaveAccessibleDescription("Your profile material.");
    // Announced from its own element too, not only from the title fallback.
    for (const [b, text] of [[group, "Your goals and who sees them."], [row, "Your profile material."]] as const) {
      const id = b.getAttribute("aria-describedby");
      expect(id).toBeTruthy();
      expect(document.getElementById(id!)).toHaveTextContent(text);
    }
  });

  it("a row without a description renders no title and no description (every existing menu)", () => {
    renderScaffold({ navItems: [parent(), { to: "/home", icon: Home, label: "Home" }] });
    for (const name of ["My Goals", "Home"]) {
      const b = screen.getByRole("button", { name });
      expect(b).not.toHaveAttribute("title");
      expect(b).not.toHaveAttribute("aria-describedby");
    }
  });
});
