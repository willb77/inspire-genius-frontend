import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from "axios"
import { DocHubError, dochubApi, dochubSearch, dochubWhoami } from "@/services/super-admin/dochub.service"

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

const TOKEN = "FAKE-TOKEN-svc-7c1e"

type Reply = { status: number; data?: unknown } | "network"
type Seen = { url: string; header: unknown; allHeaders: string }
let seen: Seen[] = []
let reply: (cfg: InternalAxiosRequestConfig) => Reply = () => ({ status: 200, data: { ok: true, results: [] } })

beforeEach(() => {
  seen = []
  getToken.mockReset().mockResolvedValue(TOKEN)
  mockUrl = "https://search.example.test/app"
  dochubApi.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const headers = AxiosHeaders.from(config.headers)
    seen.push({
      url: dochubApi.getUri(config),
      header: headers.get("x-ig-token"),
      allHeaders: JSON.stringify(headers.toJSON()),
    })
    const r = reply(config)
    if (r === "network") throw new AxiosError("Network Error", "ERR_NETWORK", config, {})
    const response: AxiosResponse = { data: r.data, status: r.status, statusText: "", headers: {}, config }
    if (r.status >= 400) {
      throw new AxiosError(`Request failed with status code ${r.status}`, "ERR_BAD_RESPONSE", config, {}, response)
    }
    return response
  }
})

async function kindOf(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return "resolved"
  } catch (e) {
    expect(e).toBeInstanceOf(DocHubError)
    // The original AxiosError (whose config carries the token) must not survive into the error.
    expect(JSON.stringify(e)).not.toContain(TOKEN)
    expect(String((e as Error).message)).not.toContain(TOKEN)
    return (e as DocHubError).kind
  }
}

describe("dochub.service — the request", () => {
  it("sends the token in the x-ig-token header to the API base derived from the /app URL", async () => {
    reply = () => ({ status: 200, data: { ok: true, email: "sa@example.test" } })
    await expect(dochubWhoami()).resolves.toEqual({ email: "sa@example.test", uploads: null })
    expect(seen).toHaveLength(1)
    expect(seen[0].url).toBe("https://search.example.test/whoami")
    expect(seen[0].header).toBe(TOKEN)
  })

  it("never puts the token in the URL; sends only non-empty search fields", async () => {
    reply = () => ({ status: 200, data: { ok: true, results: [] } })
    await dochubSearch({ q: " onboarding plan ", category: "", type: "docx", author: "  ", since: "2026-01-01" })
    expect(seen[0].header).toBe(TOKEN)
    expect(seen[0].url).not.toContain(TOKEN)
    const u = new URL(seen[0].url)
    expect(u.origin + u.pathname).toBe("https://search.example.test/search")
    expect(Object.fromEntries(u.searchParams)).toEqual({ q: "onboarding plan", type: "docx", since: "2026-01-01" })
  })

  it("does not send the platform access-token header (DocHub reads only x-ig-token)", async () => {
    await dochubSearch({})
    expect(seen[0].allHeaders.toLowerCase()).not.toContain("access-token")
  })

  it("works with a bare API base too", async () => {
    mockUrl = "https://search.example.test"
    await dochubSearch({ q: "x" })
    expect(seen[0].url.startsWith("https://search.example.test/search?")).toBe(true)
  })

  it("makes no request at all on a tier without DocHub", async () => {
    mockUrl = ""
    expect(await kindOf(dochubSearch({}))).toBe("unconfigured")
    expect(seen).toHaveLength(0)
  })

  it("makes no request when there is no session token", async () => {
    getToken.mockResolvedValue(null)
    expect(await kindOf(dochubWhoami())).toBe("no-session")
    expect(seen).toHaveLength(0)
  })
})

describe("dochub.service — honest error kinds", () => {
  const cases: Array<[string, Reply, string]> = [
    ["401 → expired", { status: 401, data: { ok: false, error: "session expired" } }, "expired"],
    ["403 → forbidden", { status: 403, data: { ok: false, error: "super-admin access required" } }, "forbidden"],
    ["503 index → index-unavailable", { status: 503, data: { ok: false, error: "index unavailable" } }, "index-unavailable"],
    ["503 verify → verify-unavailable", { status: 503, data: { ok: false, error: "could not verify session" } }, "verify-unavailable"],
    ["500 → server", { status: 500, data: { ok: false, error: "internal error" } }, "server"],
    ["no response → network", "network", "network"],
    ["200 but ok:false → server", { status: 200, data: { ok: false } }, "server"],
    ["200 with no results array → server", { status: 200, data: { ok: true } }, "server"],
    ["200 with an HTML body → server", { status: 200, data: "<!doctype html>" }, "server"],
  ]
  it.each(cases)("%s", async (_label, r, kind) => {
    reply = () => r
    expect(await kindOf(dochubSearch({ q: "x" }))).toBe(kind)
  })
})
