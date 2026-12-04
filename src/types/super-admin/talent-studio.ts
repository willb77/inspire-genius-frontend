/**
 * Talent Studio access — shapes returned by the agent-engine routes
 * `/v1/agents/admin/talent-studio/*`. Raw JSON (no BaseApiResponse envelope).
 *
 * "Talent Studio" is one fixed platform switch; the backend never takes a
 * switch name, and neither does anything here.
 */
import type { AccessAdminEvent } from "@/types/super-admin/prism-access";

export type TalentStudioRole = { role: string; enabled: boolean };

export type TalentStudioRoleEvent = {
  id: string;
  action: string;
  role: string;
  actor_email: string;
  at: string | null;
  detail: Record<string, unknown>;
};

export type TalentStudioState = {
  switch: string;
  label: string;
  /** The tier-wide row is ON: everyone has it, whatever else says. */
  tier_wide: boolean;
  tier_wide_row_exists: boolean;
  /** Organisation ids that have it (managed by hand, not on this screen). */
  orgs: string[];
  /** Every role on the tier, and whether it is switched on for that role. */
  roles: TalentStudioRole[];
  listed_roles: string[];
  /** How many people carry a per-person On / Off override. */
  person_overrides: { on: number; off: number };
  history: TalentStudioRoleEvent[];
};

export type TalentStudioRoleChange = {
  changed: boolean;
  role: string;
  enabled: boolean;
  view: TalentStudioState;
};

/** "default" = no override: they follow the tier, their organisation and their role. */
export type TalentStudioPersonState = "default" | "on" | "off";

export type TalentStudioPerson = {
  user_id: string;
  email: string;
  switch: string;
  label: string;
  override: TalentStudioPersonState;
  /** What they would follow if they had no override. */
  follows: { tier: boolean; org: boolean; role: boolean };
  /** What the platform answers for them right now. */
  effective: boolean;
  history: AccessAdminEvent[];
};

export type TalentStudioPersonChange = {
  changed: boolean;
  state: TalentStudioPersonState;
  view: TalentStudioPerson;
};
