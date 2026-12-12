import { dochubApiBase } from "@/constants/dochub"
import type { NavItemDef } from "@/components/shared/layout/SidebarScaffold"

describe("dochubApiBase", () => {
  it("strips the standalone page path so /whoami and /search hit the API on the same host", () => {
    expect(dochubApiBase("https://search.example.test/app")).toBe("https://search.example.test")
    expect(dochubApiBase("https://search.example.test/app/")).toBe("https://search.example.test")
    expect(dochubApiBase("  https://search.example.test/app  ")).toBe("https://search.example.test")
  })

  it("passes a bare API base through unchanged", () => {
    expect(dochubApiBase("https://search.example.test")).toBe("https://search.example.test")
    expect(dochubApiBase("https://search.example.test/")).toBe("https://search.example.test")
    expect(dochubApiBase("https://search.example.test/stage")).toBe("https://search.example.test/stage")
  })

  it("only strips a whole trailing /app segment", () => {
    expect(dochubApiBase("https://search.example.test/webapp")).toBe("https://search.example.test/webapp")
  })

  it("keeps an unset tier unset", () => {
    expect(dochubApiBase("")).toBe("")
    expect(dochubApiBase("   ")).toBe("")
  })
})

describe("Document Search nav gate (VITE_DOCHUB_SEARCH_URL)", () => {
  const ORIGINAL = process.env.VITE_DOCHUB_SEARCH_URL

  afterEach(() => {
    if (ORIGINAL === undefined) delete process.env.VITE_DOCHUB_SEARCH_URL
    else process.env.VITE_DOCHUB_SEARCH_URL = ORIGINAL
  })

  function superAdminItems(): NavItemDef[] {
    let items: NavItemDef[] = []
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- fresh module eval per env value
      items = require("@/constants/navigation").SUPER_ADMIN_NAV_ITEMS
    })
    return items
  }

  it("shows the nav item when the tier has a DocHub URL", () => {
    process.env.VITE_DOCHUB_SEARCH_URL = "https://search.example.test/app"
    const rows = superAdminItems().filter((i) => i.label === "Document Search")
    expect(rows).toHaveLength(1)
    expect(rows[0].to).toBe("/super-admin/document-search")
  })

  it("omits the nav item entirely when the URL is unset", () => {
    delete process.env.VITE_DOCHUB_SEARCH_URL
    const items = superAdminItems()
    expect(items.length).toBeGreaterThan(5)
    expect(items.filter((i) => i.label === "Document Search")).toEqual([])
  })
})
