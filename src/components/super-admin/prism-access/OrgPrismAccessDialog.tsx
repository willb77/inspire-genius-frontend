import { useState } from "react";
import type { JSX } from "react";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  prismAccessErrorMessage,
  useOrgPrismAccess,
  useSetOrgPrismAccess,
} from "@/hooks/super-admin/prism-access/usePrismAccessAdmin";
import { Prism } from "@/components/shared/Prism";

export type OrgPrismAccessTarget = { id: string; name: string };

interface OrgPrismAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: OrgPrismAccessTarget | null;
}

/**
 * Organizations list → Action → "PRISM survey access".
 *
 * The same organisation switch as Organization view → Details, reached from the
 * list. It reads and writes through the same hooks, so the two cannot disagree.
 *
 * Authorising is a blanket grant — every current and future member may then
 * request a survey without an individual approval — so it takes a second,
 * named confirmation. Removing it only restores the approval requirement, so it
 * is a single click. The menu item that opens this is shown to approvers only;
 * the backend enforces the same gate.
 */
export default function OrgPrismAccessDialog({
  open,
  onOpenChange,
  target,
}: OrgPrismAccessDialogProps): JSX.Element {
  const orgId = target?.id ?? null;
  const query = useOrgPrismAccess(orgId, open && !!orgId);
  const setAccess = useSetOrgPrismAccess();
  const [confirming, setConfirming] = useState(false);

  const close = (next: boolean): void => {
    if (!next) setConfirming(false);
    onOpenChange(next);
  };

  const who = target?.name?.trim() || "this organisation";
  const data = query.data;
  const listed = data?.listed === true;
  const busy = setAccess.isPending || query.isLoading;

  const change = (next: boolean): void => {
    if (!orgId) return;
    setAccess.mutate(
      { orgId, listed: next },
      { onSettled: () => setConfirming(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <Prism /> survey access — {who}
          </DialogTitle>
          <DialogDescription>
            Whether members of this organisation may request a <Prism /> survey without an
            individual approval.
          </DialogDescription>
        </DialogHeader>

        {query.isLoading && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading access…
          </div>
        )}

        {query.isError && (
          <div role="alert" className="space-y-2 py-2 text-sm text-red-600">
            <p>{prismAccessErrorMessage(query.error, "Could not read this organisation's access.")}</p>
            <Button size="sm" variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        )}

        {data && (
          <div className="space-y-4 py-2">
            <p
              className={
                "rounded-md border p-3 text-sm " +
                (listed ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50")
              }
              data-testid="org-prism-access-summary"
            >
              {listed
                ? `Authorised. Every member of ${who} may request a PRISM survey.`
                : `Not authorised. Members of ${who} need an individual approval to request a PRISM survey.`}
            </p>

            {data.tier && (
              <p className="text-sm text-muted-foreground" data-testid="org-prism-access-tier">
                The whole environment is switched on, so everyone may request a survey today.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              {!listed && !confirming && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setConfirming(true)}
                  disabled={busy}
                  data-testid="org-prism-access-authorise"
                >
                  <ShieldCheck className="mr-1.5 h-4 w-4" />
                  Authorise whole organisation
                </Button>
              )}

              {!listed && confirming && (
                <>
                  <span className="text-sm text-muted-foreground">
                    Every current and future member of {who} will be able to request a PRISM
                    survey without an individual approval. Continue?
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => change(true)}
                    disabled={busy}
                    data-testid="org-prism-access-confirm"
                  >
                    {setAccess.isPending ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : null}
                    Confirm authorise
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirming(false)}
                    disabled={busy}
                  >
                    Cancel
                  </Button>
                </>
              )}

              {listed && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  onClick={() => change(false)}
                  disabled={busy}
                  data-testid="org-prism-access-remove"
                >
                  {setAccess.isPending ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldOff className="mr-1.5 h-4 w-4" />
                  )}
                  Remove organisation authorisation
                </Button>
              )}
            </div>

            {listed && (
              <p className="text-xs text-muted-foreground">
                Removing it does not revoke anyone approved individually.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
