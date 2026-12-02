import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { format } from "date-fns"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { CalendarClock, Users, Video } from "lucide-react"

import PractitionerLayout from "@/layouts/PractitionerLayout"
import DataCard from "@/components/dashboard/DataCard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  useCoachClients,
  useCoachSchedule,
  useCreateSessionsBulk,
  useMeetingRoom,
} from "@/hooks/practitioner/useCoachClient"
import { useScheduleAssistantStatus } from "@/hooks/practitioner/useScheduleAssistant"
import { useSessionInvitesStatus } from "@/hooks/practitioner/useSessionInvitesStatus"
import { ScheduleAssistantPanel } from "@/components/practitioner/ScheduleAssistantPanel"
import { proposalToFormValues, type ScheduleProposal } from "@/lib/practitioner/scheduleProposal"
import { isZoomLink, safeZoomHref } from "@/lib/practitioner/zoomLink"
import { upcomingSessions } from "@/components/practitioner/clientSessions"
import type { BulkScheduleInput } from "@/types/practitioner/coachClient"

const DURATION_OPTIONS = [30, 45, 60, 90] as const
const SPACING_OPTIONS = [0, 5, 10, 15, 30] as const

/**
 * Practitioner Schedule — clickable wireframe on stubbed coachClient data.
 *
 * Left: a "Create sessions" form that bulk-schedules across a selected cohort
 * of clients (the Fellows). Right: an upcoming-sessions feed. Both read/write
 * through the coachClient hook seam so the backend can be swapped in later.
 */
export default function PractitionerSchedule() {
  const { t } = useTranslation("practitionerPages")
  const navigate = useNavigate()

  const clientsQuery = useCoachClients()
  const scheduleQuery = useCoachSchedule()
  const createSessions = useCreateSessionsBulk()
  const meetingRoom = useMeetingRoom()
  // PW-MEET-5: the assistant panel exists only while the server says it is on.
  const assistantOn = useScheduleAssistantStatus().data?.enabled === true
  // PW-MEET-3: the invite checkbox is live only while the server says invites
  // are on for this practitioner. Off (or unknown) it stays disabled, as before.
  const invitesOn = useSessionInvitesStatus().data?.enabled === true

  const [prompt, setPrompt] = useState("")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [startsAt, setStartsAt] = useState("")
  const [durationMin, setDurationMin] = useState<number>(60)
  const [spacingMin, setSpacingMin] = useState<number>(10)
  const [topic, setTopic] = useState("")
  const [message, setMessage] = useState("")
  // Default UNCHECKED: mail to clients is always the practitioner's own tick.
  const [sendInvites, setSendInvites] = useState(false)
  // PW-MEET-2: null = untouched, so the field shows the saved Zoom link and the
  // request omits `location` (the server stamps the saved link). A string,
  // including "", is the practitioner's explicit choice.
  const [locationEdit, setLocationEdit] = useState<string | null>(null)
  const savedLink = meetingRoom.data?.link ?? ""
  const location = locationEdit ?? savedLink
  const locationInvalid = location.trim() !== "" && !isZoomLink(location)

  const clients = clientsQuery.data ?? []
  const entries = scheduleQuery.data ?? []
  // Walk F1: the feed is titled "Upcoming", so it lists only bookings that have
  // not started yet (the route returns past ones too). Past bookings stay on
  // each client's page.
  const upcoming = upcomingSessions(entries)

  // The schedule API returns only client_id; the service maps it into clientName,
  // so resolve the display name from the roster this page already loaded.
  const clientNameById = new Map(clients.map((c) => [c.id, c.name]))
  const entryClientLabel = (entry: (typeof entries)[number]): string => {
    const fromRoster = entry.clientId ? clientNameById.get(entry.clientId) : undefined
    if (fromRoster) return fromRoster
    const own = entry.clientName?.trim()
    if (own && own !== entry.clientId) return own
    return t("schedule.clientFallback", { defaultValue: "Client" })
  }

  const toggleClient = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const resetForm = () => {
    setPrompt("")
    setSelectedIds(new Set())
    setStartsAt("")
    setDurationMin(60)
    setSpacingMin(10)
    setTopic("")
    setMessage("")
    setSendInvites(false)
    setLocationEdit(null)
  }

  // PW-MEET-5: copy a proposal into the form fields. Never submits; the
  // practitioner presses Schedule sessions.
  const fillFromProposal = (proposal: ScheduleProposal) => {
    const v = proposalToFormValues(proposal)
    setSelectedIds(new Set(v.clientIds))
    if (v.startsAt) setStartsAt(v.startsAt)
    if (v.durationMin != null) setDurationMin(v.durationMin)
    if (v.spacingMin != null) setSpacingMin(v.spacingMin)
    if (v.topic) setTopic(v.topic)
  }
  const durationOptions = [...new Set<number>([...DURATION_OPTIONS, durationMin])].sort((a, b) => a - b)
  const spacingOptions = [...new Set<number>([...SPACING_OPTIONS, spacingMin])].sort((a, b) => a - b)

  const canSubmit =
    selectedIds.size > 0 &&
    startsAt.trim().length > 0 &&
    topic.trim().length > 0 &&
    !locationInvalid &&
    !createSessions.isPending

  const handleSubmit = () => {
    if (!canSubmit) return
    const input: BulkScheduleInput = {
      clientIds: [...selectedIds],
      startsAt,
      durationMin,
      spacingMin,
      topic: topic.trim(),
      message: message.trim(),
      // Only when invites are on for this practitioner AND they ticked the box.
      sendInvites: invitesOn && sendInvites,
      ...(locationEdit !== null ? { location: locationEdit.trim() } : {}),
    }
    createSessions.mutate(input, {
      onSuccess: (result) => {
        // The counts are the server's own; nothing here assumes an invite went.
        toast.success(
          input.sendInvites
            ? t("schedule.createdEmailed", {
                created: result.created,
                emailed: result.emailed,
                defaultValue: "{{created}} sessions created, {{emailed}} invites emailed",
              })
            : t("schedule.createdNoEmail", { created: result.created, defaultValue: "{{created}} sessions created" }),
        )
        if (input.sendInvites && result.notEmailed > 0) {
          toast.warning(
            t("schedule.notEmailed", { n: result.notEmailed, defaultValue: "{{n}} invites could not be sent" }),
          )
        }
        resetForm()
      },
      onError: () => {
        toast.error(t("schedule.createFailed", { defaultValue: "Could not create sessions. Please try again." }))
      },
    })
  }

  return (
    <PractitionerLayout>
      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold text-[#111827] flex items-center gap-2">
              <CalendarClock className="h-6 w-6 text-[#3B5BFF]" />
              {t("schedule.title", { defaultValue: "Schedule" })}
            </h1>
            <p className="text-sm text-[#6b7280] mt-1">
              {t("schedule.subtitle", { defaultValue: "Batch-schedule coaching sessions across your cohort and review what's coming up." })}
            </p>
          </div>
          <Button
            variant="outline"
            className="gap-2 border-[#e5e7eb] text-[#111827]"
            onClick={() => navigate("/practitioner/meeting")}
          >
            <Video className="h-4 w-4 text-[#3B5BFF]" />
            {t("schedule.startMeeting", { defaultValue: "Start a Meeting" })}
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Create sessions form */}
          <DataCard title={t("schedule.createCard", { defaultValue: "Create sessions with clients" })}>
            <div className="space-y-4">
              {assistantOn ? (
                <ScheduleAssistantPanel onFill={fillFromProposal} />
              ) : (
              <div className="space-y-1.5">
                <Label htmlFor="schedule-prompt" className="text-[#111827]">
                  {t("schedule.describe", { defaultValue: "Describe what you want to schedule" })}
                </Label>
                <Input
                  id="schedule-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={t("schedule.describePlaceholder", { defaultValue: "e.g. Weekly PRISM debriefs for my new cohort" })}
                />
              </div>
              )}

              <div className="space-y-2">
                <Label className="text-[#111827] flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-[#6b7280]" />
                  {t("schedule.selectClients", { defaultValue: "Select clients (cohort)" })}
                </Label>
                <div className="border border-[#e5e7eb] rounded-md max-h-56 overflow-y-auto divide-y divide-[#e5e7eb]">
                  {clientsQuery.isLoading ? (
                    <div className="p-3 space-y-2">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-9 w-full" />
                      ))}
                    </div>
                  ) : clients.length === 0 ? (
                    <div className="p-3 text-sm text-[#6b7280]">
                      {t("schedule.noClients", { defaultValue: "No clients in your cohort yet." })}
                    </div>
                  ) : (
                    clients.map((client) => {
                      const checked = selectedIds.has(client.id)
                      return (
                        <label
                          key={client.id}
                          htmlFor={`client-${client.id}`}
                          className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-[#f9fafb]"
                        >
                          <Checkbox
                            id={`client-${client.id}`}
                            checked={checked}
                            onCheckedChange={(v) =>
                              toggleClient(client.id, v === true)
                            }
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-[#111827] truncate">
                              {client.name}
                            </span>
                            <span className="block text-xs text-[#6b7280] truncate">
                              {client.org}
                            </span>
                          </span>
                        </label>
                      )
                    })
                  )}
                </div>
                <p className="text-xs text-[#6b7280]">
                  {t("schedule.selected", { n: selectedIds.size, defaultValue: "{{n}} selected" })}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="schedule-start" className="text-[#111827]">
                  {t("schedule.startTime", { defaultValue: "Start time" })}
                </Label>
                <Input
                  id="schedule-start"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[#111827]">{t("schedule.duration", { defaultValue: "Duration" })}</Label>
                  <Select
                    value={String(durationMin)}
                    onValueChange={(v) => setDurationMin(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {durationOptions.map((min) => (
                        <SelectItem key={min} value={String(min)}>
                          {t("schedule.minutes", { min: min, defaultValue: "{{min}} minutes" })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[#111827]">{t("schedule.spacing", { defaultValue: "Space between meetings" })}</Label>
                  <Select
                    value={String(spacingMin)}
                    onValueChange={(v) => setSpacingMin(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {spacingOptions.map((min) => (
                        <SelectItem key={min} value={String(min)}>
                          {t("schedule.minutes", { min: min, defaultValue: "{{min}} minutes" })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="schedule-topic" className="text-[#111827]">
                  {t("schedule.topic", { defaultValue: "Topic" })}
                </Label>
                <Input
                  id="schedule-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder={t("schedule.topicPlaceholder", { defaultValue: "e.g. PRISM debrief" })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="schedule-message" className="text-[#111827]">
                  {t("schedule.message", { defaultValue: "Message" })}
                </Label>
                <Textarea
                  id="schedule-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t("schedule.messagePlaceholder", { defaultValue: "A short note included with the invitation." })}
                  rows={3}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="schedule-location" className="text-[#111827]">
                  {t("schedule.location", { defaultValue: "Zoom link (optional)" })}
                </Label>
                <Input
                  id="schedule-location"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  value={location}
                  onChange={(e) => setLocationEdit(e.target.value)}
                  placeholder="https://us02web.zoom.us/j/1234567890"
                  aria-invalid={locationInvalid ? true : undefined}
                />
                {locationInvalid ? (
                  <p role="alert" className="text-xs text-red-600">
                    {t("schedule.locationInvalid", { defaultValue: "Enter an https:// link on zoom.us or zoomgov.com." })}
                  </p>
                ) : (
                  <p className="text-xs text-[#6b7280]">
                    {t("schedule.locationHint", { defaultValue: "Filled in from your saved Zoom room on the Meeting page." })}
                  </p>
                )}
              </div>

              {invitesOn ? (
                <label htmlFor="schedule-invite" className="flex items-center gap-2.5 cursor-pointer">
                  <Checkbox
                    id="schedule-invite"
                    checked={sendInvites}
                    onCheckedChange={(v) => setSendInvites(v === true)}
                  />
                  <span className="text-sm text-[#111827]">
                    {t("schedule.emailInviteOn", {
                      defaultValue: "Email a calendar invite to each client (you are copied)",
                    })}
                  </span>
                </label>
              ) : (
                <label
                  htmlFor="schedule-invite"
                  className="flex items-center gap-2.5 cursor-not-allowed opacity-70"
                >
                  <Checkbox id="schedule-invite" checked={false} disabled />
                  <span className="text-sm text-[#6b7280]">
                    {t("schedule.emailInviteOff", { defaultValue: "Email invites are not sent yet" })}
                  </span>
                </label>
              )}

              <Button
                className="w-full bg-[#3B5BFF] hover:bg-[#2A47CC] text-white"
                disabled={!canSubmit}
                onClick={handleSubmit}
              >
                {createSessions.isPending ? t("schedule.scheduling", { defaultValue: "Scheduling…" }) : t("schedule.scheduleSessions", { defaultValue: "Schedule sessions" })}
              </Button>
            </div>
          </DataCard>

          {/* Upcoming sessions feed */}
          <DataCard title={t("schedule.upcoming", { defaultValue: "Upcoming sessions" })} badge={upcoming.length}>
            {scheduleQuery.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : upcoming.length === 0 ? (
              <div className="text-sm text-[#6b7280] py-8 text-center">
                {entries.length > 0
                  ? t("schedule.noUpcoming", { defaultValue: "No upcoming sessions. Past bookings are on each client's page." })
                  : t("schedule.noSessions", { defaultValue: "No sessions scheduled yet." })}
              </div>
            ) : (
              <ul className="divide-y divide-[#e5e7eb]">
                {upcoming.map((entry) => (
                  <li key={entry.id} className="py-3 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#111827] truncate">
                          {entryClientLabel(entry)}
                        </p>
                        <p className="text-xs text-[#6b7280] mt-0.5 truncate">
                          {entry.topic}
                        </p>
                        {safeZoomHref(entry.location) ? (
                          <a
                            href={safeZoomHref(entry.location) as string}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-medium text-[#3B5BFF] hover:underline mt-0.5 inline-block"
                          >
                            {t("schedule.join", { defaultValue: "Join Zoom" })}
                          </a>
                        ) : null}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-medium text-[#111827]">
                          {formatStart(entry.startsAt)}
                        </p>
                        <p className="text-xs text-[#6b7280] mt-0.5">
                          {t("schedule.durationMin", { min: entry.durationMin, defaultValue: "{{min}} min" })}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </DataCard>
        </div>
      </div>
    </PractitionerLayout>
  )
}

function formatStart(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return format(date, "EEE, MMM d · h:mm a")
}
