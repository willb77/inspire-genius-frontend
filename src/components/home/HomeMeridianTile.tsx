/**
 * HOME-4 — the self-scoped Meridian tile for the user Home.
 *
 * The signed-in person talks to Meridian about themselves. It is deliberately
 * NOT `MeridianDevelopmentPanel`: that panel is scoped to a member and grounds
 * every reply in the member's PRISM (`surface: "team_development"`). This tile
 * sends NO `surface`, exactly like the user chat page, so the agent-engine
 * treats the turn as the caller's own (`surface_grounding._self_surface_key`
 * → "self"). Grounding is server-side; nothing is added here.
 *
 * Transport is `useMeridianChat` only — `POST /v1/agents/chat/async`, polled,
 * the socket a push accelerator — and its `error` is rendered with
 * `role="alert"` (`.claude/rules/agents.md` §6; `chatTransportRule.test.ts`).
 *
 * Actions, all on existing surfaces:
 * - **New Chat** — a new `sessionKey`, so the next send starts a fresh server
 *   session (the Bio Capture pattern). The shared hook is not changed.
 * - **Prep Me** — Lumen Moments; greyed with the reason when not entitled.
 * - **History** — the caller's conversations (`useAgentConversation`, the list
 *   the chat page and Home's "last visit" already read). Reopening one goes to
 *   the chat page with `state.conversationId`, its existing deep link, so the
 *   minor gate on `/meridian/chat` still applies to it.
 * - **Documents** — the Document Library.
 * - **Export** — `MeridianExportMenu` in its `self` variant.
 * - **Open full chat** (HOME-5) — the chat page, through `chatNavItem`: the
 *   same destination and route state (`autoLoadPrism`) as the menu's "Chat
 *   with Meridian" row, which HOME-6 takes out of the menu.
 *
 * A person the minor gate holds on chat sees the gate's own notice instead of
 * the chat: the server would refuse the send with a 403 that the transport can
 * only describe as "couldn't reach Meridian", which is not what happened.
 *
 * Not mounted by this change — HOME-5 places it on Home.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { AlertTriangle, Bot, ExternalLink, FileText, History, MessageSquarePlus, Mic, MicOff, Send, Sparkles, User, Volume2, VolumeX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import { chatNavItem } from "@/constants/navigation"
import { useAgentEngine } from "@/lib/agentApi"
import { useAuth } from "@/context/useAuth"
import { useMeridianChat } from "@/hooks/agents/useMeridianChat"
import { useAgentConversation } from "@/hooks/agents/useAgentConversation"
import { useTTS, MERIDIAN_VOICE } from "@/hooks/useTTS"
import { useMinorConsentStatus } from "@/hooks/useMinorConsent"
import { useSpeechDictation } from "@/hooks/interview/useSpeechDictation"
import { ttsLanguage } from "@/lib/voiceLanguage"
import { useVerticalAccess } from "@/verticals/core"
import { MinorGateNotice } from "@/components/minors/MinorGate"
import { MeridianExportMenu } from "@/components/manager/development/MeridianExportMenu"
import AssistantMarkdown from "@/components/user/chat/AssistantMarkdown"

/** The conversation list is per agent; the user chat page uses the same id. */
const AGENT_ID = "meridian"

/**
 * The same page/limit HomeV2's "last visit" list reads, so the two share one
 * React Query cache entry instead of fetching the list twice on Home.
 */
const HISTORY_PARAMS = { page: 1, limit: 20 } as const

/** Invalidated after every answer so History and Home's "last visit" refresh. */
const CONVERSATION_LIST_KEY = ["agent", "conversation", AGENT_ID] as const

type Turn = { role: "user" | "assistant"; content: string; id: string }

type ConversationRow = { id: string; title?: string; updated_at?: string }
type ConversationListResponse = { data?: { conversations?: ConversationRow[] } }

function newThreadKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `t-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

let turnSeq = 0
function nextId(prefix: string): string {
  turnSeq += 1
  return `${prefix}-${turnSeq}`
}

export interface HomeMeridianTileProps {
  className?: string
}

export function HomeMeridianTile({ className }: HomeMeridianTileProps) {
  const { t } = useTranslation("accountUi")
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const accessToken = user?.token ?? ""
  const ownName = user?.fullName || user?.name || user?.email || ""
  // One definition with the menu row, so the link cannot drift from it.
  const fullChat = chatNavItem(useAgentEngine())

  const lumen = useVerticalAccess("lumen")
  const { data: minorStatus } = useMinorConsentStatus()
  const chatRefusal =
    minorStatus?.enabled === true && minorStatus.surfaces?.chat?.allowed === false
      ? minorStatus.surfaces.chat
      : null

  const [threadKey, setThreadKey] = useState(newThreadKey)
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState("")
  // Voice typing (R6-3): review-then-send. A final chunk lands in the box; it is
  // never auto-sent. `micBlocked` is set only by the hook's fatal-error report.
  const [micBlocked, setMicBlocked] = useState(false)
  const dictation = useSpeechDictation({
    lang: ttsLanguage(),
    onFinal: (chunk) => setInput((prev) => (prev ? `${prev} ${chunk}` : chunk)),
    onError: () => setMicBlocked(true),
  })
  const stopDictation = dictation.stop
  const toggleMic = () => {
    setMicBlocked(false)
    dictation.toggle()
  }
  const [historyOpen, setHistoryOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  // Spoken replies. Shares the chat page's `meridian_voice` key; ONLY an
  // explicit "true" turns it on, so an absent key stays OFF (the 2026-09-08
  // default). Read once at mount, like the chat page.
  const [audioOn, setAudioOn] = useState(() => {
    try { return localStorage.getItem("meridian_voice") === "true" } catch { return false }
  })
  const { speak, stop: stopSpeaking } = useTTS({ voice: MERIDIAN_VOICE })
  const spokenRef = useRef<string | null>(null)
  const toggleAudio = () => {
    const next = !audioOn
    setAudioOn(next)
    try { localStorage.setItem("meridian_voice", String(next)) } catch { /* storage unavailable */ }
    if (!next) stopSpeaking()
  }

  const onAssistant = useCallback(
    (content: string) => {
      setTurns((prev) => [...prev, { role: "assistant", content, id: nextId("a") }])
      // The turn is now in chat_messages; refresh every list that reads it.
      void queryClient.invalidateQueries({ queryKey: [...CONVERSATION_LIST_KEY], exact: false })
    },
    [queryClient],
  )

  // No `context` at all: no `surface`, so the server grounds the turn in the
  // caller, the same as the user chat page.
  const { send, isProcessing, partial, error, clearError } = useMeridianChat({
    sessionKey: `home:${threadKey}`,
    accessToken,
    onAssistant,
  })

  const { data: convData, isLoading: historyLoading, isError: historyError } = useAgentConversation(
    AGENT_ID,
    HISTORY_PARAMS,
  )
  const conversations = useMemo(() => {
    const list = (convData as ConversationListResponse | undefined)?.data?.conversations
    return Array.isArray(list) ? list.filter((c) => typeof c?.id === "string" && c.id) : []
  }, [convData])

  // Speak each newly settled assistant reply once, only while audio is on.
  // `turns` holds settled replies only; `partial` is never spoken.
  useEffect(() => {
    if (!audioOn || chatRefusal) return
    const last = turns[turns.length - 1]
    if (last && last.role === "assistant" && spokenRef.current !== last.id) {
      spokenRef.current = last.id
      void speak(last.content)
    }
  }, [audioOn, chatRefusal, turns, speak])

  // Stop speech on unmount only: `stop` may change identity between renders,
  // so the latest one is read through a ref rather than as an effect dep.
  const stopRef = useRef(stopSpeaking)
  stopRef.current = stopSpeaking
  useEffect(() => () => stopRef.current(), [])

  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: scrollRef.current.scrollHeight })
  }, [turns, partial, error])

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const text = input.trim()
    if (!text || isProcessing || chatRefusal) return
    stopDictation()
    setTurns((prev) => [...prev, { role: "user", content: text, id: nextId("u") }])
    setInput("")
    void send(text)
  }

  const startNewChat = () => {
    // Disabled while a turn is in flight: its answer would otherwise land in
    // the new, empty conversation.
    if (isProcessing) return
    stopDictation()
    setMicBlocked(false)
    clearError()
    stopSpeaking()
    setTurns([])
    setInput("")
    setThreadKey(newThreadKey())
  }

  const reopen = (conversationId: string) => {
    navigate(ROUTES.MERIDIAN_CHAT, { state: { conversationId } })
  }

  const prepMeReason = lumen.isLoading
    ? t("homeMeridianTile.prepMeChecking", { defaultValue: "Checking your access…" })
    : t("homeMeridianTile.prepMeNotEntitled", { defaultValue: "Prep Me is part of Lumen, which isn't on your account." })

  const actionClass = "h-8 gap-1.5 px-2.5 text-xs"

  return (
    <section
      className={cn("flex h-full flex-col rounded-xl border border-slate-200 bg-white", className)}
      aria-labelledby="home-meridian-tile-title"
      data-testid="home-meridian-tile"
    >
      {/* Action row — above the tile header, per the Home plan §6. */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 p-2" role="toolbar" aria-label={t("homeMeridianTile.actions", { defaultValue: "Meridian actions" })}>
        <Button
          size="sm"
          variant="outline"
          className={actionClass}
          onClick={startNewChat}
          disabled={isProcessing || !!chatRefusal}
          data-testid="home-meridian-new-chat"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("homeMeridianTile.newChat", { defaultValue: "New Chat" })}
        </Button>

        {lumen.hasAccess ? (
          <Button asChild size="sm" variant="outline" className={actionClass}>
            <Link to={ROUTES.LUMEN.MOMENTS} data-testid="home-meridian-prep-me">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t("homeMeridianTile.prepMe", { defaultValue: "Prep Me" })}
            </Link>
          </Button>
        ) : (
          <span className="inline-flex flex-col">
            <Button
              size="sm"
              variant="outline"
              className={actionClass}
              disabled
              title={prepMeReason}
              aria-describedby="home-meridian-prep-me-reason"
              data-testid="home-meridian-prep-me"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t("homeMeridianTile.prepMe", { defaultValue: "Prep Me" })}
            </Button>
            <span id="home-meridian-prep-me-reason" className="sr-only" data-testid="home-meridian-prep-me-reason">
              {prepMeReason}
            </span>
          </span>
        )}

        <Button
          size="sm"
          variant="outline"
          className={actionClass}
          onClick={() => setHistoryOpen((v) => !v)}
          aria-expanded={historyOpen}
          aria-controls="home-meridian-history"
          data-testid="home-meridian-history"
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          {t("homeMeridianTile.history", { defaultValue: "History" })}
        </Button>

        <Button asChild size="sm" variant="outline" className={actionClass}>
          <Link to={ROUTES.DOCUMENTS} data-testid="home-meridian-documents">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            {t("homeMeridianTile.documents", { defaultValue: "Documents" })}
          </Link>
        </Button>

        {!chatRefusal ? (
          <Button
            size="sm"
            variant="outline"
            className={actionClass}
            onClick={toggleAudio}
            aria-pressed={audioOn}
            aria-label={audioOn
              ? t("homeMeridianTile.audioOff", { defaultValue: "Stop reading replies aloud" })
              : t("homeMeridianTile.audioOn", { defaultValue: "Read replies aloud" })}
            data-testid="home-meridian-audio"
          >
            {audioOn ? <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />}
          </Button>
        ) : null}

        <MeridianExportMenu
          variant="self"
          memberName={ownName}
          managerName={ownName}
          turns={turns.map(({ role, content }) => ({ role, content }))}
        />
      </div>

      {historyOpen ? (
        <div id="home-meridian-history" className="max-h-56 overflow-y-auto border-b border-slate-100 p-2" data-testid="home-meridian-history-panel">
          <p className="mb-1 px-1 text-[11px] font-medium text-slate-500">
            {t("homeMeridianTile.historyHeading", { defaultValue: "Earlier conversations" })}
          </p>
          {/* Three states kept apart: a failed read must not pass for "none". */}
          {historyLoading ? (
            <p className="px-1 text-xs text-slate-500" role="status" data-testid="home-meridian-history-loading">
              {t("homeMeridianTile.historyLoading", { defaultValue: "Loading your conversations…" })}
            </p>
          ) : historyError ? (
            <p className="px-1 text-xs text-amber-800" role="alert" data-testid="home-meridian-history-error">
              {t("homeMeridianTile.historyError", { defaultValue: "Couldn't load your conversations. Try again later." })}
            </p>
          ) : conversations.length === 0 ? (
            <p className="px-1 text-xs text-slate-500" data-testid="home-meridian-history-empty">
              {t("homeMeridianTile.historyEmpty", { defaultValue: "No earlier conversations yet." })}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => reopen(c.id)}
                    className="w-full truncate rounded px-1 py-1 text-left text-xs text-slate-700 hover:bg-slate-50"
                    data-testid="home-meridian-history-row"
                  >
                    {c.title?.trim() || t("homeMeridianTile.untitled", { defaultValue: "Untitled conversation" })}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <div className="flex items-center gap-2 border-b border-slate-100 p-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#127A8A] to-[#0B1F3A] text-white">
          <Bot className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h3 id="home-meridian-tile-title" className="text-sm font-semibold text-slate-800">
            {t("homeMeridianTile.title", { defaultValue: "Meridian" })}
          </h3>
          <div className="text-[11px] text-slate-400" data-testid="home-meridian-caption">
            {t("homeMeridianTile.caption", { defaultValue: "Chat" })}
          </div>
        </div>
        <Link
          to={fullChat.to}
          state={fullChat.state}
          className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[#127A8A] underline-offset-2 hover:underline"
          data-testid="home-meridian-open-full-chat"
        >
          {t("homeMeridianTile.openFullChat", { defaultValue: "Open full chat" })}
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      {chatRefusal ? (
        <div data-testid="home-meridian-minor-gate">
          <MinorGateNotice
            message={
              chatRefusal.message ||
              t("homeMeridianTile.minorFallback", {
                defaultValue: "Chat isn't available on your account yet. Nothing is wrong with your account. If you have questions, ask your school contact.",
              })
            }
          />
        </div>
      ) : (
        <>
          <div ref={scrollRef} className="min-h-[8rem] flex-1 space-y-3 overflow-y-auto p-3" data-testid="home-meridian-transcript">
            {turns.length === 0 && !isProcessing ? (
              <p className="text-xs text-slate-400">
                {t("homeMeridianTile.emptyPrompt", { defaultValue: "Ask Meridian anything about your goals, your work or your profile." })}
              </p>
            ) : null}
            {turns.map((turn) => (
              <div key={turn.id} className={cn("flex gap-2", turn.role === "user" ? "flex-row-reverse" : "")}>
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", turn.role === "user" ? "bg-slate-200" : "bg-teal-50")}>
                  {turn.role === "user" ? <User className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> : <Bot className="h-3.5 w-3.5 text-[#127A8A]" aria-hidden="true" />}
                </span>
                {turn.role === "user" ? (
                  <div className="max-w-[80%] whitespace-pre-wrap rounded-lg bg-slate-100 p-2 text-xs text-slate-700">{turn.content}</div>
                ) : (
                  <AssistantMarkdown text={turn.content} className="max-w-[80%] min-w-0 break-words rounded-lg bg-slate-50 p-2 text-xs text-slate-700" />
                )}
              </div>
            ))}
            {isProcessing ? (
              <div className="flex gap-2" data-testid="home-meridian-thinking">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50">
                  <Bot className="h-3.5 w-3.5 text-[#127A8A]" aria-hidden="true" />
                </span>
                <div className="max-w-[80%] min-w-0 break-words rounded-lg bg-slate-50 p-2 text-xs text-slate-500">
                  {partial ? <AssistantMarkdown text={partial} /> : t("homeMeridianTile.thinking", { defaultValue: "Thinking…" })}
                </div>
              </div>
            ) : null}
            {/* A failed turn must SAY it failed (agents.md §6). */}
            {error ? (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900" data-testid="home-meridian-error">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <div className="flex-1">
                  <p>{error}</p>
                  <button type="button" onClick={clearError} className="mt-1 underline underline-offset-2">
                    {t("homeMeridianTile.dismiss", { defaultValue: "Dismiss" })}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <form onSubmit={submit} className="flex items-center gap-2 border-t border-slate-100 p-2">
            <label htmlFor="home-meridian-input" className="sr-only">
              {t("homeMeridianTile.inputLabel", { defaultValue: "Message Meridian" })}
            </label>
            {dictation.supported ? (
              <Button
                type="button"
                size="sm"
                variant={dictation.listening ? "default" : "outline"}
                onClick={toggleMic}
                aria-pressed={dictation.listening}
                aria-label={
                  dictation.listening
                    ? t("homeMeridianTile.micStop", { defaultValue: "Stop voice typing" })
                    : t("homeMeridianTile.micStart", { defaultValue: "Type by voice" })
                }
                title={
                  dictation.listening
                    ? t("homeMeridianTile.micStop", { defaultValue: "Stop voice typing" })
                    : t("homeMeridianTile.micStart", { defaultValue: "Type by voice" })
                }
                data-testid="home-meridian-mic"
              >
                {dictation.listening ? <MicOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Mic className="h-3.5 w-3.5" aria-hidden="true" />}
              </Button>
            ) : (
              <span
                title={t("homeMeridianTile.micUnsupported", { defaultValue: "Voice input isn't supported in this browser — please type." })}
                data-testid="home-meridian-mic-unsupported-wrap"
              >
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled
                  aria-label={t("homeMeridianTile.micUnsupported", { defaultValue: "Voice input isn't supported in this browser — please type." })}
                  data-testid="home-meridian-mic"
                >
                  <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </span>
            )}
            <input
              id="home-meridian-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                dictation.listening
                  ? t("homeMeridianTile.listening", { defaultValue: "Listening…" })
                  : t("homeMeridianTile.placeholder", { defaultValue: "Type a message to Meridian…" })
              }
              className="h-9 flex-1 rounded-md border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#127A8A]/40"
              data-testid="home-meridian-input"
            />
            <Button type="submit" size="sm" disabled={!input.trim() || isProcessing} data-testid="home-meridian-send">
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {t("homeMeridianTile.send", { defaultValue: "Send" })}
            </Button>
          </form>
          <span className="sr-only" role="status" aria-live="polite" data-testid="home-meridian-mic-live">
            {dictation.listening ? t("homeMeridianTile.listening", { defaultValue: "Listening…" }) : ""}
          </span>
          {micBlocked ? (
            <p role="status" className="px-3 pb-1 text-[11px] text-amber-800" data-testid="home-meridian-mic-blocked">
              {t("homeMeridianTile.micBlocked", { defaultValue: "Microphone blocked — allow it in your browser settings." })}
            </p>
          ) : null}
          {dictation.supported ? (
            <p className="px-3 pb-2 text-[11px] text-slate-400" data-testid="home-meridian-mic-note">
              {t("homeMeridianTile.micNote", { defaultValue: "Voice typing uses your browser's speech service." })}
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}
