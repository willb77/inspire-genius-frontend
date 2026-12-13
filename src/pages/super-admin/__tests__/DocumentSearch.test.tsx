import type { ReactNode } from "react"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from "axios"
import DocumentSearch from "../DocumentSearch"
import { dochubApi } from "@/services/super-admin/dochub.service"

jest.mock("@/layouts/SuperAdminLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

// Mock @/lib/storage — the module that ACTUALLY holds the access token (see AssetLibrary.test.tsx).
const getToken = jest.fn()
jest.mock("@/lib/storage", () => ({
  getToken: (...args: unknown[]) => getToken(...args),
}))

let mockUrl = "https://search.example.test/app"
jest.mock("@/constants/dochub", () => ({
  get DOCHUB_SEARCH_URL() {
    return mockUrl
  },
  dochubApiBase: jest.requireActual("@/constants/dochub").dochubApiBase,
  DOCHUB_UPLOAD_TYPES: jest.requireActual("@/constants/dochub").DOCHUB_UPLOAD_TYPES,
  DOCHUB_UPLOAD_MAX_BYTES: jest.requireActual("@/constants/dochub").DOCHUB_UPLOAD_MAX_BYTES,
}))

const TOKEN = "FAKE-TOKEN-page-4b9d2e"

type Reply = { status: number; data?: unknown } | "network" | "hang"
const routes: Record<string, Reply> = {}
let seen: Array<{ url: string; header: unknown }> = []

const RESULTS = [
  {
    name: "Onboarding Plan.docx",
    path: "docs/plans/Onboarding Plan.docx",
    category: "plans",
    type: "docx",
    author: "Author A",
    date: "2026-11-02",
    score: 3,
    url: "https://repo.example.test/blob/docs/plans/Onboarding%20Plan.docx",
  },
  // A non-https url must never become a link.
  {
    name: "Notes.md",
    path: "docs/Notes.md",
    category: "",
    type: "md",
    author: "",
    date: null,
    score: 1,
    url: "javascript:alert(1)",
  },
]

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <DocumentSearch />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  seen = []
  mockUrl = "https://search.example.test/app"
  getToken.mockReset().mockResolvedValue(TOKEN)
  routes["/whoami"] = {
    status: 200,
    data: { ok: true, email: "sa@example.test" },
  }
  routes["/search"] = { status: 200, data: { ok: true, results: RESULTS } }
  dochubApi.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    seen.push({
      url: dochubApi.getUri(config),
      header: AxiosHeaders.from(config.headers).get("x-ig-token"),
    })
    const r = routes[config.url ?? ""] ?? {
      status: 404,
      data: { ok: false, error: "not found" },
    }
    if (r === "hang") return new Promise<AxiosResponse>(() => {})
    if (r === "network") throw new AxiosError("Network Error", "ERR_NETWORK", config, {})
    const response: AxiosResponse = {
      data: r.data,
      status: r.status,
      statusText: "",
      headers: {},
      config,
    }
    if (r.status >= 400) throw new AxiosError(`status ${r.status}`, "ERR_BAD_RESPONSE", config, {}, response)
    return response
  }
})

describe("DocumentSearch — in-app search", () => {
  it("checks access, then lists results with the API's open links", async () => {
    renderPage()
    const link = await screen.findByRole("link", {
      name: "Onboarding Plan.docx",
    })
    expect(link).toHaveAttribute("href", RESULTS[0].url)
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"))
    expect(screen.getByText(/2 results/)).toBeInTheDocument()
    expect(screen.getByText("sa@example.test")).toBeInTheDocument()
    // The non-https result renders as text, not a link.
    expect(screen.getByText("Notes.md").closest("a")).toBeNull()
    expect(seen.map((s) => new URL(s.url).pathname)).toEqual(["/whoami", "/search"])
  })

  it("submits the search box and filters as query parameters", async () => {
    renderPage()
    await screen.findByRole("link", { name: "Onboarding Plan.docx" })
    fireEvent.change(screen.getByPlaceholderText(/search by name or content/i), { target: { value: "budget" } })
    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "pdf" },
    })
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-01-01" },
    })
    fireEvent.click(screen.getByRole("button", { name: /search/i }))
    await waitFor(() => expect(seen).toHaveLength(3))
    const params = Object.fromEntries(new URL(seen[2].url).searchParams)
    expect(params).toEqual({ q: "budget", type: "pdf", since: "2026-01-01" })
  })

  it("refuses an inverted date range without calling the API", async () => {
    renderPage()
    await screen.findByRole("link", { name: "Onboarding Plan.docx" })
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-05-01" },
    })
    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-01-01" },
    })
    fireEvent.click(screen.getByRole("button", { name: /search/i }))
    expect(await screen.findByText(/start date is after the end date/i)).toBeInTheDocument()
    expect(seen).toHaveLength(2)
  })
})

describe("DocumentSearch — honest states", () => {
  it("loading: says it is checking access while /whoami is in flight", async () => {
    routes["/whoami"] = "hang"
    renderPage()
    expect(await screen.findByText(/checking your access/i)).toBeInTheDocument()
    expect(screen.queryByText(/no documents match/i)).toBeNull()
  })

  it("loading: says it is searching while /search is in flight", async () => {
    routes["/search"] = "hang"
    renderPage()
    expect(await screen.findByText(/searching/i)).toBeInTheDocument()
    expect(screen.queryByText(/no documents match/i)).toBeNull()
  })

  it("empty: says no documents match", async () => {
    routes["/search"] = { status: 200, data: { ok: true, results: [] } }
    renderPage()
    expect(await screen.findByText(/no documents match/i)).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("401: the session expired — sign in again", async () => {
    routes["/whoami"] = {
      status: 401,
      data: { ok: false, error: "session expired" },
    }
    renderPage()
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/session has expired/i)
    expect(within(alert).getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login")
    expect(screen.queryByText(/no documents match/i)).toBeNull()
  })

  it("no token in storage reads as an expired session, and calls nothing", async () => {
    getToken.mockResolvedValue(null)
    renderPage()
    expect(await screen.findByRole("alert")).toHaveTextContent(/session has expired/i)
    expect(seen).toHaveLength(0)
  })

  it("403: super-admin only", async () => {
    routes["/whoami"] = {
      status: 403,
      data: { ok: false, error: "super-admin access required" },
    }
    renderPage()
    expect(await screen.findByRole("alert")).toHaveTextContent(/super-admin access is required/i)
    expect(screen.queryByRole("search")).toBeNull()
  })

  it("403 on /search (role revoked mid-session) is shown, not an empty list", async () => {
    routes["/search"] = {
      status: 403,
      data: { ok: false, error: "super-admin access required" },
    }
    renderPage()
    expect(await screen.findByRole("alert")).toHaveTextContent(/super-admin access is required/i)
    expect(screen.queryByText(/no documents match/i)).toBeNull()
  })

  it("503 index unavailable: the index is not uploaded on this tier", async () => {
    routes["/search"] = {
      status: 503,
      data: { ok: false, error: "index unavailable", retryable: true },
    }
    renderPage()
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/index is not available on this environment/i)
    expect(alert).toHaveTextContent(/not an empty result/i)
    expect(screen.queryByText(/no documents match/i)).toBeNull()
  })

  it("503 while verifying: temporary, with a retry that calls again", async () => {
    routes["/whoami"] = {
      status: 503,
      data: { ok: false, error: "could not verify session", retryable: true },
    }
    renderPage()
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/could not verify your session/i)
    routes["/whoami"] = {
      status: 200,
      data: { ok: true, email: "sa@example.test" },
    }
    fireEvent.click(within(alert).getByRole("button", { name: /try again/i }))
    expect(await screen.findByRole("link", { name: "Onboarding Plan.docx" })).toBeInTheDocument()
  })

  it("network / CORS failure: a generic unreachable error", async () => {
    routes["/whoami"] = "network"
    renderPage()
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be reached/i)
  })

  it("other server error: shows the service's message", async () => {
    routes["/search"] = {
      status: 500,
      data: { ok: false, error: "internal error" },
    }
    renderPage()
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/returned an error/i)
    expect(alert).toHaveTextContent(/internal error/i)
  })

  it("gate off: says the tool is not available on this tier and makes no request", async () => {
    mockUrl = ""
    renderPage()
    expect(await screen.findByText(/not available in this environment/i)).toBeInTheDocument()
    expect(screen.queryByRole("search")).toBeNull()
    await new Promise((r) => setTimeout(r, 20))
    expect(seen).toHaveLength(0)
    expect(getToken).not.toHaveBeenCalled()
  })
})

describe("DocumentSearch — the token never leaves the request header", () => {
  it("is absent from the DOM, every attribute, every URL, window.open and the console", async () => {
    const openSpy = jest.spyOn(window, "open").mockImplementation(() => null)
    const consoleSpies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      jest.spyOn(console, m).mockImplementation(() => {}),
    )
    try {
      const { container } = renderPage()
      const scanDom = () => {
        const html = document.documentElement.outerHTML
        expect(container.innerHTML).not.toContain(TOKEN)
        expect(html).not.toContain(TOKEN)
        expect(html).not.toContain(encodeURIComponent(TOKEN))
        expect(html).not.toContain("igt=")
        for (const el of Array.from(document.querySelectorAll("*"))) {
          for (const attr of Array.from(el.attributes)) {
            expect(attr.value).not.toContain(TOKEN)
          }
        }
        for (const a of Array.from(document.querySelectorAll("a"))) {
          expect(a.href).not.toContain(TOKEN)
          expect(a.href).not.toContain("igt=")
        }
      }

      // Scan the results state (links present)…
      await screen.findByRole("link", { name: "Onboarding Plan.docx" })
      expect(document.querySelectorAll("a").length).toBeGreaterThan(0)
      scanDom()
      // …then a second search that fails, so the error state is scanned too.
      fireEvent.change(screen.getByPlaceholderText(/search by name or content/i), { target: { value: "x" } })
      routes["/search"] = {
        status: 500,
        data: { ok: false, error: "internal error" },
      }
      fireEvent.click(screen.getByRole("button", { name: /search/i }))
      await screen.findByRole("alert")
      scanDom()

      // Non-vacuous: the token really was in play, and it went in the header.
      expect(seen.length).toBeGreaterThanOrEqual(3)
      for (const s of seen) {
        expect(s.header).toBe(TOKEN)
        expect(s.url).not.toContain(TOKEN)
        expect(s.url).not.toContain("igt=")
      }
      for (const call of openSpy.mock.calls) {
        expect(String(call[0] ?? "")).not.toContain(TOKEN)
      }
      for (const spy of consoleSpies) {
        for (const call of spy.mock.calls) {
          expect(JSON.stringify(call.map(String))).not.toContain(TOKEN)
        }
      }
    } finally {
      openSpy.mockRestore()
      consoleSpies.forEach((s) => s.mockRestore())
    }
  })
})
