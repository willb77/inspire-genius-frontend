/**
 * GS-3 (Goals consolidation): "Your why", moved from the Discovery page onto Talk
 * it through under the compact layout (`goals_compact_layout` ON).
 *
 * The person's own stated-goal -> root pairs, written by `POST /why-ladder`
 * through the interview and read from the SAME session query the page already
 * reads (`useGoalSession`; no new request). Discovery was their only reader, so
 * without this row they would be shown nowhere once Discovery redirects here.
 *
 * Collapsed by default (the conversation stays first). Renders nothing at all
 * when there are no roots: no fixed example is ever shown in their place.
 */
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGoalSession } from "@/hooks/summit/useGoalSession";

export default function GoalsWhyRow() {
  const { t } = useTranslation("summitPages");
  const { data: session } = useGoalSession();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const roots = (session?.why_roots ?? []).filter((r) => r.root);
  if (roots.length === 0) return null;

  return (
    <section data-testid="goals-why-row" className="flex flex-col gap-2">
      <h2 className="text-[13px] font-bold">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-2 rounded-full border border-[#127A8A]/40 bg-white px-4 py-2 text-[13px] font-bold text-[#0B1B33] hover:bg-[#FBF7F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#127A8A] focus-visible:ring-offset-2"
        >
          {t("discovery.yourWhy", { defaultValue: "Your why" })}
          <span className="rounded-full bg-[#127A8A]/15 px-2 py-0.5 text-[11.5px] text-[#0E5F6B]">{roots.length}</span>
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </h2>
      <div id={panelId} hidden={!open} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        {roots.map((r, i) => (
          <div key={i} className="border-l-2 border-[#C88B1B] pl-3.5">
            <div className="text-[13px] text-[#13294B]/70">&ldquo;{r.stated_goal}&rdquo;</div>
            <div className="mt-1 flex items-start gap-2 text-[14.5px] font-semibold leading-snug text-[#0B1B33]">
              <Heart className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-[#A9720F]" aria-hidden />
              {r.root}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
