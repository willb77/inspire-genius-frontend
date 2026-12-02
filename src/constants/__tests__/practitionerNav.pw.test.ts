/**
 * PW-NAV (owner decisions D2 and D3, 2026-11-30).
 *
 *  - D2: the practitioner's front-page row is "Practice overview" and opens the Workbench
 *    through `/practitioner/home?view=overview`. A bare `/practitioner/home`
 *    forwards to the Studio (RM-6 B), so the query is what makes the link land.
 *  - D3: the practitioner's personal-tools section is headed "My own tools";
 *    every other role keeps "My Workspace".
 */
import {
  MY_WORKSPACE_SECTION_LABEL,
  PRACTITIONER_NAV_ITEMS,
  PRACTITIONER_OWN_TOOLS_SECTION_LABEL,
  WORKSPACE_SECTION_ROLES,
  workspaceSectionLabel,
} from "@/constants/navigation"
import { ROUTES } from "@/constants/routes"
import { PRACTICE_OVERVIEW_PARAM } from "@/lib/practitionerFrontPage"
import { isItemActive } from "@/components/shared/layout/navActive"
import type { UserRole } from "@/types/roles"

const ROLES: UserRole[] = ["user", "manager", "company-admin", "practitioner", "distributor", "super-admin"]

describe("PW-NAV D2: the Practice overview row", () => {
  const row = PRACTITIONER_NAV_ITEMS.find((i) => i.label === "Practice overview")

  it("is in the practitioner menu, first (FE-PRACT-MENU: ahead of the Studio), and the old label is gone", () => {
    expect(row).toBeDefined()
    expect(PRACTITIONER_NAV_ITEMS.map((i) => i.label)[0]).toBe("Practice overview")
    expect(PRACTITIONER_NAV_ITEMS.some((i) => i.label === "Practitioner Home")).toBe(false)
  })

  it("opens Home with the overview query, which is what HomeSwitch reads to skip the Studio forward", () => {
    expect(row!.to).toBe(`${ROUTES.PRACTITIONER.HOME}?${PRACTICE_OVERVIEW_PARAM.key}=${PRACTICE_OVERVIEW_PARAM.value}`)
    expect(row!.to).toBe("/practitioner/home?view=overview")
  })

  it("is lit on /practitioner/home even though its `to` carries a query string", () => {
    expect(isItemActive(ROUTES.PRACTITIONER.HOME, row!)).toBe(true)
    expect(isItemActive(ROUTES.PRACTITIONER.DEVELOPMENT, row!)).toBe(false)
  })
})

describe("PW-NAV D3: the workspace section heading, by role", () => {
  it("the practitioner's is 'My own tools'", () => {
    expect(workspaceSectionLabel("practitioner")).toBe("My own tools")
    expect(PRACTITIONER_OWN_TOOLS_SECTION_LABEL).toBe("My own tools")
  })

  it.each(ROLES.filter((r) => r !== "practitioner"))("%s keeps 'My Workspace'", (role) => {
    expect(workspaceSectionLabel(role)).toBe(MY_WORKSPACE_SECTION_LABEL)
    expect(MY_WORKSPACE_SECTION_LABEL).toBe("My Workspace")
  })

  it("only roles that have the section can see the renamed one", () => {
    expect(WORKSPACE_SECTION_ROLES.has("practitioner")).toBe(true)
  })
})
