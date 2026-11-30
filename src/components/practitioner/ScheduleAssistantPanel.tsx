import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"
import { Send, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useAuth } from "@/context/useAuth"
import { useMeridianChat } from "@/hooks/agents/useMeridianChat"
import { parseScheduleProposal, type ScheduleProposal } from "@/lib/practitioner/scheduleProposal"

type Turn = { id: number; role: "user" | "assistant"; content: string; proposal?: ScheduleProposal | null }

const KNOWN_NOTICES = ["recurrence_not_supported", "timezone_missing", "start_in_past", "extraction_unavailable"]

type Props = {
  /** Copy a proposal into the create form. The panel never submits anything. */
  onFill: (proposal: ScheduleProposal) => void
}

/**
 * PW-MEET-5: the Schedule assistant. Ask is free, Apply is a click: this panel
 * only chats and proposes. It has no create-sessions call and sends nothing to
 * anyone; the practitioner presses the page's own Schedule button.
 */
export function ScheduleAssistantPanel({ onFill }: Props) {
  const { t } = useTranslation("practitionerPages")
  const { user } = useAuth()
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState("")
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone

  const onAssistant = useCallback((content: string, job: { metadata?: unknown }) => {
    setTurns((prev) => [
      ...prev,
      { id: prev.length, role: "assistant", content, proposal: parseScheduleProposal(job.metadata) },
    ])
  }, [])

  const { send, isProcessing, error } = useMeridianChat({
    sessionKey: "practitioner_schedule",
    accessToken: user?.token ?? "",
    context: { surface: "practitioner_schedule", tz },
    onAssistant,
  })

  const submit = () => {
    const text = input.trim()
    if (!text || isProcessing) return
    setTurns((prev) => [...prev, { id: prev.length, role: "user", content: text }])
    setInput("")
    void send(text)
  }

  return (
    <div className="space-y-2 rounded-md border border-[#e5e7eb] p-3" data-testid="schedule-assistant">
      <p className="text-sm font-medium text-[#111827] flex items-center gap-1.5">
        <Sparkles className="h-4 w-4 text-[#3B5BFF]" />
        {t("scheduleAssistant.title", { defaultValue: "Describe what you want to schedule" })}
      </p>
      <p className="text-xs text-[#6b7280]">
        {t("scheduleAssistant.hint", {
          defaultValue: "I will suggest a plan and fill in the form below. Nothing is booked until you press Schedule sessions.",
        })}
      </p>

      {turns.length > 0 && (
        <ul className="space-y-2 max-h-80 overflow-y-auto" aria-live="polite">
          {turns.map((turn) => (
            <li key={turn.id} className={turn.role === "user" ? "text-right" : ""}>
              <p
                className={
                  "inline-block rounded-md px-3 py-1.5 text-sm text-left " +
                  (turn.role === "user" ? "bg-[#EEF1FF] text-[#111827]" : "bg-[#f3f4f6] text-[#111827]")
                }
              >
                {turn.content}
              </p>
              {turn.proposal ? <ProposalCard proposal={turn.proposal} onFill={onFill} /> : null}
            </li>
          ))}
        </ul>
      )}

      {isProcessing && (
        <p className="text-xs text-[#6b7280]">{t("scheduleAssistant.thinking", { defaultValue: "Thinking…" })}</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <Input
          aria-label={t("scheduleAssistant.title", { defaultValue: "Describe what you want to schedule" })}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              submit()
            }
          }}
          placeholder={t("schedule.describePlaceholder", { defaultValue: "e.g. Weekly PRISM debriefs for my new cohort" })}
        />
        <Button
          type="button"
          variant="outline"
          disabled={isProcessing || !input.trim()}
          onClick={submit}
          aria-label={t("scheduleAssistant.send", { defaultValue: "Send" })}
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

function ProposalCard({ proposal, onFill }: { proposal: ScheduleProposal; onFill: (p: ScheduleProposal) => void }) {
  const { t } = useTranslation("practitionerPages")
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  let when: string | null = null
  if (proposal.startsAt) {
    const d = new Date(proposal.startsAt)
    if (!Number.isNaN(d.getTime())) {
      when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(d)
    }
  }
  const none = t("scheduleAssistant.notSet", { defaultValue: "Not set" })
  return (
    <div className="mt-2 rounded-md border border-[#e5e7eb] bg-white p-3 text-left space-y-1.5" data-testid="schedule-proposal">
      <p className="text-xs font-semibold text-[#111827]">
        {proposal.status === "ready"
          ? t("scheduleAssistant.proposal", { defaultValue: "Proposed sessions" })
          : t("scheduleAssistant.proposalIncomplete", { defaultValue: "Proposed sessions (some details are missing)" })}
      </p>
      <dl className="text-xs text-[#374151] space-y-1">
        <div>
          <dt className="inline font-medium">{t("scheduleAssistant.clients", { defaultValue: "Clients" })}: </dt>
          <dd className="inline">{proposal.clients.length ? proposal.clients.map((c) => c.name).join(", ") : none}</dd>
        </div>
        {proposal.notMatched.length > 0 && (
          <div>
            <dt className="inline font-medium">{t("scheduleAssistant.notMatched", { defaultValue: "Not found in your clients" })}: </dt>
            <dd className="inline">{proposal.notMatched.join(", ")}</dd>
          </div>
        )}
        {proposal.ambiguous.length > 0 && (
          <div>
            <dt className="inline font-medium">{t("scheduleAssistant.ambiguous", { defaultValue: "More than one match" })}: </dt>
            <dd className="inline">{proposal.ambiguous.join(", ")}</dd>
          </div>
        )}
        <div>
          <dt className="inline font-medium">{t("scheduleAssistant.when", { defaultValue: "Start" })}: </dt>
          <dd className="inline">{when ? `${when} (${zone})` : none}</dd>
        </div>
        <div>
          <dt className="inline font-medium">{t("schedule.duration", { defaultValue: "Duration" })}: </dt>
          <dd className="inline">
            {proposal.durationMin != null
              ? t("schedule.minutes", { min: proposal.durationMin, defaultValue: "{{min}} minutes" })
              : none}
          </dd>
        </div>
        <div>
          <dt className="inline font-medium">{t("schedule.topic", { defaultValue: "Topic" })}: </dt>
          <dd className="inline">{proposal.topic ?? none}</dd>
        </div>
      </dl>
      {proposal.notices
        .filter((n) => KNOWN_NOTICES.includes(n))
        .map((n) => (
          <p key={n} className="text-xs text-amber-700">
            {t(`scheduleAssistant.notice.${n}`, { defaultValue: n })}
          </p>
        ))}
      <Button type="button" size="sm" variant="outline" onClick={() => onFill(proposal)}>
        {t("scheduleAssistant.fill", { defaultValue: "Fill the form" })}
      </Button>
    </div>
  )
}
