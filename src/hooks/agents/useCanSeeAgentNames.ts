import { useContext } from "react";
import { AuthContext } from "@/context/auth-context";
import { canSeeAgentNames } from "@/lib/agentNames";

/**
 * True only for the super-admin (see `canSeeAgentNames`).
 *
 * Reads `AuthContext` directly rather than through `useAuth()` so a surface
 * rendered without an `AuthProvider` (several component tests, any embed)
 * fails CLOSED — no specialist names — instead of throwing.
 */
export function useCanSeeAgentNames(): boolean {
  const ctx = useContext(AuthContext);
  return canSeeAgentNames(ctx?.user?.role ?? null);
}
