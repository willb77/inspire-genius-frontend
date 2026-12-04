import type { JSX } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  talentStudioErrorMessage,
  useSetTalentStudioPerson,
  useTalentStudioPerson,
} from "@/hooks/super-admin/talent-studio/useTalentStudioAdmin";
import type { TalentStudioPersonState } from "@/types/super-admin/talent-studio";

interface TalentStudioPersonControlProps {
  userId: string;
  enabled: boolean;
}

const OPTIONS: { state: TalentStudioPersonState; label: string }[] = [
  { state: "default", label: "Default" },
  { state: "on", label: "On" },
  { state: "off", label: "Off" },
];

/**
 * One person's Talent Studio setting: Default (they follow the platform, their
 * organisation and their role), On, or Off. Off beats everything else. Shows
 * what the platform answers for them now, and why. Every state is its own text;
 * a read that fails is a failure with a retry, never "Off".
 */
export default function TalentStudioPersonControl({
  userId,
  enabled,
}: TalentStudioPersonControlProps): JSX.Element {
  const query = useTalentStudioPerson(userId, enabled);
  const set = useSetTalentStudioPerson();
  const view = query.data;

  const follows = view
    ? [view.follows.tier && "the platform-wide setting", view.follows.org && "their organisation", view.follows.role && "their role"].filter(
        Boolean,
      )
    : [];

  return (
    <section className="space-y-2 rounded-md border p-3" data-testid="talent-studio-person">
      <h4 className="text-sm font-medium">Talent Studio</h4>

      {query.isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading Talent Studio access…
        </div>
      )}

      {query.isError && (
        <div role="alert" className="space-y-2 text-sm text-red-600">
          <p>
            {talentStudioErrorMessage(query.error, "Could not load their Talent Studio access.")}{" "}
            This is not the same as it being off.
          </p>
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      )}

      {view && (
        <>
          <div role="radiogroup" aria-label="Talent Studio setting" className="flex gap-2">
            {OPTIONS.map(({ state, label }) => (
              <Button
                key={state}
                type="button"
                size="sm"
                role="radio"
                aria-checked={view.override === state}
                variant={view.override === state ? "default" : "outline"}
                disabled={set.isPending}
                onClick={() => {
                  if (view.override !== state) set.mutate({ userId, state });
                }}
                data-testid={`talent-studio-person-${state}`}
              >
                {label}
              </Button>
            ))}
          </div>
          <p className="text-sm" data-testid="talent-studio-person-effective">
            {view.effective ? "They have Talent Studio" : "They do not have Talent Studio"}
            {view.override === "on" && " — switched on for them individually."}
            {view.override === "off" && " — switched off for them individually."}
            {view.override === "default" &&
              (follows.length > 0
                ? ` — following ${follows.join(", ")}.`
                : " — nothing switches it on for them.")}
          </p>
          {view.override === "off" && follows.length > 0 && (
            <p className="text-xs text-muted-foreground" data-testid="talent-studio-person-blocked">
              Without this, they would have it through {follows.join(", ")}.
            </p>
          )}
        </>
      )}
    </section>
  );
}
