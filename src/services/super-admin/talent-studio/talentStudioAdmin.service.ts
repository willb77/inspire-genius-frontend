import { agentApi } from "@/lib/agentApi";
import type {
  TalentStudioPerson,
  TalentStudioPersonChange,
  TalentStudioPersonState,
  TalentStudioRoleChange,
  TalentStudioState,
} from "@/types/super-admin/talent-studio";

/**
 * Talent Studio access admin (agent-engine).
 *
 * Mounted under `/v1/agents/` because that is the only prefix API Gateway
 * routes to the engine, so these go through `agentApi`. Every route needs a
 * verified super-admin who is also an approver for vertical entitlements; the
 * backend decides that — nothing here knows who anyone is.
 */
const BASE = "/v1/agents/admin/talent-studio";

const enc = encodeURIComponent;

export async function getTalentStudioState(): Promise<TalentStudioState> {
  const { data } = await agentApi.get<TalentStudioState>(BASE);
  return data;
}

export async function setTalentStudioRole(
  role: string,
  enabled: boolean,
): Promise<TalentStudioRoleChange> {
  const { data } = await agentApi.put<TalentStudioRoleChange>(`${BASE}/roles/${enc(role)}`, {
    enabled,
  });
  return data;
}

export async function getTalentStudioPerson(userId: string): Promise<TalentStudioPerson> {
  const { data } = await agentApi.get<TalentStudioPerson>(`${BASE}/users/${enc(userId)}`);
  return data;
}

export async function setTalentStudioPerson(
  userId: string,
  state: TalentStudioPersonState,
): Promise<TalentStudioPersonChange> {
  const { data } = await agentApi.put<TalentStudioPersonChange>(`${BASE}/users/${enc(userId)}`, {
    state,
  });
  return data;
}
