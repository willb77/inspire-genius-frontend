import { useTranslation } from "react-i18next"
import { FastForward, Pause, Play, Rewind, SkipForward, X } from "lucide-react"
import { Button } from "@/components/ui/button"

/**
 * Playback bar for the client-card panel: back 5s, pause/resume, forward 5s, skip
 * sentence, cancel, and "n queued". Presentational only: it owns no audio. It is
 * shown by the panel only while a reply is being read.
 * DEBT: the full chat has its own copy of this bar; unify later (not in this change).
 */
export type ReplyAudioBarProps = {
  isPaused: boolean
  queueLength: number
  onRewind: () => void
  onTogglePause: () => void
  onForward: () => void
  onSkip: () => void
  onCancel: () => void
}

export function ReplyAudioBar({ isPaused, queueLength, onRewind, onTogglePause, onForward, onSkip, onCancel }: ReplyAudioBarProps) {
  const { t } = useTranslation("managerPages")
  const btn = "h-7 w-7 p-0"
  return (
    <div
      role="group"
      aria-label={t("meridianDevelopmentPanel.audioBar", { defaultValue: "Reply audio controls" })}
      className="flex items-center gap-1 border-b border-slate-100 px-2 py-1"
      data-testid="member-meridian-audio-bar"
    >
      <Button type="button" size="sm" variant="ghost" className={btn} onClick={onRewind} data-testid="member-meridian-audio-rewind"
        aria-label={t("meridianDevelopmentPanel.audioRewind", { defaultValue: "Back 5 seconds" })}>
        <Rewind className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <Button type="button" size="sm" variant="ghost" className={btn} onClick={onTogglePause} data-testid="member-meridian-audio-pause"
        aria-label={isPaused
          ? t("meridianDevelopmentPanel.audioResume", { defaultValue: "Resume" })
          : t("meridianDevelopmentPanel.audioPause", { defaultValue: "Pause" })}>
        {isPaused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
      </Button>
      <Button type="button" size="sm" variant="ghost" className={btn} onClick={onForward} data-testid="member-meridian-audio-forward"
        aria-label={t("meridianDevelopmentPanel.audioForward", { defaultValue: "Forward 5 seconds" })}>
        <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <Button type="button" size="sm" variant="ghost" className={btn} onClick={onSkip} data-testid="member-meridian-audio-skip"
        aria-label={t("meridianDevelopmentPanel.audioSkip", { defaultValue: "Skip sentence" })}>
        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <Button type="button" size="sm" variant="ghost" className={btn} onClick={onCancel} data-testid="member-meridian-audio-cancel"
        aria-label={t("meridianDevelopmentPanel.audioCancel", { defaultValue: "Cancel audio" })}>
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      {queueLength > 0 ? (
        <span className="ml-1 text-[10px] text-slate-500" data-testid="member-meridian-audio-queued">
          {t("meridianDevelopmentPanel.audioQueued", { defaultValue: "{{count}} queued", count: queueLength })}
        </span>
      ) : null}
    </div>
  )
}
