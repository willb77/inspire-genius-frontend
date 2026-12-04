import { getHomeWorkspaceLayoutEnabled } from "@/services/switches/homeWorkspaceLayout.service"
import { agentApi } from "@/lib/agentApi"

jest.mock("@/lib/agentApi", () => ({ agentApi: { get: jest.fn() } }))
const get = agentApi.get as jest.Mock

describe("getHomeWorkspaceLayoutEnabled (HOME-1, Dec 2026)", () => {
  it("reads the agent-engine switch route through agentApi", async () => {
    get.mockResolvedValueOnce({ data: { status: true, data: { enabled: true } } })
    await expect(getHomeWorkspaceLayoutEnabled()).resolves.toBe(true)
    expect(get).toHaveBeenCalledWith("/v1/agents/switches/home-workspace-layout")
  })

  it.each([
    ["off", { data: { enabled: false } }],
    ["a truthy non-boolean", { data: { enabled: "true" } }],
    ["no data", {}],
  ])("is false for %s", async (_l, body) => {
    get.mockResolvedValueOnce({ data: body })
    await expect(getHomeWorkspaceLayoutEnabled()).resolves.toBe(false)
  })

  it("lets an error through, for the hook to read as off", async () => {
    get.mockRejectedValueOnce(new Error("HTTP 404"))
    await expect(getHomeWorkspaceLayoutEnabled()).rejects.toThrow("HTTP 404")
  })
})
