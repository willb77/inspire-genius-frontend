import { ROLES } from "@/constants/routes";
import type { ChatMessage } from "@/types/chat";

/**
 * Meridian is the only voice a user meets. The specialist agents behind her
 * (the names in `agent`, `contributingAgents`, `agent_name`, …) are internal
 * routing detail, shown to the super-admin for diagnosis and to nobody else.
 */
export function canSeeAgentNames(role: string | null | undefined): boolean {
  return (role ?? "").toLowerCase() === ROLES.SUPER_ADMIN;
}

/**
 * Copy of a conversation with the routed-specialist fields removed, for the
 * transcript exports: without `agent` the exporters fall back to "Meridian" as
 * the speaker, and without `contributingAgents` they print no agent list.
 */
export function stripAgentNames(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((m) => {
    if (m.kind !== "text") return m;
    const rest = { ...m };
    delete rest.agent;
    delete rest.contributingAgents;
    return rest;
  });
}
