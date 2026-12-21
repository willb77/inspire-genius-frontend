import { getFitComponents, getGoalsWiring } from "@/services/job-fit/components.service"
import { getJobFitComponentsEnabled } from "@/services/switches/jobFitComponents.service"
import { agentApi } from "@/lib/agentApi"

jest.mock("@/lib/agentApi", () => ({ agentApi: { get: jest.fn(), post: jest.fn() } }))
const get = agentApi.get as jest.Mock
const post = agentApi.post as jest.Mock

beforeEach(() => jest.clearAllMocks())

test("components: one batch is exactly the request it always was, envelope unwrapped", async () => {
  post.mockResolvedValueOnce({ data: { status: true, data: { jobs: { j0: { status: "not_found" } } } } })
  const jobs = Array.from({ length: 50 }, (_, i) => ({ jobId: `j${i}`, fitScore: 50 }))
  await expect(getFitComponents(jobs)).resolves.toEqual({ jobs: { j0: { status: "not_found" } } })
  expect(post).toHaveBeenCalledTimes(1)
  expect(post).toHaveBeenCalledWith("/v1/agents/job-fit/components", { jobs })
})

test("components (CF-5): more than 50 roles go in batches of at most 50 and the answers are merged", async () => {
  post.mockImplementation(async (_url: string, body: { jobs: { jobId: string }[] }) => ({
    data: {
      status: true,
      data: {
        mode: "overall",
        weights: { prism: 1 },
        engineVersion: "v",
        jobs: Object.fromEntries(body.jobs.map((j) => [j.jobId, { status: "not_found" }])),
      },
    },
  }))
  const jobs = Array.from({ length: 51 }, (_, i) => ({ jobId: `j${i}`, fitScore: 50 }))
  const out = await getFitComponents(jobs)
  const sizes = post.mock.calls.map((c) => c[1].jobs.length)
  expect(sizes).toEqual([50, 1])
  expect(Math.max(...sizes)).toBeLessThanOrEqual(50)
  expect(Object.keys(out.jobs)).toHaveLength(51) // nothing dropped: the 51st is there too
  expect(out.mode).toBe("overall")
})

test("components (CF-5): 120 roles make three batches (50, 50, 20) and 100 make exactly two", async () => {
  post.mockImplementation(async (_u: string, body: { jobs: { jobId: string }[] }) => ({
    data: { status: true, data: { jobs: Object.fromEntries(body.jobs.map((j) => [j.jobId, { status: "not_found" }])) } },
  }))
  const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ jobId: `j${i}` }))
  await getFitComponents(mk(120))
  expect(post.mock.calls.map((c) => c[1].jobs.length)).toEqual([50, 50, 20])
  post.mockClear()
  await getFitComponents(mk(100))
  expect(post.mock.calls.map((c) => c[1].jobs.length)).toEqual([50, 50])
})

test("components (CF-5): if any batch fails the whole read fails (no half-merged answer)", async () => {
  post.mockResolvedValueOnce({ data: { status: true, data: { jobs: {} } } })
  post.mockRejectedValueOnce(new Error("500"))
  const jobs = Array.from({ length: 60 }, (_, i) => ({ jobId: `j${i}` }))
  await expect(getFitComponents(jobs)).rejects.toThrow("500")
})

test("wiring: reads the goals route", async () => {
  get.mockResolvedValueOnce({ data: { status: true, data: { goals: [] } } })
  await expect(getGoalsWiring()).resolves.toEqual({ goals: [] })
  expect(get).toHaveBeenCalledWith("/v1/agents/goals/wiring")
})

test.each([
  ["on", { data: { enabled: true } }, true],
  ["off", { data: { enabled: false } }, false],
  ["truthy non-boolean", { data: { enabled: 1 } }, false],
  ["no data", {}, false],
])("switch: %s", async (_l, body, expected) => {
  get.mockResolvedValueOnce({ data: body })
  await expect(getJobFitComponentsEnabled()).resolves.toBe(expected)
  expect(get).toHaveBeenCalledWith("/v1/agents/switches/job-fit-components")
})
