import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { toast } from "sonner";
import {
  getTalentStudioPerson,
  getTalentStudioState,
  setTalentStudioPerson,
  setTalentStudioRole,
} from "@/services/super-admin/talent-studio/talentStudioAdmin.service";
import { prismAccessErrorMessage } from "@/hooks/super-admin/prism-access/usePrismAccessAdmin";
import type {
  TalentStudioPerson,
  TalentStudioPersonChange,
  TalentStudioPersonState,
  TalentStudioRoleChange,
  TalentStudioState,
} from "@/types/super-admin/talent-studio";

type ApiError = AxiosError<{ detail?: unknown; message?: string }>;

const ROOT_KEY = ["super-admin", "talent-studio"] as const;
const STATE_KEY = [...ROOT_KEY, "state"] as const;
const personKey = (id: string) => [...ROOT_KEY, "person", id] as const;
/** The per-person vertical entitlements view shares one history list with this. */
const ENTITLEMENTS_KEY = ["super-admin", "vertical-entitlements"] as const;

/** The server's message for a failed call (same reader as the other access controls). */
export const talentStudioErrorMessage = prismAccessErrorMessage;

export function useTalentStudioState(enabled = true) {
  return useQuery<TalentStudioState, ApiError>({
    queryKey: STATE_KEY,
    queryFn: getTalentStudioState,
    enabled,
    // An access setting: never show a cached answer.
    staleTime: 0,
    retry: false,
  });
}

type RoleVars = { role: string; enabled: boolean };

export function useSetTalentStudioRole() {
  const queryClient = useQueryClient();
  return useMutation<TalentStudioRoleChange, ApiError, RoleVars>({
    mutationFn: ({ role, enabled }) => setTalentStudioRole(role, enabled),
    onSuccess: (result, { role, enabled }) => {
      queryClient.setQueryData(STATE_KEY, result.view);
      toast.success(
        result.changed
          ? `Talent Studio ${enabled ? "turned on" : "turned off"} for ${role}.`
          : `Talent Studio was already ${enabled ? "on" : "off"} for ${role}.`,
      );
    },
    onError: (error) => {
      toast.error(talentStudioErrorMessage(error, "Could not change Talent Studio access."));
      queryClient.invalidateQueries({ queryKey: STATE_KEY });
    },
  });
}

export function useTalentStudioPerson(userId: string | null | undefined, enabled = true) {
  return useQuery<TalentStudioPerson, ApiError>({
    queryKey: personKey(userId ?? ""),
    queryFn: () => getTalentStudioPerson(userId as string),
    enabled: enabled && !!userId,
    staleTime: 0,
    retry: false,
  });
}

type PersonVars = { userId: string; state: TalentStudioPersonState };

export function useSetTalentStudioPerson() {
  const queryClient = useQueryClient();
  return useMutation<TalentStudioPersonChange, ApiError, PersonVars>({
    mutationFn: ({ userId, state }) => setTalentStudioPerson(userId, state),
    onSuccess: (result, { userId }) => {
      queryClient.setQueryData(personKey(userId), result.view);
      // Counts on the role card and the person's entitlement history both moved.
      queryClient.invalidateQueries({ queryKey: STATE_KEY });
      queryClient.invalidateQueries({ queryKey: ENTITLEMENTS_KEY });
      toast.success(
        result.changed ? "Talent Studio access updated." : "That was already the setting.",
      );
    },
    onError: (error, { userId }) => {
      toast.error(talentStudioErrorMessage(error, "Could not change Talent Studio access."));
      queryClient.invalidateQueries({ queryKey: personKey(userId) });
    },
  });
}
