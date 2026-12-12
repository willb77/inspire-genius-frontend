/**
 * rehearse-retry: the answers request carries `retry: true` ONLY when retrying.
 * A normal answer's body must stay exactly `{ answer }` — an engine that
 * predates retries never sees a field it does not know.
 */
const api = { get: jest.fn(), post: jest.fn() }
jest.mock("@/lib/agentApi", () => ({ getApi: () => api }))

import { answerRehearsalQuestion } from "@/services/direction-setting/rehearsal.service"

const URL = "/v1/agents/direction-setting/rehearsal/sessions/reh-1/answers"

beforeEach(() => {
  jest.clearAllMocks()
  api.post.mockResolvedValue({ data: { status: true, data: null } })
})

it("sends only the answer on a normal answer — no retry field at all", async () => {
  await answerRehearsalQuestion("reh-1", "We shipped it.")
  expect(api.post).toHaveBeenCalledWith(URL, { answer: "We shipped it." })
  expect(Object.keys(api.post.mock.calls[0][1])).toEqual(["answer"])
})

it("does not send retry: false either", async () => {
  await answerRehearsalQuestion("reh-1", "", { retry: false })
  expect(api.post).toHaveBeenCalledWith(URL, { answer: "" })
})

it("sends retry: true when retrying, and still no question id", async () => {
  await answerRehearsalQuestion("reh-1", "Second go.", { retry: true })
  expect(api.post).toHaveBeenCalledWith(URL, { answer: "Second go.", retry: true })
})
