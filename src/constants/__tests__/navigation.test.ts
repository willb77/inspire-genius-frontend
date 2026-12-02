import {
  NAV_ITEMS_BY_ROLE,
  roleNavItems,
  HOME_ROUTE_BY_ROLE,
  DEFAULT_ROLE_CONFIGS,
  TOOL_ITEMS_BY_ROLE,
  getUserNavItems,
  HIDDEN_WORKSPACE_ROUTES,
  FOOTER_NAV_ITEMS_BY_ROLE,
} from "../navigation"
import { hasAccess } from "@/types/roles"
import { ROUTES } from "@/constants/routes"
import type { UserRole } from "@/types/roles"

const ALL_ROLES: UserRole[] = ["user", "manager", "company-admin", "practitioner", "distributor", "super-admin"]

describe("constants/navigation", () => {
  describe("NAV_ITEMS_BY_ROLE", () => {
    it("provides nav items for every role", () => {
      for (const role of ALL_ROLES) {
        expect(NAV_ITEMS_BY_ROLE[role]).toBeDefined()
        expect(NAV_ITEMS_BY_ROLE[role].length).toBeGreaterThan(0)
      }
    })

    it("each nav item has to, icon, and label", () => {
      for (const role of ALL_ROLES) {
        for (const item of NAV_ITEMS_BY_ROLE[role]) {
          expect(typeof item.to).toBe("string")
          expect(typeof item.label).toBe("string")
          expect(item.icon).toBeDefined()
        }
      }
    })
  })

  // ── The manager menu, as specified 2026-08-16 ──────────────────────
  //
  // Order is part of the requirement, not incidental, so it is asserted as a
  // sequence rather than as a set of "contains" checks.
  //
  // 2026-08-26: "Join Requests" added after the roster, deliberately. It is how
  // the roster GROWS — approving a request writes that person's tenant key —
  // and there is no notification when one arrives, so if it is not in the
  // sidebar nobody ever looks at it and the queue silently fills up.
  //
  // 2026-08-29: "Student Oversight" added directly under the roster (Student
  // Oversight Phase 1). It sits there because it answers the question the
  // roster raises — "what may I actually see about these people?" — and it is
  // a SEPARATE entry rather than a tab inside Team Roster because the two obey
  // different rules: Team Roster shows every direct report's PRISM colour
  // unconditionally, this one shows nothing a student has not agreed to share.
  // A manager needs to know which of those they are reading.
  //
  // This assertion failing is the intended behaviour of adding a nav item: the
  // order was specified by a person, so changing it should require a deliberate
  // edit here rather than passing silently.
  describe("MANAGER_NAV_ITEMS", () => {
    const labels = () => NAV_ITEMS_BY_ROLE.manager.map((i) => i.label)

    it("is in the specified order", () => {
      // Consolidated from ELEVEN entries to six on 2026-09-05 (request). The
      // first slot varies with VITE_FEATURE_TEAM_DEVELOPMENT, which jest and
      // .env.example leave unset while every deployed build sets it — see
      // managerNav.test.ts for the fallback that keeps a landing surface either
      // way. The five that do not move are pinned exactly.
      expect(labels()[0]).toMatch(/^(Team Development Studio|Dashboard)$/)
      expect(labels().slice(1)).toEqual([
        "Member Oversight",
        "Add people",
        "Schedule",
        // RM-4 (2026-11-25): Role Play and Résumé Writer moved to My Workspace,
        // Settings and Help & Support to the footer section.
      ])
    })

    it("points the shared surface it still lists at its unprefixed route", () => {
      // These carry no `/manager/` prefix, which is exactly why a manager can
      // already reach them — ProtectedRoute gates by path prefix only. Pointing
      // any of them at a /manager/* clone would create a second copy of a
      // surface that already ships.
      //
      // Chat with Meridian, Document Library and Surveys left the MENU in the
      // 2026-09-05 consolidation. The rule above is about the shape of a route
      // when it IS listed, so it now covers the one that still is; the routes
      // themselves are unchanged and the pages are reachable as before.
      const byLabel = Object.fromEntries(NAV_ITEMS_BY_ROLE.manager.map((i) => [i.label, i.to]))
      // RM-4: Help & Support is in the footer section now, still at /help.
      expect(byLabel["Help & Support"]).toBeUndefined()
      const footer = Object.fromEntries((FOOTER_NAV_ITEMS_BY_ROLE.manager ?? []).map((i) => [i.label, i.to]))
      expect(footer["Help & Support"]).toBe(ROUTES.HELP)
      expect(ROUTES.MERIDIAN_CHAT).toBeTruthy()
      expect(ROUTES.DOCUMENTS).toBeTruthy()
      expect(ROUTES.SURVEYS).toBeTruthy()
    })

    it("keeps Add people (was Team Import, RM-8) on the existing manager bulk-import route", () => {
      const item = NAV_ITEMS_BY_ROLE.manager.find((i) => i.label === "Add people")
      expect(item?.to).toBe(ROUTES.MANAGER.BULK_IMPORT)
    })

    it("gives Schedule its own manager route", () => {
      const item = NAV_ITEMS_BY_ROLE.manager.find((i) => i.label === "Schedule")
      expect(item?.to).toBe(ROUTES.MANAGER.SCHEDULE)
      // NOT the practitioner one — same scheduler backend, different roster.
      expect(item?.to).not.toBe(ROUTES.PRACTITIONER.SCHEDULE)
    })

    it("no longer lists the five surfaces removed on request", () => {
      // The PAGES still route; this is a shortcut list, not the route table.
      for (const gone of [
        "PRISM Team",
        "Role Blueprint Match",
        "Interview Prep",
        "Team Composition",
        "Analytics",
      ]) {
        expect(labels()).not.toContain(gone)
      }
    })
  })

  describe("Tools rollup", () => {
    it("defines tool-item arrays for manager and super-admin", () => {
      expect(Array.isArray(TOOL_ITEMS_BY_ROLE.manager)).toBe(true)
      expect(Array.isArray(TOOL_ITEMS_BY_ROLE["super-admin"])).toBe(true)
    })

    it("every tool item is well-formed (to, icon, label)", () => {
      for (const items of Object.values(TOOL_ITEMS_BY_ROLE)) {
        for (const item of items ?? []) {
          expect(typeof item.to).toBe("string")
          expect(typeof item.label).toBe("string")
          expect(item.icon).toBeDefined()
        }
      }
    })

    // SUPER_ADMIN_TOOLS_SECTION was removed 2026-08-12 — the section is now
    // assembled by useToolsSection, covered in hooks/nav/__tests__. What still
    // belongs here is the DATA that hook consumes.
    it("gives super-admin every tool, none of them behind the pilot flag", () => {
      // Team Development Studio is flag-gated for the manager pilot but must be
      // unconditional for super-admin — gating the platform owner on a pilot
      // flag is what made the entry vanish from builds with the flag unset.
      //
      // Character Lab joined this list on 2026-08-27, moving out of the flat
      // super-admin nav.
      const labels = (TOOL_ITEMS_BY_ROLE["super-admin"] ?? []).map((i) => i.label)
      expect(labels).toEqual([
        "Team Development Studio",
        // 2026-09-04: the goals surface, one ungated path for every role.
        "Goals Studio",
        // 2026-09-23: Live Interview and Practice Interview moved UNDER this
        // entry (see the group test below); they are no longer top-level rows.
        // 2026-10-18: Practice Interview left the group as "Role Play" in the
        // main menu.
        "Interview Studio",
        "Character Lab",
      ])
    })

    it("nests only Live Interview under Interview Studio (Role Play left the group 2026-10-18)", () => {
      for (const role of ["manager", "practitioner", "super-admin"] as const) {
        const studio = (TOOL_ITEMS_BY_ROLE[role] ?? []).find((i) => i.label === "Interview Studio")
        expect(studio?.children?.map((c) => c.label)).toEqual(["Live Interview"])
        // The rehearsal page is in the main menu as "Role Play" now; listing it
        // here as well would put it in the same sidebar twice.
        expect(studio?.children?.some((c) => c.to === ROUTES.INTERVIEW_PRACTICE)).toBe(false)
        expect(studio?.to).not.toBe("")
      }
    })

    it("points super-admin Live Interview at its OWN route, not the manager one", () => {
      const studio = (TOOL_ITEMS_BY_ROLE["super-admin"] ?? []).find((i) => i.label === "Interview Studio")
      const live = studio?.children?.find((i) => i.label === "Live Interview")
      expect(live?.to).toBe(ROUTES.SUPER_ADMIN.INTERVIEW_LIVE)
    })
  })

  describe("HOME_ROUTE_BY_ROLE", () => {
    it("provides a home route for every role", () => {
      for (const role of ALL_ROLES) {
        expect(typeof HOME_ROUTE_BY_ROLE[role]).toBe("string")
        expect(HOME_ROUTE_BY_ROLE[role].startsWith("/")).toBe(true)
      }
    })
  })

  describe("DEFAULT_ROLE_CONFIGS", () => {
    it("provides a config for every role", () => {
      for (const role of ALL_ROLES) {
        const config = DEFAULT_ROLE_CONFIGS[role]
        expect(config.role).toBe(role)
        expect(typeof config.label).toBe("string")
        expect(typeof config.description).toBe("string")
        expect(typeof config.homeRoute).toBe("string")
        expect(config.navItems.length).toBeGreaterThan(0)
      }
    })
  })

    // The two home definitions drifted once (practitioner: /dashboard vs /home).
    it("agrees with HOME_ROUTE_BY_ROLE for every role", () => {
      for (const role of ALL_ROLES) {
        expect(DEFAULT_ROLE_CONFIGS[role].homeRoute).toBe(HOME_ROUTE_BY_ROLE[role])
      }
    })
})

describe("Document Library in My Workspace", () => {
  it("appears in the user menu under both agent-engine toggle states", () => {
    for (const agentEngineOn of [true, false]) {
      const items = getUserNavItems(agentEngineOn)
      const doc = items.find((i) => i.to === ROUTES.DOCUMENTS)
      expect(doc).toBeDefined()
      expect(doc!.label).toBe("Document Library")
    }
  })

  it("is no longer listed as a hidden workspace route", () => {
    expect(HIDDEN_WORKSPACE_ROUTES).not.toContain(ROUTES.DOCUMENTS)
  })

  it("HIDDEN_WORKSPACE_ROUTES never contradicts the rendered menu", () => {
    // The constant is documentation-as-code with no runtime consumer, so
    // nothing else would catch it drifting out of step with the real menu —
    // a route claimed "hidden" while actually rendered is a silent lie to
    // whoever reads it next.
    const rendered = new Set(getUserNavItems(true).map((i) => i.to))
    for (const hidden of HIDDEN_WORKSPACE_ROUTES) {
      expect(rendered.has(hidden)).toBe(false)
    }
  })

  it("keeps the route itself unchanged so existing links still resolve", () => {
    // The rename is label-only. If ROUTES.DOCUMENTS ever moved, bookmarks and
    // the Meridian header entry point would break silently.
    expect(ROUTES.DOCUMENTS).toBe("/documents")
  })
})

// ── 2026-08-04, user request ──────────────────────────────────────────────
// My Workspace order fixed, and Analytics / Goals / Job Fit switched off.
// Job Fit is spliced in from the vertical registry, so its half of the change
// is pinned in components/layout/__tests__/useVerticalLauncher.test.ts.
describe("My Workspace menu order + switched-off entries", () => {
  const labels = (agentEngineOn: boolean) =>
    getUserNavItems(agentEngineOn).map((i) => i.label)

  it("orders the usable entries Home → Chat → Role Play → Document Library → Help", () => {
    // Asserted as a subsequence, not the whole array: the greyed entries and
    // Settings sit between them, and Job Fit is spliced in later by
    // useWorkspaceNavItems. What was specified is the RELATIVE order, so that
    // is what is pinned.
    //
    // Document Library moved from third to just above Settings on 2026-08-06.
    const wanted = [
      "Home",
      "Chat with Meridian",
      "Role Play",
      "Document Library",
      "Help & Support",
    ]
    const positions = wanted.map((l) => labels(true).indexOf(l))
    expect(positions).not.toContain(-1)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })

  it("puts Document Library DIRECTLY above Settings, with nothing between", () => {
    // Adjacency is the requirement, not just order: the workspace-vertical
    // splice used to land between the two, which is why "Document Library" is
    // in MENU_TAIL_LABELS. A plain indexOf(<) comparison would not catch that
    // regression, so this asserts the gap is exactly one.
    for (const on of [true, false]) {
      const l = labels(on)
      expect(l.indexOf("Settings") - l.indexOf("Document Library")).toBe(1)
    }
  })

  it("keeps Help & Support last", () => {
    for (const on of [true, false]) {
      expect(labels(on).at(-1)).toBe("Help & Support")
    }
  })

  // ── 2026-08-12, user request: Analytics REMOVED ─────────────────────────
  it("no longer lists Analytics at all, under BOTH agent-engine toggle states", () => {
    // It was a greyed, non-navigating row from 2026-08-04 until now. Asserting
    // on the ROUTE as well as the label: a future entry pointing at
    // ROUTES.ANALYTICS under a different name would still be the thing that was
    // asked to be removed.
    for (const on of [true, false]) {
      const items = getUserNavItems(on)
      expect(items.find((i) => i.to === ROUTES.ANALYTICS)).toBeUndefined()
      expect(items.map((i) => i.label)).not.toContain("Analytics")
    }
  })

  it("declares every removed route hidden, so the constant matches the menu", () => {
    // HIDDEN_WORKSPACE_ROUTES means "absent from the menu". It has to stay in
    // step with getUserNavItems or the invariant test above ("never contradicts
    // the rendered menu") is asserting against a lie.
    for (const route of [ROUTES.ANALYTICS]) {
      expect(HIDDEN_WORKSPACE_ROUTES).toContain(route)
    }
    // 2026-10-18 (request): Career Fit (ROUTES.JOB_FIT.MATCHES) is in the menu
    // again for entitled accounts, so it is no longer declared hidden.
    expect(HIDDEN_WORKSPACE_ROUTES).not.toContain(ROUTES.JOB_FIT.MATCHES)
    // 2026-09-04: Summit and the Direction Setting goals page left the hidden
    // list — the surface is back in the menu at MY_GOALS.BASE, so listing
    // either here would make the constant lie about the menu.
    expect(HIDDEN_WORKSPACE_ROUTES).not.toContain("/summit")
    expect(HIDDEN_WORKSPACE_ROUTES).not.toContain(ROUTES.DIRECTION_SETTING.GOALS)
  })

  // ── 2026-08-12, user request: the menu is EXACTLY these six; 2026-09-04,
  // Goals offering Phase 3: Goals returns as the ungated My Goals surface;
  // 2026-09-30, TDS-4c: My development joins on the same footing ──
  it("renders exactly nine entries, in the specified order (Résumé Writer joined 2026-10-19)", () => {
    // An exact-array assertion, deliberately: the request was a closed list, so
    // anything ADDED here should fail, not just anything removed. A subsequence
    // or arrayContaining check would let a ninth entry through silently. This
    // assertion failing is the intended cost of adding a row — the edit below
    // is the deliberate acknowledgement, not a formality.
    expect(labels(true)).toEqual([
      "Home",
      "Chat with Meridian",
      "Goals Studio",
      // "Interview Practice" until 2026-10-18 (request). Career & Education
      // Discovery and Career Fit, for an entitled account, are spliced in FRONT
      // of this row by useWorkspaceNavItems (2026-10-29, request) — pinned in
      // workspace-menu.render.test.tsx, since they are not in this list.
      "Role Play",
      // After Role Play since 2026-10-29 (request); beside Goals Studio before.
      "My development",
      "Résumé Writer",
      "Document Library",
      "Settings",
      "Help & Support",
    ])
  })

  it("is still nine entries with the agent-engine toggle OFF", () => {
    // The toggle swaps the chat row's destination and label, not the shape of
    // the menu.
    expect(labels(false)).toEqual([
      "Home",
      "Chat with Coaches",
      "Goals Studio",
      // "Interview Practice" until 2026-10-18 (request). Career & Education
      // Discovery and Career Fit, for an entitled account, are spliced in FRONT
      // of this row by useWorkspaceNavItems (2026-10-29, request) — pinned in
      // workspace-menu.render.test.tsx, since they are not in this list.
      "Role Play",
      // After Role Play since 2026-10-29 (request); beside Goals Studio before.
      "My development",
      "Résumé Writer",
      "Document Library",
      "Settings",
      "Help & Support",
    ])
  })

  // ── 2026-09-30, TDS-4c ─────────────────────────────────────────────────
  it("carries My development at the ungated /my/development route, not a /manager clone", () => {
    for (const on of [true, false]) {
      const item = getUserNavItems(on).find((i) => i.label === "My development")
      expect(item).toBeDefined()
      // A role-prefixed spelling would be a live-looking row that
      // ProtectedRoute bounces a `user` account away from — the page exists
      // precisely so a member needs no manager.
      expect(item!.to).toBe(ROUTES.MY_DEVELOPMENT)
      expect(item!.to.startsWith("/manager")).toBe(false)
      // Not greyed and not entitlement-gated: every read behind the page is a
      // self-scoped growth route.
      expect(item!.disabled).toBeFalsy()
    }
  })

  it("keeps My development OUT of the hidden-route list", () => {
    // HIDDEN_WORKSPACE_ROUTES means "absent from the menu". Listing a rendered
    // route there would make the constant lie, which the invariant test above
    // asserts against.
    expect(HIDDEN_WORKSPACE_ROUTES).not.toContain(ROUTES.MY_DEVELOPMENT)
  })

  it("carries Goals at the ungated My Goals route, and lists no Job Fit row of its own", () => {
    const items = getUserNavItems(true)
    const goals = items.find((i) => i.label === "Goals Studio")
    // The row points at the base-product surface, not the Direction Setting
    // stage page — that one sits behind the `direction-setting` entitlement
    // and would send an unentitled user to a locked door.
    expect(goals?.to).toBe(ROUTES.MY_GOALS.BASE)
    expect(items.find((i) => i.to === ROUTES.DIRECTION_SETTING.GOALS)).toBeUndefined()
    expect(items.find((i) => i.to === "/summit")).toBeUndefined()
    expect(labels(true)).not.toContain("Job Fit")
    // Career Fit is spliced in by useWorkspaceNavItems for entitled accounts
    // only; it must never be a static row here, or it would show unentitled.
    expect(labels(true)).not.toContain("Career Fit")
  })

  // RM-9b (D-2): there is one user list now. The static USER_NAV_ITEMS copy —
  // whose chat row read "Chat with Coaches" on Surveys, PRISM exam, vertical
  // pages and Lumen while Home said "Chat with Meridian" — is gone, and every
  // layout reaches the user's menu through roleNavItems.
  it("the user's menu is one list everywhere: roleNavItems('user') is getUserNavItems, toggle and all", () => {
    for (const on of [true, false]) {
      expect(roleNavItems("user", on).map((i) => [i.label, i.to])).toEqual(
        getUserNavItems(on).map((i) => [i.label, i.to]),
      )
    }
    expect(NAV_ITEMS_BY_ROLE.user.map((i) => i.to)).toEqual(getUserNavItems(true).map((i) => i.to))
    expect(NAV_ITEMS_BY_ROLE.user.find((i) => i.to === ROUTES.MERIDIAN_CHAT)?.label).toBe("Chat with Meridian")
  })

  it("roleNavItems: a role outside the six gets the user list; every other role its own", () => {
    expect(roleNavItems("not-a-role", true)).toEqual(getUserNavItems(true))
    for (const role of ["manager", "company-admin", "practitioner", "distributor", "super-admin"] as const) {
      expect(roleNavItems(role, true)).toBe(NAV_ITEMS_BY_ROLE[role])
    }
  })

  describe("Character Lab lives in Tools", () => {
    // Moved out of the flat super-admin list on 2026-08-27 (request). Both
    // halves are asserted: an entry that was added to Tools without being
    // removed from the flat list would render TWICE, and `SidebarScaffold`
    // keys nav items by label — a duplicate label collides during
    // reconciliation, which is the bug that made Tools appear to hide behind
    // Administration.
    it("is in the super-admin Tools rollup", () => {
      const tools = TOOL_ITEMS_BY_ROLE["super-admin"] ?? []
      expect(tools.map((i) => i.to)).toContain(ROUTES.SUPER_ADMIN.CHARACTER_LAB)
    })

    it("is no longer in the flat super-admin nav", () => {
      const flat = NAV_ITEMS_BY_ROLE["super-admin"].map((i) => i.to)
      expect(flat).not.toContain(ROUTES.SUPER_ADMIN.CHARACTER_LAB)
    })

    it("has a label unique across both lists", () => {
      const labels = [
        ...NAV_ITEMS_BY_ROLE["super-admin"],
        ...(TOOL_ITEMS_BY_ROLE["super-admin"] ?? []),
      ].map((i) => i.label)
      const dupes = labels.filter((l, i) => labels.indexOf(l) !== i)
      expect(dupes).toEqual([])
    })

    // 2026-10-07 (request): manager and practitioner get it too, each on its
    // own role-prefixed route — a /super-admin/* link would bounce them home.
    it("is in the manager and practitioner Tools, on their own routes", () => {
      const toolTo = (role: "manager" | "practitioner") =>
        (TOOL_ITEMS_BY_ROLE[role] ?? []).filter((i) => i.label === "Character Lab").map((i) => i.to)
      expect(toolTo("manager")).toEqual([ROUTES.MANAGER.CHARACTER_LAB])
      expect(toolTo("practitioner")).toEqual([ROUTES.PRACTITIONER.CHARACTER_LAB])
    })

    it("is offered to no other role", () => {
      for (const role of ["user", "company-admin", "distributor"] as const) {
        const all = [...(NAV_ITEMS_BY_ROLE[role] ?? []), ...(TOOL_ITEMS_BY_ROLE[role] ?? [])]
        expect(all.filter((i) => i.label === "Character Lab")).toEqual([])
      }
    })

    it("has a unique label in the manager and practitioner menus", () => {
      for (const role of ["manager", "practitioner"] as const) {
        const labels = [...NAV_ITEMS_BY_ROLE[role], ...(TOOL_ITEMS_BY_ROLE[role] ?? [])].map((i) => i.label)
        expect(labels.filter((l) => l === "Character Lab")).toHaveLength(1)
      }
    })
  })

  it("leaves the four usable entries usable", () => {
    const items = getUserNavItems(true)
    for (const label of [
      "Home",
      "Chat with Meridian",
      "Document Library",
      "Role Play",
      "Settings",
      "Help & Support",
    ]) {
      expect(items.find((i) => i.label === label)!.disabled).toBeFalsy()
    }
  })
})


describe("manager and practitioner tool sets (2026-08-31)", () => {
  /* These two roles do the same job — hold a roster of people and advise them
   * — so their Tools rollup carries the same labels. The ROUTES differ because
   * ProtectedRoute gates by path prefix: a practitioner has no `/manager`
   * entry in ROLE_PERMISSIONS, so a shared item pointing at /manager/* would
   * render a live-looking menu entry that silently bounces them home.
   *
   * ONE ASYMMETRY IS REAL AND DELIBERATE. Team Development Studio is gated for
   * MANAGER on the build flag VITE_FEATURE_TEAM_DEVELOPMENT, which scopes a
   * pilot cohort; it is ungated for practitioner (and for super-admin, for the
   * same reason recorded above — gating one role on another role's pilot flag
   * is what made the entry vanish from super-admin builds once already).
   *
   * Every deployed build sets that flag true (ci-deploy.yml), so the two menus
   * match in every environment a user sees. In jest the env var is unset, so
   * the manager list is one shorter here — asserted explicitly rather than
   * hidden, because a test that quietly tolerated either shape would not
   * notice the entry disappearing from a real build. */

  const labelsFor = (role: "manager" | "practitioner") =>
    (TOOL_ITEMS_BY_ROLE[role] ?? []).map((i) => i.label).sort()

  // Live Interview is a child of Interview Studio since 2026-09-23, so it is
  // not in the top-level label set. Practice Interview was too, until it became
  // "Role Play" in the main menu on 2026-10-18.
  // Character Lab joined both roles on 2026-10-07 (request).
  // Goals Studio left both roles' Tools for My Workspace in RM-4 (2026-11-25).
  const UNGATED = ["Interview Studio", "Role Blueprint Match", "Character Lab"].sort()

  it("gives the practitioner every requested tool, ungated", () => {
    // U9: the practitioner's Studio left Tools for the top of the main menu,
    // as the manager's did on 2026-09-05, so the two tool sets now match.
    expect(labelsFor("practitioner")).toEqual(UNGATED)
  })

  it("gives the manager every requested tool bar the pilot-gated one", () => {
    // With VITE_FEATURE_TEAM_DEVELOPMENT set (every deployed build) this list
    // also carries Team Development Studio and the two roles match exactly.
    expect(labelsFor("manager")).toEqual(UNGATED)
  })

  it("differs by AT MOST the pilot-gated entry", () => {
    const only = (a: string[], b: string[]) => a.filter((x) => !b.includes(x))
    // Empty since U9: neither role carries its Studio in Tools any more.
    expect(only(labelsFor("practitioner"), labelsFor("manager"))).toEqual([])
    expect(only(labelsFor("manager"), labelsFor("practitioner"))).toEqual([])
  })

  it("points each role's nested Live Interview at that role's own route", () => {
    const liveFor = (role: "manager" | "practitioner") =>
      (TOOL_ITEMS_BY_ROLE[role] ?? [])
        .find((i) => i.label === "Interview Studio")
        ?.children?.find((c) => c.label === "Live Interview")?.to
    expect(liveFor("manager")).toBe(ROUTES.MANAGER.INTERVIEW_LIVE)
    expect(liveFor("practitioner")).toBe(ROUTES.PRACTITIONER.INTERVIEW_LIVE)
  })

  it("never points a practitioner tool at a /manager route", () => {
    // ROLE_PERMISSIONS.practitioner has no "/manager" prefix, so such a link is
    // a dead entry that looks live.
    expect(
      (TOOL_ITEMS_BY_ROLE.practitioner ?? []).filter((i) => i.to.startsWith("/manager")),
    ).toEqual([])
  })

  it("never points a manager tool at a /practitioner route", () => {
    expect(
      (TOOL_ITEMS_BY_ROLE.manager ?? []).filter((i) => i.to.startsWith("/practitioner")),
    ).toEqual([])
  })

  it("gives every ROLE-PREFIXED tool a route the role is actually permitted", () => {
    // The general form of the two checks above, asserted against the real
    // permission table rather than a hardcoded prefix.
    //
    // Scoped to role-prefixed paths because that is exactly what ProtectedRoute
    // does: it computes `isRolePrefixedRoute` first and only consults
    // `hasAccess` when true. Unprefixed routes — /interview-practice,
    // /meridian/chat, /documents, /surveys, /help — are open to any
    // authenticated user by design, and asserting hasAccess over them fails
    // against a working product. (It did: the first version of this test
    // flagged /interview-practice, which every role can reach.)
    const ROLE_PREFIXES = ["/super-admin", "/manager", "/company-admin", "/practitioner", "/distributor"]
    for (const role of ["manager", "practitioner"] as const) {
      for (const item of TOOL_ITEMS_BY_ROLE[role] ?? []) {
        if (!ROLE_PREFIXES.some((p) => item.to.startsWith(p))) continue
        expect(hasAccess(role, item.to)).toBe(true)
      }
    }
  })

  it("has at least one role-prefixed tool per role, so the check above is not vacuous", () => {
    for (const role of ["manager", "practitioner"] as const) {
      const prefixed = (TOOL_ITEMS_BY_ROLE[role] ?? []).filter((i) =>
        i.to.startsWith(`/${role}`),
      )
      expect(prefixed.length).toBeGreaterThan(0)
    }
  })
})

describe("practitioner nav doors (X-3, Practitioner Programme)", () => {
  // TDS U12 (CSA #2210): "Client PRISM Assessments" is retired. Its import was
  // refused for every practitioner; a client's PRISM is imported from the
  // client's page under My Clients, which stays (FE-PRACT-MENU: as a pill on
  // Practice overview, not a menu row; the route and its role gate are unchanged).
  it("no longer lists Client PRISM Assessments, and My Clients is a page not a row", () => {
    const rows = NAV_ITEMS_BY_ROLE.practitioner
    expect(rows.find((i) => i.to === ROUTES.PRACTITIONER.PRISM_CLIENTS)).toBeUndefined()
    expect(rows.find((i) => i.label === "Client PRISM Assessments")).toBeUndefined()
    expect(rows.find((i) => i.to === ROUTES.PRACTITIONER.CLIENTS)).toBeUndefined()
    expect(hasAccess("practitioner", ROUTES.PRACTITIONER.CLIENTS)).toBe(true)
    // The old path still passes the role gate, so its redirect is reachable
    // rather than bouncing the practitioner home.
    expect(hasAccess("practitioner", ROUTES.PRACTITIONER.PRISM_CLIENTS)).toBe(true)
  })

  it("My PRISM Practice (PI-2) is a pill on Practice overview, not a menu row, and the practitioner can pass through its route", () => {
    expect(NAV_ITEMS_BY_ROLE.practitioner.find((i) => i.to === ROUTES.PRACTITIONER.PRACTICE)).toBeUndefined()
    expect(ROUTES.PRACTITIONER.PRACTICE).toBe("/practitioner/practice")
    expect(hasAccess("practitioner", ROUTES.PRACTITIONER.PRACTICE)).toBe(true)
  })

  it("has no door to the retired credits page", () => {
    expect(NAV_ITEMS_BY_ROLE.practitioner.some((i) => i.to === "/practitioner/credits")).toBe(false)
  })
})
