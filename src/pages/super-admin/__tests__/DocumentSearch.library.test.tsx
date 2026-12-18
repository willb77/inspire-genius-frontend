import type { ReactNode } from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from "axios"
import DocumentSearch from "../DocumentSearch"
import { dochubApi } from "@/services/super-admin/dochub.service"
import { docNavigation } from "@/components/super-admin/dochub/docNavigation"

jest.mock("@/layouts/SuperAdminLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const getToken = jest.fn()
jest.mock("@/lib/storage", () => ({
  getToken: (...args: unknown[]) => getToken(...args),
}))

jest.mock("@/constants/dochub", () => ({
  ...jest.requireActual("@/constants/dochub"),
  DOCHUB_SEARCH_URL: "https://search.example.test/app",
}))

const COPY_PATH = "docs/plans/Q4 plan #2 & more.docx"
const COPY_RESULT = {
  name: "Q4 plan #2 & more.docx",
  path: COPY_PATH,
  category: "plans",
  type: "docx",
  author: "Author A",
  date: "2026-11-02",
  score: 3,
  url: "https://repo.example.test/blob/docs/plans/Q4%20plan.docx",
  copy: true,
}
const NOCOPY_RESULT = {
  name: "Legacy Notes.docx",
  path: "docs/Legacy Notes.docx",
  category: "notes",
  type: "docx",
  author: "",
  date: null,
  score: 2,
  url: "https://repo.example.test/blob/docs/Legacy%20Notes.docx",
  copy: false,
}
const NOFIELD_RESULT = { ...NOCOPY_RESULT, name: "Older.docx", path: "docs/Older.docx" }
delete (NOFIELD_RESULT as { copy?: boolean }).copy

type Reply = { status: number; data?: unknown } | "network"
let openReply: Reply
let calls: Array<{ url: string; path: string; token: unknown }> = []
let results: unknown[]

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <DocumentSearch />
    </QueryClientProvider>,
  )
}

let downloadSpy: jest.SpyInstance
let unhandled: unknown[] = []
const onUnhandled = (e: unknown) => {
  unhandled.push(e)
}

beforeEach(() => {
  calls = []
  unhandled = []
  process.on("unhandledRejection", onUnhandled)
  results = [COPY_RESULT, NOCOPY_RESULT, NOFIELD_RESULT]
  openReply = { status: 200, data: { ok: true, url: "https://files.example.test/A.docx?sig=1", expiresIn: 900, name: "A.docx" } }
  getToken.mockReset().mockResolvedValue("FAKE-TOKEN-lib-page")
  downloadSpy = jest.spyOn(docNavigation, "download").mockImplementation(() => {})
  dochubApi.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const full = dochubApi.getUri(config)
    const u = new URL(full)
    calls.push({ url: full, path: u.pathname, token: AxiosHeaders.from(config.headers).get("x-ig-token") })
    let r: Reply
    if (u.pathname === "/whoami") r = { status: 200, data: { ok: true, email: "sa@example.test" } }
    else if (u.pathname === "/search") r = { status: 200, data: { ok: true, results } }
    else if (u.pathname === "/open-library") r = openReply
    else r = { status: 404, data: { ok: false, error: "not found" } }
    if (r === "network") throw new AxiosError("Network Error", "ERR_NETWORK", config, {})
    const response: AxiosResponse = { data: r.data, status: r.status, statusText: "", headers: {}, config }
    if (r.status >= 400) throw new AxiosError(`status ${r.status}`, "ERR_BAD_RESPONSE", config, {}, response)
    return response
  }
})

afterEach(() => {
  process.off("unhandledRejection", onUnhandled)
  downloadSpy.mockRestore()
})

const openCalls = () => calls.filter((c) => c.path === "/open-library")

describe("DocumentSearch — library Open (private copy)", () => {
  it("shows Open only for results with copy: true", async () => {
    renderPage()
    await screen.findByText("Legacy Notes.docx")
    expect(screen.getAllByRole("button", { name: /^Open / })).toHaveLength(1)
    expect(screen.getByRole("button", { name: `Open ${COPY_RESULT.name}` })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Open Legacy Notes.docx" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Open Older.docx" })).toBeNull()
  })

  it("a click requests the exact path and downloads the returned link", async () => {
    renderPage()
    fireEvent.click(await screen.findByRole("button", { name: `Open ${COPY_RESULT.name}` }))
    await waitFor(() => expect(downloadSpy).toHaveBeenCalledWith("https://files.example.test/A.docx?sig=1"))
    expect(openCalls()).toHaveLength(1)
    expect(new URL(openCalls()[0].url).searchParams.get("path")).toBe(COPY_PATH)
    expect(openCalls()[0].token).toBe("FAKE-TOKEN-lib-page")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("keeps the repo link beside Open for a copy result", async () => {
    renderPage()
    const link = await screen.findByRole("link", { name: COPY_RESULT.name })
    expect(link).toHaveAttribute("href", COPY_RESULT.url)
  })

  it.each([
    [401, { ok: false, error: "x" }, "Your session has expired. Sign in again."],
    [403, { ok: false, error: "forbidden" }, "You don't have access to open this document."],
    [404, { ok: false, error: "That document is no longer available." }, "That document is no longer available."],
    [404, { ok: false, error: "The copy is not available" }, "The copy is not available."],
    [409, { ok: false, error: "no private copy of this document yet" }, "There is no private copy of this document yet."],
    [503, { ok: false, error: "retry" }, "Couldn't open this document just now. Try again."],
    [500, { ok: false, error: "boom" }, "Couldn't open this document just now. Try again."],
  ])("status %i shows its own message in an alert and never downloads", async (status, data, text) => {
    openReply = { status, data }
    renderPage()
    fireEvent.click(await screen.findByRole("button", { name: `Open ${COPY_RESULT.name}` }))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(text)
    expect(alert.textContent).not.toMatch(/unpublish|Already not published/i)
    expect(downloadSpy).not.toHaveBeenCalled()
    // The page stays where it is and the results are still listed.
    expect(screen.getByText(/3 results/)).toBeInTheDocument()
  })

  it("a network failure is reported, not swallowed", async () => {
    openReply = "network"
    renderPage()
    fireEvent.click(await screen.findByRole("button", { name: `Open ${COPY_RESULT.name}` }))
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be reached/i)
    expect(downloadSpy).not.toHaveBeenCalled()
    expect(unhandled).toEqual([])
  })

  it("a non-copy Mac result keeps its repo link and says there is no private copy yet", async () => {
    renderPage()
    const link = await screen.findByRole("link", { name: "Legacy Notes.docx" })
    expect(link).toHaveAttribute("href", NOCOPY_RESULT.url)
    expect(link).toHaveAttribute("target", "_blank")
    // copy: false and an absent field both read the same.
    expect(screen.getAllByText("No private copy yet")).toHaveLength(2)
    expect(screen.getByRole("link", { name: "Older.docx" })).toHaveAttribute("href", NOFIELD_RESULT.url)
    expect(openCalls()).toHaveLength(0)
  })

  it("a non-copy row with no repo link does not imply one exists", async () => {
    results = [{ ...NOCOPY_RESULT, name: "Orphan.docx", path: "docs/Orphan.docx", url: undefined }]
    renderPage()
    await screen.findByText("Orphan.docx")
    expect(screen.getByText(/No private copy yet, and no repository link either/)).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Orphan.docx" })).toBeNull()
  })

  it("does not call open-library until Open is clicked", async () => {
    renderPage()
    await screen.findByText("Legacy Notes.docx")
    expect(openCalls()).toHaveLength(0)
  })
})
