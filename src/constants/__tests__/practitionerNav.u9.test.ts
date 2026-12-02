import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"
import { PRACTITIONER_NAV_ITEMS, TOOL_ITEMS_BY_ROLE } from "@/constants/navigation"
import { ROUTES } from "@/constants/routes"

/**
 * U9 (decision D3) — the practitioner's Studio is the "Client Development
 * Studio", it leads the practitioner's main menu, and it is no longer in Tools.
 *
 * The practitioner sidebar (UnifiedLayout) renders PRACTITIONER_NAV_ITEMS and
 * the Tools rollup fed by TOOL_ITEMS_BY_ROLE.practitioner. SidebarScaffold
 * keys rows by label, so one label in both lists renders twice and collides.
 */

const flat = (items: NavItemDef[]): NavItemDef[] =>
  items.flatMap((i) => [i, ...flat(i.children ?? [])])

const main = PRACTITIONER_NAV_ITEMS
const tools = TOOL_ITEMS_BY_ROLE.practitioner ?? []

describe("practitioner menu (U9)", () => {
  it("as declared — main menu and Tools", () => {
    expect({
      main: main.map((i) => `${i.label} -> ${i.to}`),
      tools: flat(tools).map((i) => `${i.label} -> ${i.to}`),
    }).toMatchInlineSnapshot(`
      {
        "main": [
          "Practice overview -> /practitioner/home?view=overview",
          "Client Development Studio -> /practitioner/development",
        ],
        "tools": [
          "Role Blueprint Match -> /practitioner/job-blueprint",
          "Interview Studio -> /practitioner/interview-studio",
          "Live Interview -> /practitioner/interview-live",
          "Character Lab -> /practitioner/character-lab",
        ],
      }
    `)
  })

  it("is Practice overview then the Client Development Studio (FE-PRACT-MENU)", () => {
    expect(main[0]).toMatchObject({ label: "Practice overview" })
    expect(main[1]).toMatchObject({ label: "Client Development Studio", to: ROUTES.PRACTITIONER.DEVELOPMENT })
    expect(main).toHaveLength(2)
  })

  it("lists the Studio once across the whole sidebar, by route and by label", () => {
    const all = [...flat(main), ...flat(tools)]
    expect(all.filter((i) => i.to === ROUTES.PRACTITIONER.DEVELOPMENT)).toHaveLength(1)
    expect(all.filter((i) => /Development Studio/.test(i.label))).toHaveLength(1)
  })

  it("never uses one label twice across the main menu and Tools", () => {
    const labels = [...flat(main), ...flat(tools)].map((i) => i.label)
    const dupes = labels.filter((l, idx) => labels.indexOf(l) !== idx)
    expect(dupes).toEqual([])
  })

  it("a control: the uniqueness check does catch a label listed twice", () => {
    const labels = [...flat(main), ...flat([...tools, main[1]])].map((i) => i.label)
    const dupes = labels.filter((l, idx) => labels.indexOf(l) !== idx)
    expect(dupes).toEqual(["Client Development Studio"])
  })

  it("FE-PRACT-MENU: My Clients, My PRISM Practice, Schedule, Surveys and Reports are pills on Practice overview, not menu rows", () => {
    const routes = main.map((i) => i.to)
    for (const to of [
      ROUTES.PRACTITIONER.CLIENTS,
      ROUTES.PRACTITIONER.PRACTICE,
      ROUTES.PRACTITIONER.SCHEDULE,
      ROUTES.SURVEYS,
      ROUTES.PRACTITIONER.ANALYTICS,
    ]) {
      expect(routes).not.toContain(to)
    }
  })
})
