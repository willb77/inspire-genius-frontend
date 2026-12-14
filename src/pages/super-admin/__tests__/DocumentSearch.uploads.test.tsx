import type { ReactNode } from "react"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from "axios"
import DocumentSearch from "../DocumentSearch"
import { dochubApi, dochubStorageApi } from "@/services/super-admin/dochub.service"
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

const MB = 1024 * 1024
const UPLOAD_ID = "11111111-1111-4111-8111-111111111111"

type Reply = { status: number; data?: unknown } | "network"
let routes: Record<string, Reply> = {}
let calls: Array<{ method: string; path: string; data: unknown }> = []
let storageCalls: unknown[] = []
let storageReply: Reply = { status: 204, data: "" }
// When set, the storage POST waits on this promise (an upload still in flight).
let storageGate: Promise<void> | null = null

const UPLOADS_ON = {
  enabled: true,
  categories: ["plans", "_Review"],
  maxBytes: 25 * MB,
  types: ["pdf", "docx", "xlsx", "pptx", "txt", "md", "csv"],
}

const LIB_RESULT = {
  name: "Library Plan.docx",
  path: "docs/plans/Library Plan.docx",
  category: "plans",
  type: "docx",
  author: "Author A",
  date: "2026-11-02",
  score: 3,
  url: "https://repo.example.test/blob/docs/plans/Library%20Plan.docx",
}
const UP_RESULT = {
  name: "Uploaded Brief.pdf",
  path: `uploads/${UPLOAD_ID}/Uploaded Brief.pdf`,
  category: "plans",
  type: "pdf",
  author: "uploader@example.com",
  date: "2026-12-12",
  score: 3,
  id: UPLOAD_ID,
  source: "upload",
  uploadedBy: "uploader@example.com",
  status: "published",
}

const UPLOAD_ROWS = [
  { id: "u-pub", name: "Published.pdf", status: "published", reason: "", category: "plans", uploader: "a@example.com", created_at: 1765584000 },
  { id: "u-notext", name: "Scanned.pdf", status: "no_text", reason: "", category: "plans", uploader: "a@example.com", created_at: 1765584000 },
  { id: "u-quar", name: "Keys.txt", status: "quarantined", reason: "generic-api-key", category: "_Review", uploader: "b@example.com", created_at: 1765584000 },
  { id: "u-rej", name: "Macro.docx", status: "rejected", reason: "macro_enabled", category: "plans", uploader: "b@example.com", created_at: 1765584000 },
  { id: "u-scan", name: "Held.md", status: "quarantined", reason: "scan_unavailable", category: "plans", uploader: "b@example.com", created_at: 1765584000 },
]

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <DocumentSearch />
    </QueryClientProvider>,
  )
}

function fileOf(name: string, size: number): File {
  const f = new File(["x"], name)
  Object.defineProperty(f, "size", { value: size })
  return f
}

beforeEach(() => {
  calls = []
  storageCalls = []
  storageReply = { status: 204, data: "" }
  storageGate = null
  getToken.mockReset().mockResolvedValue("FAKE-TOKEN-page-u7")
  routes = {
    "GET /whoami": { status: 200, data: { ok: true, email: "sa@example.com", uploads: UPLOADS_ON } },
    "GET /search": { status: 200, data: { ok: true, results: [LIB_RESULT, UP_RESULT] } },
    "GET /uploads": { status: 200, data: { ok: true, uploads: UPLOAD_ROWS } },
    "POST /uploads/init": {
      status: 200,
      data: { ok: true, id: UPLOAD_ID, post: { url: "https://storage.example.test/", fields: { key: "incoming/x/A.pdf" } } },
    },
    "GET /open": { status: 200, data: { ok: true, url: "https://files.example.test/A.pdf?sig=1", name: "A.pdf" } },
    "POST /uploads/u-pub/unpublish": { status: 200, data: { ok: true, id: "u-pub", status: "unpublished" } },
  }
  dochubApi.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const method = (config.method ?? "get").toUpperCase()
    const p = config.url ?? ""
    calls.push({ method, path: p, data: config.data })
    const r = routes[`${method} ${p}`] ?? { status: 404, data: { ok: false, error: "not found" } }
    if (r === "network") throw new AxiosError("Network Error", "ERR_NETWORK", config, {})
    const response: AxiosResponse = { data: r.data, status: r.status, statusText: "", headers: {}, config }
    if (r.status >= 400) throw new AxiosError(`status ${r.status}`, "ERR_BAD_RESPONSE", config, {}, response)
    return response
  }
  dochubStorageApi.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    storageCalls.push(config.data)
    if (storageGate) await storageGate
    const r = storageReply
    if (r === "network") throw new AxiosError("Network Error", "ERR_NETWORK", config, {})
    const response: AxiosResponse = { data: r.data, status: r.status, statusText: "", headers: {}, config }
    if (r.status >= 400) throw new AxiosError(`status ${r.status}`, "ERR_BAD_RESPONSE", config, {}, response)
    return response
  }
})

const called = (method: string, p: string) => calls.filter((c) => c.method === method && c.path === p)

async function readyUploadForm() {
  renderPage()
  const form = await screen.findByRole("form", { name: "Upload a document" })
  return form
}

function uploadCategory() {
  return within(screen.getByRole("form", { name: "Upload a document" })).getByLabelText("Category")
}

function pickFile(f: File) {
  fireEvent.change(screen.getByLabelText("File"), { target: { files: [f] } })
}

describe("DocumentSearch — uploads hidden while disabled", () => {
  it("renders no upload control, no status list and the original copy when /whoami has no uploads block", async () => {
    routes["GET /whoami"] = { status: 200, data: { ok: true, email: "sa@example.com" } }
    renderPage()
    await screen.findByRole("link", { name: "Library Plan.docx" })
    expect(screen.queryByRole("heading", { name: /upload a document/i })).toBeNull()
    expect(screen.queryByRole("heading", { name: "Uploads" })).toBeNull()
    expect(screen.queryByLabelText("File")).toBeNull()
    expect(called("GET", "/uploads")).toHaveLength(0)
    expect(screen.getByText(/files are never in this index/)).toBeInTheDocument()
  })

  it("with uploads on, the page copy no longer claims nothing personal is ever in the index", async () => {
    await readyUploadForm()
    expect(screen.queryByText(/files are never in this index/)).toBeNull()
    expect(screen.getByText(/each upload is scanned for secrets/)).toBeInTheDocument()
  })
})

describe("DocumentSearch — upload control", () => {
  it("sits at the top: the upload form comes before the search form, and the status list after it", async () => {
    const upload = await readyUploadForm()
    const searchForm = screen.getByRole("search", { name: "Document search" })
    // DOCUMENT_POSITION_FOLLOWING: the argument comes after the node it is compared from.
    expect(upload.compareDocumentPosition(searchForm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const list = await screen.findByRole("heading", { name: /^Uploads$/ })
    expect(searchForm.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("keeps Upload disabled until a file, a category and the attestation are all given", async () => {
    await readyUploadForm()
    const button = screen.getByRole("button", { name: "Upload" })
    expect(button).toBeDisabled()
    pickFile(fileOf("Brief.pdf", 10))
    fireEvent.change(uploadCategory(), { target: { value: "plans" } })
    expect(button).toBeDisabled()
    fireEvent.click(screen.getByRole("checkbox"))
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(screen.getByRole("checkbox"))
    await waitFor(() => expect(button).toBeDisabled())
  })

  it("lists the categories from /whoami in the select", async () => {
    await readyUploadForm()
    const select = uploadCategory()
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Choose a category…", "plans", "_Review"])
  })

  it.each([
    ["an oversize file", fileOf("Big.pdf", 25 * MB + 1), "File too large"],
    ["a wrong type", fileOf("Tool.exe", 10), "File type or name not accepted"],
    ["an empty file", fileOf("Empty.pdf", 0), "The file is empty"],
  ])("refuses %s client-side, with no request", async (_l, f, title) => {
    await readyUploadForm()
    pickFile(f)
    expect(await screen.findByText(title)).toBeInTheDocument()
    fireEvent.change(uploadCategory(), { target: { value: "plans" } })
    fireEvent.click(screen.getByRole("checkbox"))
    expect(screen.getByRole("button", { name: "Upload" })).toBeDisabled()
    expect(called("POST", "/uploads/init")).toHaveLength(0)
  })

  async function submitValid() {
    await readyUploadForm()
    pickFile(fileOf("Brief.pdf", 10))
    fireEvent.change(uploadCategory(), { target: { value: "plans" } })
    fireEvent.click(screen.getByRole("checkbox"))
    const button = screen.getByRole("button", { name: "Upload" })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
  }

  it("uploads: init with the attestation, then the presigned POST, then says it is being checked", async () => {
    await submitValid()
    expect(await screen.findByText(/It is being checked now/)).toBeInTheDocument()
    const init = called("POST", "/uploads/init")
    expect(init).toHaveLength(1)
    expect(JSON.parse(String(init[0].data))).toEqual({ filename: "Brief.pdf", size: 10, category: "plans", attested: true })
    expect(storageCalls).toHaveLength(1)
  })

  it.each([
    ["expired session (401)", { status: 401, data: { ok: false } } as Reply, "Your session has expired"],
    ["forbidden (403)", { status: 403, data: { ok: false } } as Reply, "Super-admin access is required"],
    ["uploads disabled (404)", { status: 404, data: { ok: false, error: "not found" } } as Reply, "Uploads are not enabled here"],
    ["network", "network" as Reply, "Could not reach the server"],
    ["server oversize (400)", { status: 400, data: { ok: false, error: "size must be between 1 and 26214400 bytes" } } as Reply, "File too large"],
    ["server wrong type (400)", { status: 400, data: { ok: false, error: "invalid filename or file type" } } as Reply, "File type or name not accepted"],
  ])("renders %s honestly", async (_l, reply, title) => {
    routes["POST /uploads/init"] = reply
    await submitValid()
    const alert = await screen.findByText(title)
    expect(alert.closest('[role="alert"]')).not.toBeNull()
    expect(storageCalls).toHaveLength(0)
  })

  it("renders a storage refusal honestly", async () => {
    storageReply = { status: 403, data: "<Error><Code>AccessDenied</Code></Error>" }
    await submitValid()
    expect(await screen.findByText("Storage refused the file")).toBeInTheDocument()
  })

  it("explains, and offers no form, when the category list is unavailable", async () => {
    routes["GET /whoami"] = { status: 200, data: { ok: true, email: "a", uploads: { ...UPLOADS_ON, categories: [], categoriesUnavailable: true } } }
    renderPage()
    expect(await screen.findByText(/category list could not be loaded/)).toBeInTheDocument()
    expect(screen.queryByLabelText("File")).toBeNull()
  })
})

describe("DocumentSearch — uploads status list", () => {
  it("shows every state in plain words, including no_text and quarantined with their reasons", async () => {
    renderPage()
    const notext = await screen.findByTestId("upload-u-notext")
    expect(within(notext).getByText("Published, no searchable text")).toBeInTheDocument()
    expect(within(notext).getByText(/found by name only/)).toBeInTheDocument()
    const quar = screen.getByTestId("upload-u-quar")
    expect(within(quar).getByText("Quarantined")).toBeInTheDocument()
    expect(within(quar).getByText(/looks like a secret.*Detected: generic-api-key/)).toBeInTheDocument()
    expect(within(quar).getByText(/b@example.com/)).toBeInTheDocument()
    expect(within(quar).getByText(/2025-12-13/)).toBeInTheDocument()
    expect(within(screen.getByTestId("upload-u-rej")).getByText("Macro-enabled Office files are not accepted.")).toBeInTheDocument()
    expect(within(screen.getByTestId("upload-u-scan")).getByText(/secret scan could not run/)).toBeInTheDocument()
    // Only published / no_text rows can be unpublished.
    expect(within(screen.getByTestId("upload-u-pub")).getByRole("button", { name: "Unpublish" })).toBeInTheDocument()
    expect(within(notext).getByRole("button", { name: "Unpublish" })).toBeInTheDocument()
    expect(within(quar).queryByRole("button", { name: "Unpublish" })).toBeNull()
  })

  it("a list failure is an error panel, never an empty list", async () => {
    routes["GET /uploads"] = { status: 503, data: { ok: false, error: "could not verify session" } }
    renderPage()
    expect(await screen.findByText(/uploads list could not be loaded/)).toBeInTheDocument()
    expect(screen.queryByText("Nothing has been uploaded yet.")).toBeNull()
  })

  it("an empty list says so", async () => {
    routes["GET /uploads"] = { status: 200, data: { ok: true, uploads: [] } }
    renderPage()
    expect(await screen.findByText("Nothing has been uploaded yet.")).toBeInTheDocument()
  })

  it("unpublish asks in the page (no browser dialog), and only Yes calls the route", async () => {
    const confirmSpy = jest.spyOn(window, "confirm")
    renderPage()
    const row = await screen.findByTestId("upload-u-pub")
    fireEvent.click(within(row).getByRole("button", { name: "Unpublish" }))
    fireEvent.click(within(row).getByRole("button", { name: "Cancel" }))
    expect(called("POST", "/uploads/u-pub/unpublish")).toHaveLength(0)
    fireEvent.click(within(row).getByRole("button", { name: "Unpublish" }))
    fireEvent.click(within(row).getByRole("button", { name: "Yes, unpublish" }))
    await waitFor(() => expect(called("POST", "/uploads/u-pub/unpublish")).toHaveLength(1))
    expect(confirmSpy).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })

  it("an unpublish refusal is shown on the row", async () => {
    routes["POST /uploads/u-pub/unpublish"] = { status: 409, data: { ok: false, error: "document is not published" } }
    renderPage()
    const row = await screen.findByTestId("upload-u-pub")
    fireEvent.click(within(row).getByRole("button", { name: "Unpublish" }))
    fireEvent.click(within(row).getByRole("button", { name: "Yes, unpublish" }))
    expect(await within(row).findByRole("alert")).toHaveTextContent("Already not published")
  })
})

describe("DocumentSearch — opening results", () => {
  it("an uploaded result opens through GET /open and hands the link to the browser; library results keep their link", async () => {
    const dl = jest.spyOn(docNavigation, "download").mockImplementation(() => {})
    renderPage()
    expect(await screen.findByRole("link", { name: "Library Plan.docx" })).toHaveAttribute("href", LIB_RESULT.url)
    expect(screen.queryByRole("link", { name: "Uploaded Brief.pdf" })).toBeNull()
    expect(screen.getByText(/Uploaded by uploader@example.com/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Open Uploaded Brief.pdf" }))
    await waitFor(() => expect(dl).toHaveBeenCalledWith("https://files.example.test/A.pdf?sig=1"))
    const open = calls.filter((c) => c.path === "/open")
    expect(open).toHaveLength(1)
    dl.mockRestore()
  })

  it.each([
    [{ status: 404, data: { ok: false, error: "not found" } } as Reply, "Document not available"],
    [{ status: 401, data: { ok: false } } as Reply, "Your session has expired"],
    [{ status: 403, data: { ok: false } } as Reply, "Super-admin access is required"],
  ])("an open failure is said, not swallowed (%j)", async (reply, text) => {
    const dl = jest.spyOn(docNavigation, "download").mockImplementation(() => {})
    routes["GET /open"] = reply
    renderPage()
    fireEvent.click(await screen.findByRole("button", { name: "Open Uploaded Brief.pdf" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(text)
    expect(dl).not.toHaveBeenCalled()
    dl.mockRestore()
  })

  it("warns when uploaded documents could not be searched", async () => {
    routes["GET /search"] = { status: 200, data: { ok: true, results: [LIB_RESULT], warnings: ["uploads index unavailable"] } }
    renderPage()
    expect(await screen.findByText(/Uploaded documents could not be searched just now/)).toBeInTheDocument()
  })
})

describe("docNavigation.download", () => {
  it("clicks a hidden anchor with the link and removes it", () => {
    const clicks: string[] = []
    const orig = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      clicks.push(this.href)
    }
    try {
      docNavigation.download("https://files.example.test/A.pdf?sig=1")
    } finally {
      HTMLAnchorElement.prototype.click = orig
    }
    expect(clicks).toEqual(["https://files.example.test/A.pdf?sig=1"])
    expect(document.querySelector('a[href^="https://files.example.test"]')).toBeNull()
  })
})

describe("DocumentSearch — fix-ups (CodeRabbit on #978)", () => {
  it("keeps an upload in flight: the file input is disabled, a change is ignored, and success still renders", async () => {
    let release: () => void = () => {}
    storageGate = new Promise<void>((r) => {
      release = r
    })
    await readyUploadForm()
    pickFile(fileOf("Brief.pdf", 10))
    fireEvent.change(uploadCategory(), { target: { value: "plans" } })
    fireEvent.click(screen.getByRole("checkbox"))
    const button = screen.getByRole("button", { name: "Upload" })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    await screen.findByText(/Uploading…/)
    await waitFor(() => expect(storageCalls).toHaveLength(1))
    const input = screen.getByLabelText("File")
    expect(input).toBeDisabled()
    // A change event that slips through (programmatic, or a race) must not reset the transfer.
    fireEvent.change(input, { target: { files: [fileOf("Other.pdf", 10)] } })
    release()
    expect(await screen.findByText(/It is being checked now/)).toBeInTheDocument()
    expect(called("POST", "/uploads/init")).toHaveLength(1)
  })

  it("re-submitting the same search fetches fresh results", async () => {
    renderPage()
    await screen.findByRole("link", { name: "Library Plan.docx" })
    expect(called("GET", "/search")).toHaveLength(1)
    fireEvent.click(screen.getByRole("button", { name: "Search" }))
    await waitFor(() => expect(called("GET", "/search")).toHaveLength(2))
  })

  it("an uploads list that is already published on first load does not re-run the search", async () => {
    renderPage()
    await screen.findByTestId("upload-u-pub")
    await new Promise((r) => setTimeout(r, 50))
    expect(called("GET", "/search")).toHaveLength(1)
  })

  it("shows a sub-megabyte limit without truncating it to 0 MB", async () => {
    routes["GET /whoami"] = { status: 200, data: { ok: true, email: "a", uploads: { ...UPLOADS_ON, maxBytes: 1000 } } }
    await readyUploadForm()
    expect(screen.getByText(/up to 1000 bytes\./)).toBeInTheDocument()
    pickFile(fileOf("Brief.pdf", 1001))
    expect(await screen.findByText(/The limit is 1000 bytes\./)).toBeInTheDocument()
  })
})
