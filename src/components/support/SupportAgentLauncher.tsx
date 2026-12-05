/**
 * SupportAgentLauncher — the always-available Help & Support button.
 *
 * WHY A GLOBAL LAUNCHER RATHER THAN A BUTTON PER PAGE
 * ---------------------------------------------------
 * Per-page triggers are a standing trap here: the app runs two generations of
 * most user pages (Home/HomeV2, Dashboard/DashboardV2, Help/HelpV2) behind
 * `surfaceFlags`, and the V2 set is the DEFAULT. A trigger added to the classic
 * page is invisible to nearly every real user, and nothing in a build, a test
 * or a bundle grep catches it — the code ships, it just is not on the page the
 * route resolves to. That is exactly how #442 shipped triggers users could not
 * reach.
 *
 * Rendering once from `SupportAgentProvider` sidesteps the whole class of bug:
 * whatever the surface resolver picks, the launcher is outside it.
 *
 * GLYPH
 * The universal information "i" (2026-09-04, request), not the life-buoy it
 * carried before. This is the ONLY Ask Meridian control most users ever see:
 * `AskMeridianButton` renders on `/dashboard` alone, and a trigger on any
 * classic page is unreachable because the V2 surfaces are the default. So the
 * glyph on THIS button is what "the Ask Meridian button" looks like on all
 * pages — changing the component with that name changed one page.
 *
 * POSITION — two variants
 * `header` (HELP-1, 2026-12-05, request): rendered by `UserTopHeader` between
 * the language switcher and the notification bell, sized to the bell's hit
 * area. `SidebarScaffold` mounts the provider with `showLauncher={false}` and
 * the header inside it, so every page that had the floating button has the
 * header one instead — the provider and the header are both mounted only by
 * SidebarScaffold. The header button stays put while the popup is open (the
 * popup no longer competes with it for the corner) and reports the state via
 * `aria-expanded`.
 *
 * `floating` (the default, kept for any surface that mounts the provider on its
 * own): `bottom-6 right-24` deliberately, NOT `right-6` — AlexFloating already
 * owns `bottom-6 right-6` (z-30) and VoiceDeskWidget claims the same spot at
 * z-50. It hides while the popup is open, since the popup itself occupies the
 * bottom-right corner.
 */
import { Info } from "lucide-react";

import { cn } from "@/lib/utils";
import { useSupportAgent } from "@/context/useSupportAgent";
import { useTranslation } from "react-i18next";

export type SupportAgentLauncherProps = {
  className?: string;
  variant?: "floating" | "header";
};

export default function SupportAgentLauncher({ className, variant = "floating" }: SupportAgentLauncherProps) {
  const { t } = useTranslation("accountUi")
  const { isOpen, open, toggle } = useSupportAgent();
  const label = t("supportAgentLauncher.openHelpSupportAssistant", { defaultValue: "Open Help & Support assistant" });
  const title = t("supportAgentLauncher.helpSupport", { defaultValue: "Help & Support" });

  if (variant === "header") {
    // Same hit area as NotificationBell (h-11 w-11, md:h-9 md:w-9); the blue
    // disc inside is the launcher's own colour, scaled to the bell glyph.
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-expanded={isOpen}
        title={title}
        data-testid="support-agent-launcher"
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-ig-icon-hover md:h-9 md:w-9",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
          className,
        )}
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm transition-colors hover:bg-blue-700">
          <Info className="size-4" />
        </span>
      </button>
    );
  }

  // The popup owns the corner while it is up.
  if (isOpen) return null;

  return (
    <button
      type="button"
      onClick={open}
      aria-label={label}
      title={title}
      data-testid="support-agent-launcher"
      className={cn(
        "fixed bottom-6 right-24 z-40",
        "flex items-center justify-center size-12 rounded-full",
        "bg-blue-600 text-white shadow-lg",
        "transition-all duration-200 hover:bg-blue-700 active:scale-95",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2",
        className,
      )}
    >
      <Info className="size-5" />
    </button>
  );
}
