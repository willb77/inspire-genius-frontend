/**
 * G-1: the between-session-tasks status read. Only `enabled === true` is ON; a
 * 404 (growth-service does not carry the route yet: the frontend reaches
 * staging-b at merge, the route at the next promote) is OFF; any other failure
 * is thrown, which the hook also reads as OFF.
 */
import { AxiosError, AxiosHeaders } from "axios"

const mockGet = jest.fn()
jest.mock("@/lib/agentApi", () => ({ getApi: () => ({ get: (...a: unknown[]) => mockGet(...a) }) }))

import { getBetweenSessionTasksEnabled } from "../betweenSessionTasks.service"

function httpError(status: number): AxiosError {
  const headers = new AxiosHeaders()
  return new AxiosError("fail", String(status), undefined, undefined, {
    status,
    statusText: "",
    headers,
    config: { headers },
    data: {},
  })
}

beforeEach(() => mockGet.mockReset())

describe("getBetweenSessionTasksEnabled", () => {
  it("reads growth-service's status route", async () => {
    mockGet.mockResolvedValue({ data: { status: true, data: { enabled: true } } })
    await getBetweenSessionTasksEnabled()
    expect(mockGet).toHaveBeenCalledWith("/v1/growth/switches/between-session-tasks")
  })

  it.each([
    [{ status: true, data: { enabled: true } }, true],
    [{ status: true, data: { enabled: false } }, false],
    [{ status: true, data: { enabled: "true" } }, false],
    [{ status: true, data: {} }, false],
    [undefined, false],
  ])("enabled only for a literal true (%j -> %s)", async (body, expected) => {
    mockGet.mockResolvedValue({ data: body })
    expect(await getBetweenSessionTasksEnabled()).toBe(expected)
  })

  it("reads a 404 as OFF", async () => {
    mockGet.mockRejectedValue(httpError(404))
    expect(await getBetweenSessionTasksEnabled()).toBe(false)
  })

  it.each([401, 403, 500])("throws on a %s rather than reading it as a decision", async (s) => {
    mockGet.mockRejectedValue(httpError(s))
    await expect(getBetweenSessionTasksEnabled()).rejects.toBeInstanceOf(AxiosError)
  })
})
