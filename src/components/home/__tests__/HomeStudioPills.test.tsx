/**
 * HOME-5 — the Studio pill row.
 *
 * Pinned:
 * - the order and destinations, read from the menu's own item definitions;
 * - "Practice a Role/Interview" is THIS pill's label only — ROLE_PLAY_ITEM, and
 *   so every role's menu, still says "Role Play";
 * - Self Portrait: a link when entitled to Lumen; greyed WITH a reason when
 *   not; "checking" (not "not on your account") while the entitlement loads;
 * - Direction Setting: present exactly when the menu's workspace-vertical hook
 *   lists it, hidden (not greyed) otherwise.
 */
import { render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { Compass } from "lucide-react"
import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"

let entitlement: { data?: string[]; isLoading: boolean } = { data: ["lumen"], isLoading: false }
const DS_HOME = "/vertical/direction-setting/journey"
jest.mock("@/verticals/core", () => ({
  useEnabledVerticals: () => entitlement,
  getVertical: (key: string) => (key === "direction-setting" ? { key, homePath: DS_HOME } : undefined),
}))

let workspaceItems: NavItemDef[] = []
let forceDisabled = false
jest.mock("@/components/layout/useVerticalLauncher", () => ({
  isVerticalForceDisabled: () => forceDisabled,
  useWorkspaceVerticalItems: () => workspaceItems,
}))

import { HomeStudioPills } from "../HomeStudioPills"
import { ROLE_PLAY_ITEM } from "@/constants/navigation"

const DS_ITEM: NavItemDef = { to: DS_HOME, icon: Compass, label: "Direction Setting" }
const CAREER_FIT: NavItemDef = { to: "/vertical/job-fit/matches", icon: Compass, label: "Career Fit" }

function renderPills() {
  return render(
    <MemoryRouter>
      <HomeStudioPills />
    </MemoryRouter>,
  )
}

const keysInOrder = () =>
  within(screen.getByTestId("home-studio-pills"))
    .getAllByTestId(/^home-studio-pill-/)
    .map((el) => el.getAttribute("data-testid")!.replace("home-studio-pill-", ""))

beforeEach(() => {
  entitlement = { data: ["lumen"], isLoading: false }
  workspaceItems = []
  forceDisabled = false
})

describe("HomeStudioPills — order, labels, destinations", () => {
  it("lists the seven Studios in the plan's order", () => {
    renderPills()
    expect(keysInOrder()).toEqual([
      "goals-studio",
      "employment-education",
      "practice-role",
      "self-portrait",
      "my-development",
      "resume-writer",
      "document-library",
    ])
  })

  it("each pill links where its menu row or page does", () => {
    renderPills()
    const href = (k: string) => screen.getByTestId(`home-studio-pill-${k}`).getAttribute("href")
    expect(href("goals-studio")).toBe("/my/goals")
    expect(href("employment-education")).toBe("/my/roadmap")
    expect(href("practice-role")).toBe("/interview-practice")
    expect(href("self-portrait")).toBe("/vertical/lumen/self-portrait")
    expect(href("my-development")).toBe("/my/development")
    expect(href("resume-writer")).toBe("/my/resume")
    expect(href("document-library")).toBe("/documents")
  })

  it("renames Role Play on this pill only", () => {
    renderPills()
    expect(screen.getByTestId("home-studio-pill-practice-role")).toHaveTextContent("Practice a Role/Interview")
    expect(ROLE_PLAY_ITEM.label).toBe("Role Play")
  })

  it("titles Employment & Education as its page does", () => {
    renderPills()
    expect(screen.getByTestId("home-studio-pill-employment-education")).toHaveTextContent("Employment and Education")
  })
})

describe("HomeStudioPills — Self Portrait (Lumen)", () => {
  it("not entitled: greyed, not a link, WITH its reason", () => {
    entitlement = { data: [], isLoading: false }
    renderPills()
    const pill = screen.getByTestId("home-studio-pill-self-portrait")
    expect(pill.tagName).not.toBe("A")
    expect(pill).toHaveAttribute("aria-disabled", "true")
    expect(pill).toHaveAccessibleDescription("Self Portrait is part of Lumen, which isn't on your account.")
  })

  it("while entitlement loads: says it is checking, never that Lumen is missing", () => {
    entitlement = { data: undefined, isLoading: true }
    renderPills()
    const pill = screen.getByTestId("home-studio-pill-self-portrait")
    expect(pill).toHaveAttribute("title", "Checking your access…")
    expect(screen.queryByText(/isn't on your account/)).toBeNull()
  })

  it("switched off for everyone: the unavailable reason, not a plan claim", () => {
    forceDisabled = true
    renderPills()
    expect(screen.getByTestId("home-studio-pill-self-portrait")).toHaveAttribute("title", "Temporarily unavailable")
  })
})

describe("HomeStudioPills — Direction Setting", () => {
  it("hidden when the menu would not list it (switch off or not entitled)", () => {
    workspaceItems = [CAREER_FIT]
    renderPills()
    expect(screen.queryByTestId("home-studio-pill-direction-setting")).toBeNull()
  })

  it("present, last, linking to its home, when the menu lists it", () => {
    workspaceItems = [CAREER_FIT, DS_ITEM]
    renderPills()
    expect(keysInOrder().at(-1)).toBe("direction-setting")
    expect(screen.getByTestId("home-studio-pill-direction-setting")).toHaveAttribute("href", DS_HOME)
    // Career Fit is NOT copied over: Employment & Education covers it.
    expect(screen.queryByText("Career Fit")).toBeNull()
  })

  it("a greyed menu row stays greyed, with its reason", () => {
    workspaceItems = [{ ...DS_ITEM, disabled: true, disabledReason: "Temporarily unavailable" }]
    renderPills()
    expect(screen.getByTestId("home-studio-pill-direction-setting")).toHaveAttribute("aria-disabled", "true")
  })
})
