import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from "axios"
import {
  DocHubError,
  checkUploadFile,
  dochubApi,
  dochubListUploads,
  dochubOpenUpload,
  dochubSearchPage,
  dochubStorageApi,
  dochubUnpublishUpload,
  dochubUpload,
  dochubWhoami,
} from "@/services/super-admin/dochub.service"

const getToken = jest.fn()
jest.mock("@/lib/storage", () => ({
  getToken: (...args: unknown[]) => getToken(...args),
}))

jest.mock("@/constants/dochub", () => ({
  ...jest.requireActual("@/constants/dochub"),
  DOCHUB_SEARCH_URL: "https://search.example.test/app",
}))

const TOKEN = "FAKE-TOKEN-upl-91af"
const MB = 1024 * 1024
const CFG = { types: ["pdf", "docx", "xlsx", "pptx", "txt", "md", "csv"], maxBytes: 25 * MB }

type Reply = { status: number; data?: unknown } | "network"
type Seen = { method: string; url: string; header: unknown; data: unknown; allHeaders: string }
let api: Seen[] = []
let storage: Seen[] = []
let apiReply: (cfg: InternalAxiosRequestConfig) => Reply = () => ({ status: 200, data: { ok: true } })
let storageReply: () => Reply = () => ({ status: 204, data: "" })

function adapterFor(list: Seen[], reply: (cfg: InternalAxiosRequestConfig) => Reply) {
  return async (config: InternalAxiosRequestConfig) => {
    const headers = AxiosHeaders.from(config.headers)
    list.push({
      method: (config.method ?? "get").toUpperCase(),
      url: config.baseURL ? dochubApi.getUri(config) : String(config.url),
      header: headers.get("x-ig-token"),
      data: config.data,
      allHeaders: JSON.stringify(headers.toJSON()),
    })
    const r = reply(config)
    if (r === "network") throw new AxiosError("Network Error", "ERR_NETWORK", config, {})
    const response: AxiosResponse = { data: r.data, status: r.status, statusText: "", headers: {}, config }
    if (r.status >= 400) throw new AxiosError(`status ${r.status}`, "ERR_BAD_RESPONSE", config, {}, response)
    return response
  }
}

beforeEach(() => {
  api = []
  storage = []
  getToken.mockReset().mockResolvedValue(TOKEN)
  apiReply = () => ({ status: 200, data: { ok: true } })
  storageReply = () => ({ status: 204, data: "" })
  dochubApi.defaults.adapter = adapterFor(api, (c) => apiReply(c))
  dochubStorageApi.defaults.adapter = adapterFor(storage, () => storageReply())
})

async function kindOf(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return "resolved"
  } catch (e) {
    expect(e).toBeInstanceOf(DocHubError)
    expect(JSON.stringify(e)).not.toContain(TOKEN)
    return (e as DocHubError).kind
  }
}

function fileOf(name: string, size: number): File {
  const f = new File(["x"], name)
  Object.defineProperty(f, "size", { value: size })
  return f
}

const path = (s: Seen) => new URL(s.url).pathname

describe("whoami — the uploads switch", () => {
  it("is null when the server sends no uploads block (the flag-off state)", async () => {
    apiReply = () => ({ status: 200, data: { ok: true, email: "sa@example.test" } })
    expect((await dochubWhoami()).uploads).toBeNull()
  })

  it("is null unless enabled is exactly true", async () => {
    apiReply = () => ({ status: 200, data: { ok: true, email: "a", uploads: { enabled: "true", categories: ["x"] } } })
    expect((await dochubWhoami()).uploads).toBeNull()
  })

  it("reads categories, limits and types when enabled", async () => {
    apiReply = () => ({
      status: 200,
      data: { ok: true, email: "a", uploads: { enabled: true, categories: ["plans", "_Review"], maxBytes: 1000, types: ["PDF", "md"] } },
    })
    expect((await dochubWhoami()).uploads).toEqual({
      categories: ["plans", "_Review"],
      categoriesUnavailable: false,
      maxBytes: 1000,
      types: ["pdf", "md"],
    })
  })

  it("falls back to the default types and limit, and carries categoriesUnavailable", async () => {
    apiReply = () => ({ status: 200, data: { ok: true, email: "a", uploads: { enabled: true, categoriesUnavailable: true, maxBytes: -1 } } })
    const u = (await dochubWhoami()).uploads
    expect(u?.categoriesUnavailable).toBe(true)
    expect(u?.categories).toEqual([])
    expect(u?.maxBytes).toBe(25 * MB)
    expect(u?.types).toEqual(CFG.types)
  })
})

describe("search page", () => {
  it("flags an unreadable uploads index from the response warnings", async () => {
    apiReply = () => ({ status: 200, data: { ok: true, results: [], warnings: ["uploads index unavailable"] } })
    expect(await dochubSearchPage({})).toEqual({ results: [], uploadsUnavailable: true })
  })

  it("no warnings → not flagged", async () => {
    apiReply = () => ({ status: 200, data: { ok: true, results: [] } })
    expect((await dochubSearchPage({})).uploadsUnavailable).toBe(false)
  })
})

describe("uploads list, open, unpublish", () => {
  it("lists uploads, normalising the rows", async () => {
    apiReply = () => ({
      status: 200,
      data: {
        ok: true,
        uploads: [
          { id: "u1", name: "A.pdf", status: "no_text", reason: "", category: "plans", uploader: "a@example.com", created_at: 1765584000 },
          { id: "", name: "dropped" },
          null,
        ],
      },
    })
    const rows = await dochubListUploads()
    expect(rows).toEqual([
      { id: "u1", name: "A.pdf", status: "no_text", reason: "", category: "plans", uploader: "a@example.com", createdAt: 1765584000 },
    ])
    expect(path(api[0])).toBe("/uploads")
    expect(api[0].header).toBe(TOKEN)
  })

  it("a 404 on the uploads list means uploads are disabled", async () => {
    apiReply = () => ({ status: 404, data: { ok: false, error: "not found" } })
    expect(await kindOf(dochubListUploads())).toBe("uploads-disabled")
  })

  it("a list without an uploads array is a server error, not an empty list", async () => {
    apiReply = () => ({ status: 200, data: { ok: true } })
    expect(await kindOf(dochubListUploads())).toBe("server")
  })

  it("open sends the id as a query parameter and returns the https link", async () => {
    apiReply = () => ({ status: 200, data: { ok: true, url: "https://files.example.test/x?sig=1", name: "A.pdf" } })
    expect(await dochubOpenUpload("abc")).toEqual({ url: "https://files.example.test/x?sig=1", name: "A.pdf" })
    const u = new URL(api[0].url)
    expect(u.pathname).toBe("/open")
    expect(u.searchParams.get("id")).toBe("abc")
    expect(api[0].url).not.toContain(TOKEN)
  })

  it("open: 404 → not-found; a non-https link → server", async () => {
    apiReply = () => ({ status: 404, data: { ok: false, error: "not found" } })
    expect(await kindOf(dochubOpenUpload("abc"))).toBe("not-found")
    apiReply = () => ({ status: 200, data: { ok: true, url: "javascript:alert(1)" } })
    expect(await kindOf(dochubOpenUpload("abc"))).toBe("server")
  })

  it("unpublish POSTs to the id's route; 409 → not-published; 404 → uploads-disabled", async () => {
    apiReply = () => ({ status: 200, data: { ok: true, id: "abc", status: "unpublished", recompactPending: true } })
    expect(await dochubUnpublishUpload("abc")).toEqual({ recompactPending: true })
    expect(api[0].method).toBe("POST")
    expect(path(api[0])).toBe("/uploads/abc/unpublish")
    expect(api[0].header).toBe(TOKEN)
    apiReply = () => ({ status: 409, data: { ok: false, error: "document is not published" } })
    expect(await kindOf(dochubUnpublishUpload("abc"))).toBe("not-published")
    apiReply = () => ({ status: 404, data: { ok: false, error: "not found" } })
    expect(await kindOf(dochubUnpublishUpload("abc"))).toBe("uploads-disabled")
  })
})

describe("checkUploadFile — client-side refusals", () => {
  it.each([
    ["a.pdf", 10, null],
    ["a.PDF", 10, null],
    ["a.exe", 10, "wrong-type"],
    ["noext", 10, "wrong-type"],
    ["a.doc", 10, "wrong-type"],
    ["a.pdf", 0, "empty-file"],
    ["a.pdf", 25 * MB, null],
    ["a.pdf", 25 * MB + 1, "oversize"],
  ])("%s (%d bytes) → %s", (name, size, kind) => {
    const r = checkUploadFile({ name, size }, CFG)
    expect(r ? r.kind : null).toBe(kind)
  })
})

describe("dochubUpload — init then the presigned POST", () => {
  const INIT = {
    ok: true,
    id: "11111111-1111-4111-8111-111111111111",
    post: { url: "https://storage.example.test/", fields: { key: "incoming/x/A.pdf", policy: "p", "x-amz-signature": "s" } },
  }

  it("refuses without attestation, a wrong type or an oversize file — before any request", async () => {
    expect(await kindOf(dochubUpload({ file: fileOf("A.pdf", 5), category: "plans", attested: false }, CFG))).toBe("attestation-required")
    expect(await kindOf(dochubUpload({ file: fileOf("A.exe", 5), category: "plans", attested: true }, CFG))).toBe("wrong-type")
    expect(await kindOf(dochubUpload({ file: fileOf("A.pdf", 26 * MB), category: "plans", attested: true }, CFG))).toBe("oversize")
    expect(api).toHaveLength(0)
    expect(storage).toHaveLength(0)
  })

  it("posts init with the attestation, then the fields plus the file (last) to storage, without the token", async () => {
    apiReply = () => ({ status: 200, data: INIT })
    const progress: number[] = []
    const out = await dochubUpload({ file: fileOf("A.pdf", 5), category: "plans", attested: true }, CFG, (p) => progress.push(p))
    expect(out).toEqual({ id: INIT.id })
    expect(api[0].method).toBe("POST")
    expect(path(api[0])).toBe("/uploads/init")
    expect(JSON.parse(String(api[0].data))).toEqual({ filename: "A.pdf", size: 5, category: "plans", attested: true })
    expect(storage).toHaveLength(1)
    expect(storage[0].method).toBe("POST")
    expect(storage[0].url).toBe("https://storage.example.test/")
    expect(storage[0].header).toBeFalsy()
    expect(storage[0].allHeaders).not.toContain(TOKEN)
    const form = storage[0].data as FormData
    const keys = Array.from(form.keys())
    expect(keys).toEqual(["key", "policy", "x-amz-signature", "file"])
    expect(progress[progress.length - 1]).toBe(100)
  })

  it.each([
    ["attestation required", "attestation-required"],
    ["invalid filename or file type", "wrong-type"],
    ["size must be between 1 and 26214400 bytes", "oversize"],
    ["category not allowed", "category-not-allowed"],
    ["invalid request body", "server"],
  ])("init 400 %j → %s", async (error, kind) => {
    apiReply = () => ({ status: 400, data: { ok: false, error } })
    expect(await kindOf(dochubUpload({ file: fileOf("A.pdf", 5), category: "plans", attested: true }, CFG))).toBe(kind)
    expect(storage).toHaveLength(0)
  })

  it.each([
    [{ status: 401, data: { ok: false } }, "expired"],
    [{ status: 403, data: { ok: false } }, "forbidden"],
    [{ status: 404, data: { ok: false, error: "not found" } }, "uploads-disabled"],
    ["network" as const, "network"],
    [{ status: 200, data: { ok: true, id: "x", post: { url: "http://insecure.example.test", fields: {} } } }, "server"],
  ])("init %j → %s", async (r, kind) => {
    apiReply = () => r
    expect(await kindOf(dochubUpload({ file: fileOf("A.pdf", 5), category: "plans", attested: true }, CFG))).toBe(kind)
  })

  it("storage failures: no response → network; EntityTooLarge → oversize; other refusal → storage", async () => {
    apiReply = () => ({ status: 200, data: INIT })
    const go = () => dochubUpload({ file: fileOf("A.pdf", 5), category: "plans", attested: true }, CFG)
    storageReply = () => "network"
    expect(await kindOf(go())).toBe("network")
    storageReply = () => ({ status: 400, data: "<Error><Code>EntityTooLarge</Code></Error>" })
    expect(await kindOf(go())).toBe("oversize")
    storageReply = () => ({ status: 403, data: "<Error><Code>AccessDenied</Code></Error>" })
    expect(await kindOf(go())).toBe("storage")
  })
})
