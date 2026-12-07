import { render, screen } from "@testing-library/react"
import DocumentSearch from "../DocumentSearch"

jest.mock("@/layouts/SuperAdminLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

// Mock @/lib/storage — the module that ACTUALLY holds the access token (see AssetLibrary.test.tsx).
const getToken = jest.fn()
jest.mock("@/lib/storage", () => ({
  getToken: (...args: unknown[]) => getToken(...args),
}))

const PAGE = "https://search.example.test/app"
let mockUrl = PAGE
jest.mock("@/constants/dochub", () => ({
  get DOCHUB_SEARCH_URL() {
    return mockUrl
  },
}))

describe("DocumentSearch launcher", () => {
  beforeEach(() => {
    getToken.mockReset()
    mockUrl = PAGE
  })

  it("opens the page in a new tab with a plain anchor", async () => {
    getToken.mockResolvedValue("tok-123")
    render(<DocumentSearch />)
    const link = await screen.findByRole("link", { name: /open document search/i })
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"))
  })

  it("passes the token in the URL fragment, never the query string", async () => {
    getToken.mockResolvedValue("tok 123/+=")
    render(<DocumentSearch />)
    await screen.findByText(/your session will be passed on/i)
    const href = screen.getByRole("link", { name: /open document search/i }).getAttribute("href")!
    expect(href.startsWith(`${PAGE}#igt=`)).toBe(true)
    expect(href).toContain(encodeURIComponent("tok 123/+="))
    expect(href.split("#")[0]).not.toContain("?")
  })

  it("says so, and omits the token, when there is no session", async () => {
    getToken.mockResolvedValue(null)
    render(<DocumentSearch />)
    expect(await screen.findByText(/no active session token/i)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /open document search/i })).toHaveAttribute("href", PAGE)
  })

  it("renders no link at all on a tier where the tool is not deployed", async () => {
    mockUrl = ""
    getToken.mockResolvedValue("tok-123")
    render(<DocumentSearch />)
    expect(await screen.findByText(/not available in this environment/i)).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /open document search/i })).toBeNull()
  })
})
