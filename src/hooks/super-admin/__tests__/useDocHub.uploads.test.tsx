import type { ReactNode } from "react"
import { renderHook, waitFor, act } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios"
import { dochubKeys, newlySearchable, useDocHubUploads } from "@/hooks/super-admin/useDocHub"
import { dochubApi, type DocHubUpload } from "@/services/super-admin/dochub.service"

const getToken = jest.fn()
jest.mock("@/lib/storage", () => ({
  getToken: (...args: unknown[]) => getToken(...args),
}))

jest.mock("@/constants/dochub", () => ({
  ...jest.requireActual("@/constants/dochub"),
  DOCHUB_SEARCH_URL: "https://search.example.test",
}))

const row = (id: string, status: string): DocHubUpload => ({
  id,
  name: `${id}.pdf`,
  status,
  reason: "",
  category: "plans",
  uploader: "a@example.com",
  createdAt: 1,
})

let listed: Array<Record<string, unknown>> = []

beforeEach(() => {
  getToken.mockReset().mockResolvedValue("FAKE-TOKEN-hook-u7")
  dochubApi.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const response: AxiosResponse = {
      data: { ok: true, uploads: listed },
      status: 200,
      statusText: "",
      headers: {},
      config,
    }
    return response
  }
})

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const spy = jest.spyOn(qc, "invalidateQueries")
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  const hook = renderHook(() => useDocHubUploads(true), { wrapper })
  const searchInvalidations = () =>
    spy.mock.calls.filter(([f]) => JSON.stringify(f?.queryKey) === JSON.stringify([...dochubKeys.all, "search"])).length
  return { hook, searchInvalidations }
}

describe("newlySearchable", () => {
  it("is empty on the first snapshot, whatever it holds", () => {
    expect(newlySearchable(null, [row("a", "published"), row("b", "no_text")])).toEqual([])
  })

  it("names rows that entered published/no_text, including newly present ones", () => {
    const prev = [row("a", "ingesting"), row("b", "published"), row("c", "initiated")]
    const next = [row("a", "published"), row("b", "published"), row("c", "no_text"), row("d", "published"), row("e", "rejected")]
    expect(newlySearchable(prev, next)).toEqual(["a", "c", "d"])
  })
})

describe("useDocHubUploads — refreshing search after ingest", () => {
  it("invalidates the search queries when a row moves ingesting → published", async () => {
    listed = [{ id: "u1", name: "A.pdf", status: "ingesting" }]
    const { hook, searchInvalidations } = setup()
    await waitFor(() => expect(hook.result.current.data?.[0]?.status).toBe("ingesting"))
    expect(searchInvalidations()).toBe(0)
    listed = [{ id: "u1", name: "A.pdf", status: "published" }]
    await act(async () => {
      await hook.result.current.refetch()
    })
    await waitFor(() => expect(searchInvalidations()).toBe(1))
  })

  it("does not invalidate for a list already published on first load, nor on an unchanged refetch", async () => {
    listed = [{ id: "u1", name: "A.pdf", status: "published" }]
    const { hook, searchInvalidations } = setup()
    await waitFor(() => expect(hook.result.current.data?.[0]?.status).toBe("published"))
    await act(async () => {
      await hook.result.current.refetch()
    })
    expect(searchInvalidations()).toBe(0)
  })
})
