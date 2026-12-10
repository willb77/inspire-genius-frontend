/**
 * HOME-5 / HS-2 — the Studio pill row.
 *
 * Pinned:
 * - the order (Employment & Education, [Careers, Jobs & Salary], Practice a
 *   Role/Interview, Résumé Writer, More) and destinations;
 * - "Practice a Role/Interview" and "Careers, Jobs & Salary" are THIS row's
 *   labels only;
 * - Careers, Jobs & Salary: present exactly when the menu's workspace-vertical
 *   hook lists job-fit, hidden otherwise, locked when disabled;
 * - More: Self Portrait (Lumen link / locked with reason), My development,
 *   Document Library;
 * - Goals Studio and Direction Setting are no longer in the row.
 */
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { Compass } from "lucide-react"
import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"

let entitlement: { data?: string[]; isLoading: boolean } = { data: ["lumen"], isLoading: false }
const DS_HOME = "/vertical/direction-setting/journey"
const JF_HOME = "/vertical/job-fit/home"
jest.mock("@/verticals/core", () => ({
  useEnabledVerticals: () => entitlement,
  getVertical: (key: string) =>
    key === "direction-setting"
      ? { key, homePath: DS_HOME }
      : key === "job-fit"
        ? { key, homePath: JF_HOME }
        : undefined,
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
const CAREER_FIT: NavItemDef = { to: JF_HOME, icon: Compass, label: "Careers, Jobs & Salary" }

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

async function openMore() {
  await userEvent.click(screen.getByTestId("home-studio-pill-more"))
}

describe("HomeStudioPills — order, labels, destinations", () => {
  it("lists four pills plus More, in order, with the Careers pill when entitled", () => {
    workspaceItems = [CAREER_FIT]
    renderPills()
    expect(keysInOrder()).toEqual([
      "employment-education",
      "careers-jobs-salary",
      "practice-role",
      "resume-writer",
      "more",
    ])
  })

  it("without the Careers vertical the row is three pills plus More", () => {
    renderPills()
    expect(keysInOrder()).toEqual(["employment-education", "practice-role", "resume-writer", "more"])
  })

  it("each pill links where its menu row or page does", () => {
    workspaceItems = [CAREER_FIT]
    renderPills()
    const href = (k: string) => screen.getByTestId(`home-studio-pill-${k}`).getAttribute("href")
    expect(href("employment-education")).toBe("/my/roadmap")
    expect(href("careers-jobs-salary")).toBe(JF_HOME)
    expect(href("practice-role")).toBe("/interview-practice")
    expect(href("resume-writer")).toBe("/my/resume")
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

  it("Goals Studio and Direction Setting are not in the row", () => {
    workspaceItems = [CAREER_FIT, DS_ITEM]
    renderPills()
    expect(screen.queryByTestId("home-studio-pill-goals-studio")).toBeNull()
    expect(screen.queryByTestId("home-studio-pill-direction-setting")).toBeNull()
  })
})

describe("HomeStudioPills — Careers, Jobs & Salary", () => {
  it("shown, labelled as this pill labels it, when the menu lists job-fit", () => {
    workspaceItems = [CAREER_FIT]
    renderPills()
    expect(screen.getByTestId("home-studio-pill-careers-jobs-salary")).toHaveTextContent("Careers, Jobs & Salary")
  })

  it("hidden when the menu would not list it", () => {
    workspaceItems = [DS_ITEM]
    renderPills()
    expect(screen.queryByTestId("home-studio-pill-careers-jobs-salary")).toBeNull()
  })

  it("locked, with its reason, when the menu row is disabled", () => {
    workspaceItems = [{ ...CAREER_FIT, disabled: true, disabledReason: "Temporarily unavailable" }]
    renderPills()
    const pill = screen.getByTestId("home-studio-pill-careers-jobs-salary")
    expect(pill).toHaveAttribute("aria-disabled", "true")
    expect(pill).toHaveAttribute("title", "Temporarily unavailable")
  })
})

describe("HomeStudioPills — More menu", () => {
  it("is a labelled button that opens and lists the three items", async () => {
    renderPills()
    const btn = screen.getByTestId("home-studio-pill-more")
    expect(btn).toHaveAttribute("aria-label", "More")
    await openMore()
    expect(keysMore()).toEqual(["self-portrait", "my-development", "document-library"])
    expect(screen.getByTestId("home-studio-more-self-portrait")).toHaveAttribute("href", "/vertical/lumen/self-portrait")
    expect(screen.getByTestId("home-studio-more-my-development")).toHaveAttribute("href", "/my/development")
    expect(screen.getByTestId("home-studio-more-document-library")).toHaveAttribute("href", "/documents")
  })

  it("Self Portrait locked with its reason when not entitled", async () => {
    entitlement = { data: [], isLoading: false }
    renderPills()
    await openMore()
    const item = screen.getByTestId("home-studio-more-self-portrait")
    expect(item.tagName).not.toBe("A")
    expect(item).toHaveAttribute("aria-disabled", "true")
    expect(item).toHaveTextContent("Self Portrait is part of Lumen, which isn't on your account.")
  })

  it("while entitlement loads: says it is checking, never that Lumen is missing", async () => {
    entitlement = { data: undefined, isLoading: true }
    renderPills()
    await openMore()
    expect(screen.getByTestId("home-studio-more-self-portrait")).toHaveTextContent("Checking your access…")
    expect(screen.queryByText(/isn't on your account/)).toBeNull()
  })

  it("switched off for everyone: the unavailable reason", async () => {
    forceDisabled = true
    renderPills()
    await openMore()
    expect(screen.getByTestId("home-studio-more-self-portrait")).toHaveTextContent("Temporarily unavailable")
  })
})

const keysMore = () =>
  screen.getAllByTestId(/^home-studio-more-/).map((el) => el.getAttribute("data-testid")!.replace("home-studio-more-", ""))
