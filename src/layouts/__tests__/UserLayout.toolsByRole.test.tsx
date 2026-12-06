/**
 * @jest-environment jsdom
 *
 * "Tools visible at all times" (2026-10-07, request) — UserLayout pages (Home,
 * My Workspace, Chat) for every role, with the REAL `useToolsSection` gate and
 * the REAL navigation constants. Only the data hooks underneath them are
 * mocked, so this suite fails if either the layout stops passing the signed-in
 * role or the gate changes who gets Tools.
 *
 * Two properties are pinned for each of the six roles:
 *   1. a Tools section is present iff the role is manager, practitioner or
 *      super-admin;
 *   2. for the five non-super-admin roles, no destination and no label is
 *      rendered twice anywhere in the sidebar. (Super-admin's sidebar is out of
 *      scope for this change and is pinned only for duplicates within a
 *      section — see the last test.)
 */

import { render } from "@testing-library/react";
import type { NavItemDef, NavSectionDef } from "@/components/shared/layout/SidebarScaffold";

const mockSidebarScaffold = jest.fn();
// GS-1: the menu hooks now read the `goals_compact_layout` switch; these suites test the
// classic menu, so the switch reads off (no QueryClient needed).
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled", () => ({
  useGoalsCompactLayoutStatus: () => "off",
  useGoalsCompactLayoutEnabled: () => false,
}))
jest.mock("@/components/shared/layout/SidebarScaffold", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockSidebarScaffold(props);
    return null;
  },
}));

const mockUseAuth = jest.fn();
jest.mock("@/context/useAuth", () => ({ useAuth: () => mockUseAuth() }));
jest.mock("@/lib/agentApi", () => ({ useAgentEngine: () => true }));
// JF-13: useToolsSection reads `job_fit_v2` (useSavedJobsEnabled). This suite
// has no QueryClient and pins today's Tools section, so the switch is off here;
// the on state is covered in hooks/nav/__tests__/jf13-talent-studio.test.tsx.
jest.mock("@/hooks/job-fit/useSavedJobs", () => ({ useSavedJobsEnabled: () => false }));
// FE-TS-MENU: the Talent Studio careers gate reads the entitlement list.
jest.mock("@/verticals/core/useEnabledVerticals", () => ({
  useEnabledVerticals: () => ({ data: [], isLoading: false }),
}))
jest.mock("@/hooks/super-admin/useBroadcast", () => ({
  useBroadcastAccess: () => ({ data: { authorized: false } }),
}));
// RM-1: manager, company-admin, practitioner and distributor now render
// UnifiedLayout on a UserLayout page. Its data hooks need a router and a
// QueryClient this suite does not have; stub them to "not granted / off", the
// same state a role sees before the reads return.
jest.mock("@/hooks/audit/usePageViewAudit", () => ({ usePageViewAudit: () => undefined }));
jest.mock("@/hooks/super-admin/usePrismExam", () => ({ useExamAccess: () => ({ data: undefined }) }));
jest.mock("@/hooks/company-admin/useCohortReadout", () => ({
  useCohortReadoutEnabled: () => ({ data: undefined }),
}));
// RM-6 B: the practitioner client-roster status reads OFF here, so every
// menu below is today's menu (the switch-on menu has its own suite).
jest.mock("@/hooks/switches/usePractitionerClientRosterEnabled", () => ({
  usePractitionerClientRosterEnabled: () => false,
  usePractitionerClientRosterStatus: () => ({ data: false, isLoading: false }),
}));

// The vertical catalogue as an account entitled to job-fit sees it since
// 2026-10-18 (request): job-fit is in WORKSPACE_VERTICALS, so the launcher
// filters it OUT of the catalogue and the workspace splice puts "Career Fit" in
// the main menu instead. The splice uses the REAL withWorkspaceVerticals, so
// its position (above the Document Library/Settings/Help tail) is real too.
jest.mock("@/components/layout/useVerticalLauncher", () => {
  const actual = jest.requireActual("@/components/layout/useVerticalLauncher");
  const careerFit = { to: "/vertical/job-fit/matches", icon: () => null, label: "Career Fit" };
  return {
    useWorkspaceNavItems: (items: NavItemDef[]) => actual.withWorkspaceVerticals(items, [careerFit]),
    useVerticalLauncherSection: () => ({
      id: "verticals-launcher",
      label: "Tools",
      defaultCollapsed: true,
      items: [
        { to: "/vertical/job-blueprint", icon: () => null, label: "Job Blueprint Studio" },
        { to: "/vertical/lumen/dashboard", icon: () => null, label: "Lumen" },
      ],
    }),
  };
});

import UserLayout from "../UserLayout";
import UnifiedLayout from "../UnifiedLayout";
import { NAV_ITEMS_BY_ROLE, workspaceSectionLabel } from "@/constants/navigation";
import type { UserRole } from "@/types/roles";
jest.mock("@/hooks/switches/useHomeWorkspaceLayoutEnabled", () => ({ useHomeWorkspaceLayoutStatus: () => "off", useHomeWorkspaceLayoutEnabled: () => false })) // HOME-6: switch off = today's menu

type Props = { navItems: NavItemDef[]; navSections?: NavSectionDef[] };

function renderAs(role: string): Props {
  mockUseAuth.mockReturnValue({ user: { role } });
  mockSidebarScaffold.mockClear();
  render(
    <UserLayout>
      <div />
    </UserLayout>,
  );
  return mockSidebarScaffold.mock.calls[0][0] as Props;
}

/** What SidebarScaffold actually renders: sections when given, else navItems. */
function renderedRows(props: Props): NavItemDef[] {
  const top = props.navSections ? props.navSections.flatMap((s) => s.items) : props.navItems;
  const walk = (items: NavItemDef[]): NavItemDef[] =>
    items.flatMap((i) => [i, ...walk(i.children ?? [])]);
  return walk(top);
}

const dupes = (values: string[]) => values.filter((v, i) => v && values.indexOf(v) !== i);

/** The same role rendered through its own layout (what /manager/* etc. show). */
function renderOwnLayout(role: UserRole): Props {
  mockUseAuth.mockReturnValue({ user: { role } });
  mockSidebarScaffold.mockClear();
  render(
    <UnifiedLayout role={role}>
      <div />
    </UnifiedLayout>,
  );
  return mockSidebarScaffold.mock.calls[0][0] as Props;
}

const WITH_TOOLS = ["manager", "practitioner", "super-admin"] as const;
const WITHOUT_TOOLS = ["user", "company-admin", "distributor"] as const;
/** RM-1: the roles whose own menu now shows on every UserLayout page. */
const OWN_MENU_ROLES = ["manager", "company-admin", "practitioner", "distributor"] as const;
/** Destinations only the user menu carries; none is in these roles' own menus. */
const USER_ONLY_DESTINATIONS = ["/home", "/documents", "/my/development"];

describe("RM-1 — a UserLayout page shows the signed-in role's own menu", () => {
  test.each(OWN_MENU_ROLES)("%s: every label of its own menu is in the sidebar", (role) => {
    const labels = renderedRows(renderAs(role)).map((r) => r.label);
    for (const item of NAV_ITEMS_BY_ROLE[role]) expect(labels).toContain(item.label);
  });

  // RM-4 (2026-11-25): manager, company admin and practitioner now carry
  // Document Library and My development in their My Workspace section, so the
  // user's Home is the row that tells the user chrome apart. The distributor
  // has no My Workspace (RM-D3), so none of the three is in its sidebar.
  test.each(OWN_MENU_ROLES)("%s: the user menu's Home is not in the sidebar", (role) => {
    const destinations = renderedRows(renderAs(role)).map((r) => r.to);
    expect(destinations).not.toContain("/home");
    if (role === "distributor") for (const to of USER_ONLY_DESTINATIONS) expect(destinations).not.toContain(to);
  });

  test.each(OWN_MENU_ROLES)("%s: the sidebar equals the one on the role's own pages", (role) => {
    const onUserPage = renderedRows(renderAs(role)).map((r) => `${r.label} -> ${r.to}`);
    const onOwnPage = renderedRows(renderOwnLayout(role)).map((r) => `${r.label} -> ${r.to}`);
    expect(onUserPage).toEqual(onOwnPage);
  });

  test.each(["user", "super-admin"] as const)("%s keeps the user-page chrome (My Workspace rows present)", (role) => {
    const destinations = renderedRows(renderAs(role)).map((r) => r.to);
    for (const to of USER_ONLY_DESTINATIONS) expect(destinations).toContain(to);
  });

  test("a role label outside the six (legacy) keeps the user menu", () => {
    const destinations = renderedRows(renderAs("manager-admin")).map((r) => r.to);
    for (const to of USER_ONLY_DESTINATIONS) expect(destinations).toContain(to);
  });
});

describe("UserLayout — Tools on workspace pages, by role", () => {
  test.each(WITH_TOOLS)("%s sees the Tools section", (role) => {
    const props = renderAs(role);
    const labels = (props.navSections ?? []).map((s) => s.label);
    expect(labels).toContain("Tools");
  });

  test("user sees no Tools section — a flat menu", () => {
    expect(renderAs("user").navSections).toBeUndefined();
  });

  // RM-4: company admin and distributor get the shared frame (own work, [My
  // Workspace,] footer), but still no Tools section.
  test.each(["company-admin", "distributor"] as const)("%s sees no Tools section", (role) => {
    const labels = (renderAs(role).navSections ?? []).map((s) => s.label);
    expect(labels).not.toContain("Tools");
    expect(labels).toEqual(role === "distributor" ? ["", ""] : ["", workspaceSectionLabel(role), ""]);
  });

  test("user: the flat menu is the user menu, Goals Studio included", () => {
    expect(renderAs("user").navItems.map((i) => i.label)).toContain("Goals Studio");
  });

  test.each(["manager", "practitioner", ...WITHOUT_TOOLS] as const)(
    "%s: no destination or label is rendered twice",
    (role) => {
      const rows = renderedRows(renderAs(role));
      expect(dupes(rows.map((r) => r.to))).toEqual([]);
      expect(dupes(rows.map((r) => r.label))).toEqual([]);
    },
  );

  test.each(["manager", "practitioner"] as const)(
    "%s: Goals Studio, Role Play and Career Fit once each, in My Workspace, and none in Tools (RM-4)",
    (role) => {
      const props = renderAs(role);
      const sections = props.navSections ?? [];
      const own = sections[0];
      const workspace = sections.find((s) => s.label === workspaceSectionLabel(role))!;
      const tools = sections.find((s) => s.label === "Tools")!;
      const toolRows = renderedRows({ navItems: [], navSections: [tools] });
      // RM-4 (RM-D1): Goals Studio left Tools; Role Play and Career Fit left the
      // role's own list. All three are in My Workspace, once.
      for (const to of ["/my/goals", "/interview-practice", "/vertical/job-fit/matches"]) {
        expect(workspace.items.filter((i) => i.to === to)).toHaveLength(1);
        expect(own.items.map((i) => i.to)).not.toContain(to);
        expect(toolRows.map((r) => r.to)).not.toContain(to);
      }
      expect(workspace.items.find((i) => i.to === "/interview-practice")?.label).toBe("Role Play");
      // RM-1: the first section is the role's own menu, not the user menu.
      expect(own.items.map((i) => i.label)).toEqual(
        expect.arrayContaining(NAV_ITEMS_BY_ROLE[role].map((i) => i.label)),
      );
    },
  );

  test("super-admin: no section renders the same destination twice", () => {
    const props = renderAs("super-admin");
    for (const section of props.navSections ?? []) {
      expect(dupes(section.items.map((i) => i.to))).toEqual([]);
    }
  });
});
