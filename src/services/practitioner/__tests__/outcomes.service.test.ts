const mockGet = jest.fn()
jest.mock("@/lib/agentApi", () => ({ getApi: () => ({ get: mockGet }) }))

import { getClientOutcomes, getPracticeOutcomes } from "../outcomes.service"

const httpError = (status: number) =>
  Object.assign(new Error(`http ${status}`), { isAxiosError: true, response: { status } })

beforeEach(() => mockGet.mockReset())

describe("outcomes.service", () => {
  it("calls the growth routes and unwraps the envelope", async () => {
    mockGet.mockResolvedValueOnce({ data: { data: { clientId: "c 1" } } })
    expect(await getClientOutcomes("c 1")).toEqual({ clientId: "c 1" })
    expect(mockGet).toHaveBeenCalledWith("/v1/growth/practitioner/clients/c%201/outcomes")
    mockGet.mockResolvedValueOnce({ data: { data: { clients: [] } } })
    await getPracticeOutcomes()
    expect(mockGet).toHaveBeenLastCalledWith("/v1/growth/practitioner/outcomes")
  })

  it("reads a 404 as feature off (null)", async () => {
    mockGet.mockRejectedValue(httpError(404))
    expect(await getClientOutcomes("c1")).toBeNull()
    expect(await getPracticeOutcomes()).toBeNull()
  })

  it.each([403, 500, 503])("throws on %s, so the UI shows a failure", async (status) => {
    mockGet.mockRejectedValue(httpError(status))
    await expect(getClientOutcomes("c1")).rejects.toThrow()
    await expect(getPracticeOutcomes()).rejects.toThrow()
  })

  it("throws on an envelope with no data rather than inventing an empty report", async () => {
    mockGet.mockResolvedValue({ data: {} })
    await expect(getPracticeOutcomes()).rejects.toThrow()
  })
})
