import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from "axios"
import { DocHubError, dochubApi, dochubOpenLibrary } from "@/services/super-admin/dochub.service"

const getToken = jest.fn()
jest.mock("@/lib/storage", () => ({
  getToken: (...args: unknown[]) => getToken(...args),
}))

jest.mock("@/constants/dochub", () => ({
  ...jest.requireActual("@/constants/dochub"),
  DOCHUB_SEARCH_URL: "https://search.example.test/app",
}))

const TOKEN = "FAKE-TOKEN-lib-77c1"

type Reply = { status: number; data?: unknown } | "network"
let seen: Array<{ url: string; header: unknown }> = []
let reply: Reply = { status: 200, data: { ok: true, url: "https://files.example.test/A.docx?sig=1", expiresIn: 900, name: "A.docx" } }

beforeEach(() => {
  seen = []
  getToken.mockReset().mockResolvedValue(TOKEN)
  reply = { status: 200, data: { ok: true, url: "https://files.example.test/A.docx?sig=1", expiresIn: 900, name: "A.docx" } }
  dochubApi.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    seen.push({ url: dochubApi.getUri(config), header: AxiosHeaders.from(config.headers).get("x-ig-token") })
    if (reply === "network") throw new AxiosError("Network Error", "ERR_NETWORK", config, {})
    const response: AxiosResponse = { data: reply.data, status: reply.status, statusText: "", headers: {}, config }
    if (reply.status >= 400) throw new AxiosError(`status ${reply.status}`, "ERR_BAD_RESPONSE", config, {}, response)
    return response
  }
})

async function kindOf(status: number, data?: unknown): Promise<DocHubError> {
  reply = { status, data }
  const err = await dochubOpenLibrary("docs/a.docx").catch((e: unknown) => e)
  expect(err).toBeInstanceOf(DocHubError)
  return err as DocHubError
}

describe("dochubOpenLibrary", () => {
  it("GETs /open-library with the token header and returns the link and name", async () => {
    await expect(dochubOpenLibrary("docs/plans/Plan.docx")).resolves.toEqual({
      url: "https://files.example.test/A.docx?sig=1",
      name: "A.docx",
    })
    expect(seen).toHaveLength(1)
    const u = new URL(seen[0].url)
    expect(u.pathname).toBe("/open-library")
    expect(u.searchParams.get("path")).toBe("docs/plans/Plan.docx")
    expect(seen[0].header).toBe(TOKEN)
    expect(seen[0].url).not.toContain(TOKEN)
  })

  it.each([
    "Q4 plan #2 (final).docx",
    "What? 100% + more & less.pdf",
    "folder/with space/file.xlsx",
    "Résumé–日本語.docx",
    "Inspires Genius, Inc..pdf",
  ])("percent-encodes the path so %s round-trips and cannot add parameters", async (path) => {
    await dochubOpenLibrary(path)
    const raw = seen[0].url
    const query = raw.slice(raw.indexOf("?") + 1)
    expect(query).toBe(`path=${encodeURIComponent(path)}`)
    const u = new URL(raw)
    expect([...u.searchParams.keys()]).toEqual(["path"])
    expect(u.searchParams.get("path")).toBe(path)
    expect(u.hash).toBe("")
  })

  it("401 is an expired session", async () => {
    expect((await kindOf(401)).kind).toBe("expired")
  })
  it("403 is library-forbidden", async () => {
    expect((await kindOf(403)).kind).toBe("library-forbidden")
  })
  it("404 'no longer available' is library-not-found", async () => {
    expect((await kindOf(404, { ok: false, error: "That document is no longer available." })).kind).toBe("library-not-found")
  })
  it("404 'The copy is not available' is library-copy-missing", async () => {
    expect((await kindOf(404, { ok: false, error: "The copy is not available" })).kind).toBe("library-copy-missing")
  })
  it("404 with no recognised body is library-not-found, never unpublish wording", async () => {
    const e = await kindOf(404, { ok: false, error: "not found" })
    expect(e.kind).toBe("library-not-found")
    expect(e.message).not.toMatch(/unpublish/i)
  })
  it("409 is library-no-copy, NOT not-published", async () => {
    const e = await kindOf(409, { ok: false, error: "no private copy of this document yet" })
    expect(e.kind).toBe("library-no-copy")
    expect(e.kind).not.toBe("not-published")
  })
  it("503 is library-unavailable", async () => {
    expect((await kindOf(503, { ok: false, error: "retry" })).kind).toBe("library-unavailable")
  })
  it("another status is a server error carrying its body text", async () => {
    const e = await kindOf(500, { ok: false, error: "boom" })
    expect(e.kind).toBe("server")
    expect(e.message).toBe("boom")
  })
  it("no response is a network error", async () => {
    reply = "network"
    await expect(dochubOpenLibrary("a.pdf")).rejects.toMatchObject({ kind: "network" })
  })
  it("a non-https link in a 200 is refused", async () => {
    reply = { status: 200, data: { ok: true, url: "javascript:alert(1)", name: "x" } }
    await expect(dochubOpenLibrary("a.pdf")).rejects.toMatchObject({ kind: "server" })
  })
  it("returns an empty name when the server sends none", async () => {
    reply = { status: 200, data: { ok: true, url: "https://files.example.test/x" } }
    await expect(dochubOpenLibrary("a.pdf")).resolves.toEqual({ url: "https://files.example.test/x", name: "" })
  })
  it("no token means no request", async () => {
    getToken.mockResolvedValue(null)
    await expect(dochubOpenLibrary("a.pdf")).rejects.toMatchObject({ kind: "no-session" })
    expect(seen).toHaveLength(0)
  })
})
