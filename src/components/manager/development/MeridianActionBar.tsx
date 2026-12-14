/**
 * The action row above a Meridian chat tile: New Chat, History, read-aloud and
 * Export, in the same order and with the same look as the user Home tile
 * (`HomeMeridianTile`). Bill, 2026-12-14: the practitioner/manager member page
 * and the user page are the same screen — they differ only in whose data the
 * conversation is about, which is decided by what the caller sends
 * (`surface` + `member_id`), never by this row.
 *
 * Purely presentational. Labels, handlers and the Export menu arrive as props,
 * so the caller keeps its own i18n namespace and its own grounding. Prep Me and
 * Documents are optional slots: a caller that has no member-scoped version of
 * them passes nothing and they do not render (no dead buttons).
 */
import type { ReactNode } from "react"
import { History, MessageSquarePlus, Volume2, VolumeX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface MeridianActionBarLabels {
  actions: string
  newChat: string
  history: string
  audioOn: string
  audioOff: string
}

export interface MeridianActionBarProps {
  labels: MeridianActionBarLabels
  testIdPrefix: string
  onNewChat: () => void
  newChatDisabled?: boolean
  historyOpen: boolean
  historyPanelId: string
  onToggleHistory: () => void
  audioOn: boolean
  onToggleAudio: () => void
  /** Rendered between History and the read-aloud toggle (Prep Me, Documents). */
  extraActions?: ReactNode
  /** The Export menu, rendered last. */
  exportMenu: ReactNode
  className?: string
}

export const ACTION_BUTTON_CLASS = "h-8 gap-1.5 px-2.5 text-xs"

export function MeridianActionBar({
  labels,
  testIdPrefix,
  onNewChat,
  newChatDisabled,
  historyOpen,
  historyPanelId,
  onToggleHistory,
  audioOn,
  onToggleAudio,
  extraActions,
  exportMenu,
  className,
}: MeridianActionBarProps) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-1.5 border-b border-slate-100 p-2", className)}
      role="toolbar"
      aria-label={labels.actions}
    >
      <Button
        size="sm"
        variant="outline"
        className={ACTION_BUTTON_CLASS}
        onClick={onNewChat}
        disabled={newChatDisabled}
        data-testid={`${testIdPrefix}-new-chat`}
      >
        <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
        {labels.newChat}
      </Button>

      <Button
        size="sm"
        variant="outline"
        className={ACTION_BUTTON_CLASS}
        onClick={onToggleHistory}
        aria-expanded={historyOpen}
        aria-controls={historyPanelId}
        data-testid={`${testIdPrefix}-history`}
      >
        <History className="h-3.5 w-3.5" aria-hidden="true" />
        {labels.history}
      </Button>

      {extraActions}

      <Button
        size="sm"
        variant="outline"
        className={ACTION_BUTTON_CLASS}
        onClick={onToggleAudio}
        aria-pressed={audioOn}
        aria-label={audioOn ? labels.audioOff : labels.audioOn}
        data-testid={`${testIdPrefix}-audio`}
      >
        {audioOn ? <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />}
      </Button>

      {exportMenu}
    </div>
  )
}
