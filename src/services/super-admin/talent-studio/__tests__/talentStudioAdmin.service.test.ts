/**
 * @jest-environment jsdom
 */
import { agentApi } from "@/lib/agentApi";
import {
  getTalentStudioPerson,
  getTalentStudioState,
  setTalentStudioPerson,
  setTalentStudioRole,
} from "../talentStudioAdmin.service";

jest.mock("@/lib/agentApi", () => ({
  agentApi: { get: jest.fn(), put: jest.fn() },
}));

const api = agentApi as jest.Mocked<typeof agentApi>;
const ok = (data: unknown) => ({ data }) as never;
const BASE = "/v1/agents/admin/talent-studio";

describe("talentStudioAdmin.service — the engine, under /v1/agents/", () => {
  beforeEach(() => jest.clearAllMocks());

  it("reads the state, with no switch name anywhere", async () => {
    api.get.mockResolvedValueOnce(ok({ switch: "job_fit_v2" }));
    await expect(getTalentStudioState()).resolves.toEqual({ switch: "job_fit_v2" });
    expect(api.get).toHaveBeenCalledWith(BASE);
  });

  it("sets one role, sending only enabled, encoding the role", async () => {
    api.put.mockResolvedValueOnce(ok({ changed: true }));
    await setTalentStudioRole("company admin", true);
    expect(api.put).toHaveBeenCalledWith(`${BASE}/roles/company%20admin`, { enabled: true });
  });

  it("reads one person, encoding the id", async () => {
    api.get.mockResolvedValueOnce(ok({ user_id: "a/b" }));
    await getTalentStudioPerson("a/b");
    expect(api.get).toHaveBeenCalledWith(`${BASE}/users/a%2Fb`);
  });

  it("sets one person to default, on or off, sending only the state", async () => {
    api.put.mockResolvedValue(ok({ changed: true }));
    for (const state of ["default", "on", "off"] as const) {
      await setTalentStudioPerson("u1", state);
      expect(api.put).toHaveBeenLastCalledWith(`${BASE}/users/u1`, { state });
    }
  });
});
