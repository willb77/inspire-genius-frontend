/**
 * The reading-level service goes to the agent engine (`agentApi`), on the
 * fixed "me" path, and unwraps the envelope.
 */
import { getReadingLevel, saveReadingLevel } from "../readingLevel.service"

const mockGet = jest.fn()
const mockPut = jest.fn()
jest.mock("@/lib/agentApi", () => ({
  agentApi: {
    get: (...a: unknown[]) => mockGet(...a),
    put: (...a: unknown[]) => mockPut(...a),
  },
}))

beforeEach(() => {
  mockGet.mockReset()
  mockPut.mockReset()
})

it("GETs /v1/agents/me/reading-level and unwraps data", async () => {
  mockGet.mockResolvedValue({ data: { status: true, data: { level: 2, enabled: true } } })
  await expect(getReadingLevel()).resolves.toEqual({ level: 2, enabled: true })
  expect(mockGet).toHaveBeenCalledWith("/v1/agents/me/reading-level")
})

it("PUTs the level, including null for reset", async () => {
  mockPut.mockResolvedValue({ data: { status: true, data: { level: null, enabled: true } } })
  await expect(saveReadingLevel({ level: null })).resolves.toEqual({ level: null, enabled: true })
  expect(mockPut).toHaveBeenCalledWith("/v1/agents/me/reading-level", { level: null })
})
