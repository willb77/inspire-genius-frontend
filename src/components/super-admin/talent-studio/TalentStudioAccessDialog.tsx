import { useState } from "react";
import type { JSX } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  talentStudioErrorMessage,
  useSetTalentStudioRole,
  useTalentStudioState,
} from "@/hooks/super-admin/talent-studio/useTalentStudioAdmin";

interface TalentStudioAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** "manager" → "Managers" is not safe for every role name, so show the role as stored. */
function roleLabel(role: string): string {
  return role;
}

/**
 * Talent Studio access by role. One switch per role the platform has: turning
 * it on gives everyone holding that role Talent Studio (Careers and Jobs, saved
 * jobs, skill match, team fit). Every change asks for a confirm naming the role,
 * because it moves everyone with that role at once, and is recorded in the
 * history. A person's own On / Off setting (in the person's entitlements)
 * always wins over a role. A read that fails is shown as a failure — never as
 * "off".
 */
export default function TalentStudioAccessDialog({
  open,
  onOpenChange,
}: TalentStudioAccessDialogProps): JSX.Element {
  const [pending, setPending] = useState<{ role: string; enabled: boolean } | null>(null);
  const query = useTalentStudioState(open);
  const setRole = useSetTalentStudioRole();
  const view = query.data;

  const close = (next: boolean): void => {
    onOpenChange(next);
    if (!next) setPending(null);
  };

  const confirm = (): void => {
    if (!pending) return;
    setRole.mutate(pending, { onSettled: () => setPending(null) });
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Talent Studio access</DialogTitle>
          <DialogDescription>
            Who gets Talent Studio, by role. A person&apos;s own setting, in their entitlements,
            overrides their role.
          </DialogDescription>
        </DialogHeader>

        {query.isLoading && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading Talent Studio access…
          </div>
        )}

        {query.isError && (
          <div role="alert" className="space-y-2 py-2 text-sm text-red-600">
            <p>
              {talentStudioErrorMessage(query.error, "Could not load Talent Studio access.")} This
              is not the same as it being off.
            </p>
            <Button size="sm" variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        )}

        {view && (
          <div className="space-y-4 py-2">
            {view.tier_wide && (
              <p
                role="status"
                className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm"
                data-testid="talent-studio-tier-wide"
              >
                Talent Studio is on for everyone on this platform. The role switches below change
                nothing for anyone except people switched off individually.
              </p>
            )}

            <ul className="divide-y rounded-md border" data-testid="talent-studio-roles">
              {view.roles.map(({ role, enabled }) => (
                <li key={role} className="px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm">
                      {roleLabel(role)}{" "}
                      <span
                        className="text-xs text-muted-foreground"
                        data-testid={`talent-studio-role-state-${role}`}
                      >
                        {enabled ? "On" : "Off"}
                      </span>
                    </span>
                    <Switch
                      checked={enabled}
                      disabled={setRole.isPending || pending !== null}
                      aria-label={`Talent Studio for ${roleLabel(role)}`}
                      onCheckedChange={(next) => setPending({ role, enabled: next })}
                      data-testid={`talent-studio-role-${role}`}
                    />
                  </div>
                  {pending?.role === role && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-sm text-muted-foreground">
                        Turn Talent Studio {pending.enabled ? "on" : "off"} for everyone with the{" "}
                        {roleLabel(role)} role?
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant={pending.enabled ? "default" : "destructive"}
                        onClick={confirm}
                        disabled={setRole.isPending}
                        data-testid={`talent-studio-role-confirm-${role}`}
                      >
                        {setRole.isPending ? (
                          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                        ) : null}
                        Confirm
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setPending(null)}
                        disabled={setRole.isPending}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            <p className="text-xs text-muted-foreground" data-testid="talent-studio-also">
              A role switched off here can still have Talent Studio another way:{" "}
              {view.tier_wide ? "it is on platform-wide" : "it is not on platform-wide"};{" "}
              {view.orgs.length} organisation{view.orgs.length === 1 ? "" : "s"} switched on
              separately; {view.person_overrides.on} {view.person_overrides.on === 1 ? "person" : "people"}{" "}
              switched on and {view.person_overrides.off}{" "}
              {view.person_overrides.off === 1 ? "person" : "people"} switched off individually.
            </p>

            {view.history.length > 0 && (
              <div className="border-t pt-3">
                <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">History</p>
                <ul className="space-y-1 text-xs text-muted-foreground">
                  {view.history.map((h) => (
                    <li key={h.id}>
                      {h.at ?? ""} — Talent Studio{" "}
                      {h.action === "talent_studio_role_on"
                        ? "turned on"
                        : h.action === "talent_studio_role_off"
                          ? "turned off"
                          : h.action}{" "}
                      for {h.role} by {h.actor_email}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
