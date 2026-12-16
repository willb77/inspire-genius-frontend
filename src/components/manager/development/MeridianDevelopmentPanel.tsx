/**
 * Meridian assistant panel for the Member Development Workspace.
 *
 * Transport is `useMeridianChat` — `POST /v1/agents/chat/async` with the socket
 * as a push accelerator only. It used to send over the WebSocket, which meant
 * that when the tier's ws-proxy turned out to be invoking a dev-named
 * forwarder that does not exist in that account, this panel accepted the
 * manager's question, persisted it, and never answered — with the proxy's
 * error frame discarded because the panel did not read `error`. The async-jobs
 * path polls, so it settles with or without the socket. See
 * `.claude/rules/agents.md` §6.
 *
 * `surface: "team_development"` in the context is load-bearing: the agent-engine
 * reads it in `app/profile/surface_grounding.py` and swaps the injected
 * <USER_PROFILE> to the MEMBER's PRISM. Without it Meridian answers about the
 * manager, fluently, while the header names the member.
 *
 * Any action Meridian proposes (create goal, assign module, add milestone) is
 * STAGED as a confirmable card and only applied when the manager approves it —
 * never auto-applied. Proposals are parsed from an optional fenced
 * ```action { ... }``` block in Meridian's reply.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AlertTriangle, Bot, ExternalLink, Mic, MicOff, Minimize2, Send, Sparkles, User } from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import { formatDistanceToNow } from "date-fns"
import { Button } from "@/components/ui/button"
import DocumentsDropdown from "@/components/meridian/DocumentsDropdown"
import UploadDocumentsModal from "@/components/user/documents/UploadDocumentsModal"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { useAuth } from "@/context/useAuth"
import { splitConversations, type SavedConversation } from "./splitConversations"
import { useMeridianChat } from "@/hooks/agents/useMeridianChat"
import {
  useLearningPlan,
  useCreateMilestone,
  useGoalSession,
  useDossierChat,
  useDossierChatHiddenTurns,
  useSaveChatMessage,
} from "@/hooks/manager/development"
import type { Milestone, SummitGoal, DevelopmentGap } from "@/types/development"
import { useDevSkin } from "./skin"
import { MeridianExportMenu } from "./MeridianExportMenu"
import { MeridianActionBar } from "./MeridianActionBar"
import { useReplyAudio } from "./useReplyAudio"
import { ReplyAudioBar } from "./ReplyAudioBar"
import { useSpeechDictation } from "@/hooks/interview/useSpeechDictation"
import { ttsLanguage } from "@/lib/voiceLanguage"
import AssistantMarkdown from "@/components/user/chat/AssistantMarkdown"
import { useTranslation } from "react-i18next"

type DevTab =
  | "profile"
  | "goals"
  | "gaps"
  | "learning"
  | "careers"
  | "roadmap"
  // S-3: development interviews. Prompts only — nothing here hands the
  // interview summaries to Meridian.
  | "interviews"
  // TDS-2: the manager's own coaching notes. Prompts only — the notes are
  // per-manager and nothing here forwards them to Meridian. A tab MUST have an
  // entry in SUGGESTED_PROMPTS below: the lookup is indexed, not defaulted, so
  // a missing key is a TypeError on render, not a quiet gap.
  | "notes"
  // TDS Studio tabs. Present in the union whether or not VITE_FEATURE_TDS_STUDIO
  // is on: the union is what the workspace can PASS, and a prompt set missing
  // for a tab the user is looking at renders an assistant with nothing to
  // suggest, which reads as a broken panel rather than a hidden feature.
  | "profile-studio"
  | "compare"
  | "scenarios"

type ChatTurn = { role: "user" | "assistant"; content: string; id: string }

/** A Meridian-proposed action, staged for manager confirmation. */
type ProposedAction =
  | { type: "invite_summit"; label: string }
  | { type: "assign_learning"; label: string; title: string; goalId?: string; gapId?: string }
  | { type: "create_milestone"; label: string; title: string; goalId: string; horizon: Milestone["horizon"] }

const SUGGESTED_PROMPTS: Record<DevTab, string[]> = {
  profile: ["What should I know before our 1:1?", "How does this person prefer to receive feedback?"],
  goals: ["Which goal should we prioritize and why?", "Draft talking points to co-ratify their top goal."],
  gaps: ["Which gap should we close first and why?", "Suggest a way to frame this gap constructively."],
  learning: ["Recommend a learning sequence for this member.", "What format fits their behavioral style?"],
  careers: ["Draft a 90-day plan for the CSM path.", "Compare their top two internal matches."],
  roadmap: ["Is this roadmap realistic given their pacing?", "What's the single next best action?"],
  interviews: [
    "What should our next development conversation focus on?",
    "How do I open a discovery conversation with this person?",
  ],
  notes: [
    "Help me turn my last observation into a plan.",
    "What should I be watching for between now and our next 1:1?",
  ],
  "profile-studio": [
    "Summarize this write-up in three lines for my 1:1.",
    "Which part of this should I raise first, and how?",
  ],
  compare: [
    "Where are these two most likely to friction?",
    "Who is better placed to lead the handover, and what would the other need?",
  ],
  scenarios: [
    "What should I watch for when this situation lands?",
    "How would I brief each of them differently?",
  ],
}

function parseProposedAction(content: string): ProposedAction | null {
  const match = content.match(/```action\s*([\s\S]*?)```/)
  if (!match) return null
  try {
    const raw = JSON.parse(match[1].trim()) as Partial<ProposedAction> & { type?: string }
    if (raw.type === "invite_summit") {
      return { type: "invite_summit", label: (raw as { label?: string }).label ?? "Invite to a Goals Studio discovery session" }
    }
    if (raw.type === "assign_learning" && (raw as { title?: string }).title) {
      const r = raw as { title: string; label?: string; goalId?: string; gapId?: string }
      return { type: "assign_learning", label: r.label ?? `Assign learning: ${r.title}`, title: r.title, goalId: r.goalId, gapId: r.gapId }
    }
    if (raw.type === "create_milestone") {
      const r = raw as { title?: string; goalId?: string; horizon?: Milestone["horizon"]; label?: string }
      if (r.title && r.goalId) {
        return {
          type: "create_milestone",
          label: r.label ?? `Add milestone: ${r.title}`,
          title: r.title,
          goalId: r.goalId,
          horizon: r.horizon ?? "d90",
        }
      }
    }
  } catch {
    return null
  }
  return null
}

/** Strip the machine-readable action block from displayed text. */
function stripActionBlock(content: string): string {
  return content.replace(/```action[\s\S]*?```/g, "").trim()
}

export type MeridianDevelopmentPanelProps = {
  memberId: string
  memberName: string
  tab: DevTab
  /** The member's formalized goals + development gaps. Forwarded (id + label
   *  only) to Meridian so it can cite REAL ids in a proposed action block
   *  instead of fabricating them — see _apply_surface_directive in the
   *  agent-engine's meridian.py. */
  goals?: Pick<SummitGoal, "goalId" | "title">[]
  gaps?: Pick<DevelopmentGap, "gapId" | "competency">[]
  /** Goals offering, Phase 2/4: the member has not shared goals with this
   *  caller. The panel then has no goal ids to forward (the dossier is
   *  redacted server-side) and says so in a sentence, rather than letting
   *  the empty list read as "no goals". The server renders its own
   *  <MEMBER_GOALS status="not_shared"> block on the same signal. */
  goalsNotShared?: boolean
  /** TDS-1b: PRISM withheld — Meridian is not grounded in it either. */
  prismNotShared?: boolean
  /**
   * TDS-4b. A counter the workspace bumps when "Start growth conversation" is
   * pressed; each new value sends ONE opening turn about this member.
   *
   * A counter rather than a boolean because the manager may start a second
   * conversation later in the same session, and a boolean that is already true
   * cannot say "again". Each value is handled once — effects that run twice
   * (StrictMode, a re-render) must not double-send.
   *
   * It goes through the SAME `send` as a typed question, so the turn is
   * persisted, appears in the transcript, travels over
   * `POST /v1/agents/chat/async`, and surfaces its failure in the alert below.
   * Nothing here adds grounding: `surface: "team_development"` is what makes the
   * engine swap in the MEMBER's profile, and that lives in one server module.
   */
  seedRequest?: number
}

/** The opening turn "Start growth conversation" sends (TDS-4b).
 *  Module-private: a value export here would trip
 *  `react-refresh/only-export-components`. Covered through the panel. */
function growthConversationOpener(memberName: string): string {
  const who = memberName.trim() || "this member"
  return `Help me open a growth conversation with ${who}. What should I lead with, what should I avoid, and what would a good outcome look like?`
}

/** The opening turn "Prep Me" sends: get the practitioner ready for a session
 *  with THIS member. Module-private (a value export would trip
 *  `react-refresh/only-export-components`); covered through the panel. */
function prepMeOpener(memberName: string): string {
  const who = memberName.trim() || "this member"
  return `Prep me for my next session with ${who}. What should I know going in, what should I ask, what should I avoid, and what would a good outcome look like?`
}

export function MeridianDevelopmentPanel({ memberId, memberName, tab, goals, gaps, goalsNotShared, prismNotShared, seedRequest }: MeridianDevelopmentPanelProps) {
  const { t } = useTranslation("managerPages")
  const sk = useDevSkin()
  const { user } = useAuth()
  const accessToken = user?.token ?? ""

  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [input, setInput] = useState("")
  const [staged, setStaged] = useState<ProposedAction | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const seededRef = useRef(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  // "Open full chat": the SAME panel instance, enlarged over the page, so the
  // transcript, grounding and unsent text carry over. Opens only on click.
  const [expanded, setExpanded] = useState(false)
  const [threadKey, setThreadKey] = useState(0)
  // Spoken replies: same `meridian_voice` key as the user chat page; only an
  // explicit "true" turns it on.
  const [audioOn, setAudioOn] = useState(() => {
    try { return localStorage.getItem("meridian_voice") === "true" } catch { return false }
  })
  const replyAudio = useReplyAudio(user?.token ?? "")
  const { speak, stop: stopSpeaking } = replyAudio
  const spokenRef = useRef<string | null>(null)

  const learning = useLearningPlan(memberId)
  const milestone = useCreateMilestone(memberId)
  const session = useGoalSession(memberId)

  // Persisted history so the manager can leave and resume the conversation.
  const { data: history, isLoading: historyLoading, isError: historyError } = useDossierChat(memberId)
  // D-15: stored turns the server held back because the member withdrew
  // sharing after they were written. Said, not silently missing.
  const { data: hiddenTurns } = useDossierChatHiddenTurns(memberId)
  const conversations = useMemo(() => splitConversations(history ?? []), [history])
  // The workspace reuses this panel for the next client: close the list so it never
  // shows (or reopens) the previous client's conversations.
  useEffect(() => {
    setHistoryOpen(false)
  }, [memberId])
  const saveChat = useSaveChatMessage(memberId)
  const saveRef = useRef(saveChat.mutate)
  saveRef.current = saveChat.mutate

  // Seed the visible transcript from stored history once, on first load.
  useEffect(() => {
    if (seededRef.current || !history || history.length === 0) return
    seededRef.current = true
    // Saved replies are already "heard": only replies that settle AFTER this are
    // read aloud, so opening the page with read-aloud on stays silent.
    spokenRef.current = `h-${history.length - 1}`
    setTurns(
      history.map((m, i) => ({ role: m.role, content: m.content, id: `h-${i}` })),
    )
  }, [history])

  const onAssistant = useCallback((raw: string) => {
    const action = parseProposedAction(raw)
    const content = stripActionBlock(raw) || "(no response)"
    setTurns((prev) => [...prev, { role: "assistant", content, id: `a-${Date.now()}` }])
    // Persist Meridian's reply so it survives navigation (fire-and-forget).
    saveRef.current({ role: "assistant", content })
    if (action) setStaged(action)
  }, [])

  const { send: sendToMeridian, isProcessing, partial, error, clearError } = useMeridianChat({
    sessionKey: threadKey === 0 ? memberId : `${memberId}:${threadKey}`,
    accessToken,
    // `surface` + `member_id` drive the member-profile grounding in the
    // agent-engine; `member_name` saves it a roster lookup. Real goal/gap ids
    // so a proposed action binds to an existing row, never a fabricated one.
    context: {
      surface: "team_development",
      member_id: memberId,
      member_name: memberName,
      active_tab: tab,
      goals: (goals ?? []).map((g) => ({ goalId: g.goalId, title: g.title })),
      gaps: (gaps ?? []).map((g) => ({ gapId: g.gapId, competency: g.competency })),
    },
    onAssistant,
  })

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [turns, partial, error, expanded])

  const contextChips = useMemo(
    () => [memberName, t("meridianDevelopmentPanel.tab", { defaultValue: "Tab: {{tab}}", tab })],
    [memberName, tab, t],
  )
  const goalsNotSharedLine = goalsNotShared
    ? t("meridianDevelopmentPanel.goalsNotShared", { defaultValue: "{{name}} has not shared their goals with you, so Meridian cannot see them either.", name: memberName || t("meridianDevelopmentPanel.thisMember", { defaultValue: "This member" }) })
    : null
  // TDS-1b. The engine already DROPS the member's USER_PROFILE block when it
  // cannot read their PRISM, so the reply really is ungrounded — say so, or a
  // plausible answer passes for an informed one.
  const prismNotSharedLine = prismNotShared
    ? t("meridianDevelopmentPanel.prismNotShared", { defaultValue: "{{name}} has not shared their PRISM profile with you, so Meridian is not grounded in it.", name: memberName || t("meridianDevelopmentPanel.thisMember", { defaultValue: "This member" }) })
    : null

  const historyHiddenLine =
    hiddenTurns && hiddenTurns > 0
      ? t("meridianDevelopmentPanel.historyHidden", { defaultValue: "Earlier messages are hidden because {{name}} has since stopped sharing with you. They may quote what was shared then.", name: memberName || t("meridianDevelopmentPanel.thisMember", { defaultValue: "This member" }) })
      : null

  const memberNameRef = useRef(memberName)
  memberNameRef.current = memberName

  // Own files attached to the NEXT question only. Sent as `file_ids` on that one
  // turn and cleared; never stored on the member.
  const [attached, setAttached] = useState<string[]>([])
  const [uploadOpen, setUploadOpen] = useState(false)
  const queryClient = useQueryClient()

  // The workspace reuses this panel when the viewer opens another client, so a file
  // chosen for one client's question must not follow them to the next.
  useEffect(() => {
    setAttached([])
  }, [memberId])

  // Voice typing, same as the user Home tile: review-then-send. A final chunk
  // lands in the box; it is NEVER auto-sent. `micBlocked` is set only by the
  // hook's fatal-error report.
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

  const send = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    stopDictation()
    setTurns((prev) => [...prev, { role: "user", content: trimmed, id: `u-${Date.now()}` }])
    saveChat.mutate({ role: "user", content: trimmed })
    // `active_tab` is passed per-send as well as in the base context so a tab
    // change between renders can't send a stale one.
    if (attached.length > 0) {
      void sendToMeridian(trimmed, { active_tab: tab }, { fileIds: attached })
    } else {
      void sendToMeridian(trimmed, { active_tab: tab })
    }
    setAttached([])
    setInput("")
  }

  // TDS-4b. "Start growth conversation" used to be `setTab("goals")` and
  // nothing else — it opened a tab and seeded no conversation at all.
  //
  // `sendRef` rather than `send` in the deps: `send` is rebuilt every render, so
  // depending on it would re-run this effect constantly and the ref-guard would
  // be the only thing standing between that and a flood of turns. The guard
  // stays regardless, because an effect that runs twice for one value (React
  // StrictMode does exactly that in development) must not send twice.
  const sendRef = useRef(send)
  sendRef.current = send
  const seededRequestRef = useRef(0)
  useEffect(() => {
    if (!seedRequest || seedRequest === seededRequestRef.current) return
    seededRequestRef.current = seedRequest
    sendRef.current(growthConversationOpener(memberNameRef.current))
  }, [seedRequest])

  // Speak each newly settled assistant reply once, only while audio is on.
  useEffect(() => {
    if (!audioOn) return
    const last = turns[turns.length - 1]
    if (last && last.role === "assistant" && spokenRef.current !== last.id) {
      spokenRef.current = last.id
      void speak(last.content)
    }
  }, [audioOn, turns, speak])
  // A different client: whatever was being read about the previous one stops and
  // its queue is cleared (the hook also stops on unmount).
  useEffect(() => {
    stopSpeaking()
  }, [memberId, stopSpeaking])

  useEffect(() => {
    if (!expanded) return
    // Move focus into the enlarged panel; hand it back to the opener on close.
    const opener = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setExpanded(false) }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      opener?.focus?.()
    }
  }, [expanded])

  const toggleAudio = () => {
    const next = !audioOn
    setAudioOn(next)
    try { localStorage.setItem("meridian_voice", String(next)) } catch { /* storage unavailable */ }
    if (!next) stopSpeaking()
  }

  // New Chat clears what is on screen and starts a fresh Meridian session for
  // this member. The saved thread about the member is NOT deleted: History
  // brings it back. Disabled mid-turn so the answer cannot land in the new view.
  const startNewChat = () => {
    if (isProcessing) return
    // A history request still in flight must not refill the screen after this.
    seededRef.current = true
    stopDictation()
    setMicBlocked(false)
    clearError()
    stopSpeaking()
    setTurns([])
    setStaged(null)
    setInput("")
    setAttached([])
    setThreadKey((k) => k + 1)
  }

  // Reopen ONE saved conversation (not the whole flat list). Ids keep the index in
  // the flat list so the "already heard" marker below stays consistent with the seed.
  const loadSavedConversation = (c: SavedConversation) => {
    if (isProcessing) return
    stopSpeaking()
    spokenRef.current = `h-${c.startIndex + c.messages.length - 1}`
    setTurns(c.messages.map((m, i) => ({ role: m.role, content: m.content, id: `h-${c.startIndex + i}` })))
    setHistoryOpen(false)
  }

  // Prep Me: ONE opening turn about this member, through the same `send` as a
  // typed question (persisted, shown, grounded by `surface` + `member_id`).
  // Nothing here adds grounding or a new endpoint.
  const prepMe = () => {
    if (isProcessing) return
    send(prepMeOpener(memberNameRef.current))
  }

  const continueConversation = () => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
    inputRef.current?.focus()
  }

  const applyStaged = () => {
    if (!staged) return
    if (staged.type === "invite_summit") session.mutate("invite")
    else if (staged.type === "assign_learning") {
      learning.mutate({ title: staged.title, goalId: staged.goalId, gapId: staged.gapId })
    } else if (staged.type === "create_milestone") {
      milestone.mutate({ goalId: staged.goalId, title: staged.title, horizon: staged.horizon })
    }
    setStaged(null)
  }

  const content = (
    <>
    {expanded ? (
      <div className="fixed inset-0 z-40 bg-slate-900/40" onClick={() => setExpanded(false)} aria-hidden="true" data-testid="meridian-full-chat-backdrop" />
    ) : null}
    <div
      className={cn(
        "flex h-full flex-col border bg-white",
        sk.radius,
        sk.border200,
        expanded && "fixed inset-4 z-50 h-auto shadow-2xl md:inset-x-[10%] md:inset-y-6",
      )}
      data-testid="meridian-member-panel"
      data-expanded={expanded ? "true" : "false"}
      {...(expanded ? { role: "dialog", "aria-modal": true, "aria-label": t("meridianDevelopmentPanel.fullChatLabel", { defaultValue: "Meridian full chat" }) } : {})}
    >
      <MeridianActionBar
        testIdPrefix="member-meridian"
        labels={{
          actions: t("meridianDevelopmentPanel.actions", { defaultValue: "Meridian actions" }),
          newChat: t("meridianDevelopmentPanel.newChat", { defaultValue: "New Chat" }),
          history: conversations.length > 0
            ? t("meridianDevelopmentPanel.historyWithCount", { defaultValue: "History ({{n}})", n: conversations.length })
            : t("meridianDevelopmentPanel.history", { defaultValue: "History" }),
          audioOn: t("meridianDevelopmentPanel.audioOn", { defaultValue: "Read replies aloud" }),
          audioOff: t("meridianDevelopmentPanel.audioOff", { defaultValue: "Stop reading replies aloud" }),
        }}
        onNewChat={startNewChat}
        newChatDisabled={isProcessing}
        historyOpen={historyOpen}
        historyPanelId="member-meridian-history"
        onToggleHistory={() => setHistoryOpen((v) => !v)}
        audioOn={audioOn}
        onToggleAudio={toggleAudio}
        extraActions={
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 px-2.5 text-xs"
              onClick={prepMe}
              disabled={isProcessing}
              data-testid="member-meridian-prep-me"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t("meridianDevelopmentPanel.prepMe", { defaultValue: "Prep Me" })}
            </Button>
            {/* The same Documents dropdown as the full chat (its own library, grouped by
                date, "Upload a document" on top). Here the choice rides the NEXT
                question only. */}
            <DocumentsDropdown
              selectedIds={attached}
              onChange={setAttached}
              onUpload={() => setUploadOpen(true)}
              className="h-8 px-2.5 text-xs"
            />
          </>
        }
        exportMenu={
          <MeridianExportMenu
            memberName={memberName}
            managerName={user?.fullName || user?.name || user?.email || ""}
            turns={turns}
          />
        }
      />
      {replyAudio.isPlaying || replyAudio.synthesizing || replyAudio.queueLength > 0 ? (
        <ReplyAudioBar
          isPaused={replyAudio.isPaused}
          queueLength={replyAudio.queueLength}
          onRewind={() => replyAudio.seekBy(-5)}
          onTogglePause={() => {
            if (replyAudio.isAutoplayBlocked) replyAudio.unlock()
            else if (replyAudio.isPaused) replyAudio.resume()
            else replyAudio.pause()
          }}
          onForward={() => replyAudio.seekBy(5)}
          onSkip={replyAudio.skip}
          onCancel={stopSpeaking}
        />
      ) : null}
      {historyOpen ? (
        <div id="member-meridian-history" className={cn(// [contain:inline-size]: the nowrap title's min-content must not propagate up to the page's
          // main column (a flex-1 item with min-width:auto), which is what widened the whole page.
          "max-h-56 min-w-0 overflow-x-hidden overflow-y-auto border-b p-2 [contain:inline-size]", sk.border100)} data-testid="member-meridian-history-panel">
          <p className="mb-1 px-1 text-[11px] font-medium text-slate-500">
            {t("meridianDevelopmentPanel.historyHeading", { defaultValue: "Earlier conversation about this member" })}
          </p>
          {/* Three states kept apart: a failed read must not pass for "none". */}
          {historyLoading ? (
            <p className="px-1 text-xs text-slate-500" role="status" data-testid="member-meridian-history-loading">
              {t("meridianDevelopmentPanel.historyLoading", { defaultValue: "Loading the saved conversation…" })}
            </p>
          ) : historyError ? (
            <p className="px-1 text-xs text-amber-800" role="alert" data-testid="member-meridian-history-error">
              {t("meridianDevelopmentPanel.historyError", { defaultValue: "Couldn't load the saved conversation. Try again later." })}
            </p>
          ) : !history || history.length === 0 ? (
            <p className="px-1 text-xs text-slate-500" data-testid="member-meridian-history-empty">
              {t("meridianDevelopmentPanel.historyEmpty", { defaultValue: "No earlier conversation about this member yet." })}
            </p>
          ) : (
            <ul className="min-w-0 space-y-0.5" data-testid="member-meridian-history-list">
              {conversations.map((c) => (
                <li key={c.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => loadSavedConversation(c)}
                    disabled={isProcessing}
                    className="block w-full min-w-0 max-w-full overflow-hidden rounded px-1 py-1 text-left hover:bg-slate-50 disabled:opacity-60"
                    data-testid={`member-meridian-history-row-${c.startIndex}`}
                  >
                    <span className="block truncate text-xs font-medium text-slate-800" title={c.title}>
                      {c.title || t("meridianDevelopmentPanel.historyUntitled", { defaultValue: "Untitled conversation" })}
                    </span>
                    {c.endedAt ? (
                      <span className="block text-[11px] text-slate-500">
                        {formatDistanceToNow(c.endedAt, { addSuffix: true })}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      <div className={cn("flex items-center gap-2 border-b p-3", sk.border100)}>
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br text-white", sk.avatarGradient)}>
          <Bot className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <div className={cn("text-sm font-semibold", sk.text800)}>{t("meridianDevelopmentPanel.meridian", { defaultValue: "Meridian" })}</div>
          {/* Deliberately NOT a socket indicator. The old dot read "Connected"
              off the WebSocket while the panel was incapable of answering —
              the transport it described had stopped being the one that carries
              the question. This reports the turn, which is what the manager
              can act on. */}
          <div className={cn("flex items-center gap-1 text-[11px]", sk.text400)}>
            {isProcessing ? t("meridianDevelopmentPanel.thinking", { defaultValue: "Thinking…" }) : t("meridianDevelopmentPanel.askAboutThisMember", { defaultValue: "Ask about this member" })}
          </div>
        </div>
        {/* T2: export the conversation on screen. Browser-only; "Email" opens
            the manager's mail client, never a server send. */}
        <div className="ml-auto">
          <Button
            size="sm"
            variant="ghost"
            className={cn("h-8 gap-1.5 px-2.5 text-xs", "text-[#127A8A]")}
            onClick={() => setExpanded((v) => !v)}
            aria-pressed={expanded}
            data-testid="member-meridian-open-full"
          >
            {expanded
              ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              : <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
            {expanded
              ? t("meridianDevelopmentPanel.closeFullChat", { defaultValue: "Close full chat" })
              : t("meridianDevelopmentPanel.openFullChat", { defaultValue: "Open full chat" })}
          </Button>
        </div>
        {/* Picks up this manager's saved conversation about the member, which
            the panel loads from history. It used to post a Summit "resume" that
            growth recorded as an invite and that did nothing anyone could see. */}
        <Button
          size="sm"
          variant="outline"
          onClick={continueConversation}
          disabled={turns.length === 0}
          title={turns.length === 0 ? t("meridianDevelopmentPanel.noEarlierConversationAboutThis", { defaultValue: "No earlier conversation about this member yet" }) : undefined}
        >{t("meridianDevelopmentPanel.continueSession", { defaultValue: "Continue session" })}</Button>
      </div>

      <div className={cn("flex flex-wrap gap-1.5 border-b px-3 py-2", sk.border100)}>
        {contextChips.map((chip) => (
          <Badge key={chip} variant="secondary" className="text-[10px] capitalize">
            {chip}
          </Badge>
        ))}
      </div>
      {prismNotSharedLine ? (
        <p className={cn("px-3 pt-2 text-xs", sk.text500)} data-testid="meridian-prism-not-shared">
          {prismNotSharedLine}
        </p>
      ) : null}
      {historyHiddenLine ? (
        <p className={cn("px-3 pt-2 text-xs", sk.text500)} data-testid="meridian-history-hidden">
          {historyHiddenLine}
        </p>
      ) : null}
      {goalsNotSharedLine ? (
        <p className={cn("border-b px-3 py-2 text-xs", sk.border200, sk.text500)} data-testid="meridian-goals-not-shared">
          {goalsNotSharedLine}
        </p>
      ) : null}

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3">
        {turns.length === 0 ? (
          <div className="space-y-2">
            <p className={cn("text-xs", sk.text400)}>{t("meridianDevelopmentPanel.suggestedPrompts", { defaultValue: "Suggested prompts" })}</p>
            {SUGGESTED_PROMPTS[tab].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => send(p)}
                className={cn("block w-full rounded-lg border p-2 text-left text-xs hover:text-slate-900", sk.border200, sk.text600, sk.accentBorderHover)}
              >
                {p}
              </button>
            ))}
          </div>
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className={cn("flex gap-2", turn.role === "user" ? "flex-row-reverse" : "")}>
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", turn.role === "user" ? "bg-slate-200" : sk.accentBgSoft)}>
                {turn.role === "user" ? <User className={cn("h-3.5 w-3.5", sk.text500)} /> : <Bot className={cn("h-3.5 w-3.5", sk.accentText)} />}
              </span>
              {/* Walk F3: Meridian answers in markdown; render it (as every other
                  Meridian chat surface does) instead of printing "**" literally.
                  The viewer's own words stay plain text. */}
              {turn.role === "user" ? (
                <div className={cn("max-w-[80%] whitespace-pre-wrap rounded-lg p-2 text-xs", sk.text700, sk.bgMuted100)}>
                  {turn.content}
                </div>
              ) : (
                <AssistantMarkdown
                  text={turn.content}
                  className={cn("max-w-[80%] min-w-0 break-words rounded-lg p-2 text-xs", sk.text700, sk.bgMuted50)}
                />
              )}
            </div>
          ))
        )}
        {isProcessing ? (
          <div className="flex gap-2">
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", sk.accentBgSoft)}>
              <Bot className={cn("h-3.5 w-3.5", sk.accentText)} />
            </span>
            <div className={cn("max-w-[80%] min-w-0 break-words rounded-lg p-2 text-xs", sk.bgMuted50, sk.text500)}>
              {partial ? (
                <AssistantMarkdown text={stripActionBlock(partial)} />
              ) : (
                t("meridianDevelopmentPanel.thinking", { defaultValue: "Thinking…" })
              )}
            </div>
          </div>
        ) : null}
        {/* A failed turn must SAY it failed. The predecessor of this panel
            discarded the transport's error frame, so a dead send looked exactly
            like a question nobody had answered yet. */}
        {error ? (
          <div
            role="alert"
            className={cn(
              "flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900",
            )}
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <div className="flex-1">
              <p>{error}</p>
              <button
                type="button"
                onClick={clearError}
                className="mt-1 underline underline-offset-2"
              >{t("meridianDevelopmentPanel.dismiss", { defaultValue: "Dismiss" })}</button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Staged action card — manager confirmation required */}
      {staged ? (
        <Card className={cn("m-3", sk.accentBorderSoft, sk.accentBgFaint)}>
          <CardContent className="space-y-2 p-3">
            <div className={cn("text-xs font-semibold", sk.text700)}>{t("meridianDevelopmentPanel.proposedAction", { defaultValue: "Proposed action" })}</div>
            <p className={cn("text-xs", sk.text600)}>{staged.label}</p>
            <div className="flex gap-2">
              <Button size="sm" onClick={applyStaged}>{t("meridianDevelopmentPanel.apply", { defaultValue: "Apply" })}</Button>
              <Button size="sm" variant="ghost" onClick={() => setStaged(null)}>{t("meridianDevelopmentPanel.dismiss", { defaultValue: "Dismiss" })}</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {attached.length > 0 ? (
        <div
          className={cn("flex flex-wrap items-center gap-1.5 border-t px-3 pt-2 text-xs", sk.border100)}
          data-testid="member-meridian-attached"
        >
          <span className={sk.text600}>
            {t("meridianDevelopmentPanel.attachedForNext", { defaultValue: "Attached to your next question only. Nothing is saved on the client." })}
          </span>
          <button type="button" className="underline" onClick={() => setAttached([])} data-testid="member-meridian-attached-clear">
            {t("meridianDevelopmentPanel.attachClear", { defaultValue: "Remove" })}
          </button>
        </div>
      ) : null}

      <UploadDocumentsModal
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onUploaded={() => {
          setUploadOpen(false)
          void queryClient.invalidateQueries({ queryKey: ["documents"] })
          void queryClient.invalidateQueries({ queryKey: ["file_service"] })
        }}
      />

      <form
        className={cn("flex items-center gap-2 border-t p-3", sk.border100)}
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
      >
        {dictation.supported ? (
          <Button
            type="button"
            size="icon"
            variant={dictation.listening ? "default" : "outline"}
            onClick={toggleMic}
            aria-pressed={dictation.listening}
            aria-label={
              dictation.listening
                ? t("meridianDevelopmentPanel.micStop", { defaultValue: "Stop voice typing" })
                : t("meridianDevelopmentPanel.micStart", { defaultValue: "Type by voice" })
            }
            title={
              dictation.listening
                ? t("meridianDevelopmentPanel.micStop", { defaultValue: "Stop voice typing" })
                : t("meridianDevelopmentPanel.micStart", { defaultValue: "Type by voice" })
            }
            data-testid="member-meridian-mic"
          >
            {dictation.listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
          </Button>
        ) : (
          <span
            title={t("meridianDevelopmentPanel.micUnsupported", { defaultValue: "Voice input isn't supported in this browser — please type." })}
          >
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled
              aria-label={t("meridianDevelopmentPanel.micUnsupported", { defaultValue: "Voice input isn't supported in this browser — please type." })}
              data-testid="member-meridian-mic"
            >
              <MicOff className="h-4 w-4" aria-hidden="true" />
            </Button>
          </span>
        )}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            dictation.listening
              ? t("meridianDevelopmentPanel.listening", { defaultValue: "Listening…" })
              : t("meridianDevelopmentPanel.askAboutThisMember2", { defaultValue: "Ask about this member…" })
          }
          aria-label={t("meridianDevelopmentPanel.askMeridianAboutThisMember", { defaultValue: "Ask Meridian about this member" })}
          className={cn("flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none", sk.border200, sk.accentBorderFocus)}
        />
        <Button type="submit" size="icon" disabled={!input.trim() || isProcessing}>
          <Send className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">{t("meridianDevelopmentPanel.send", { defaultValue: "Send" })}</span>
        </Button>
      </form>
      <span className="sr-only" role="status" aria-live="polite" data-testid="member-meridian-mic-live">
        {dictation.listening ? t("meridianDevelopmentPanel.listening", { defaultValue: "Listening…" }) : ""}
      </span>
      {micBlocked ? (
        <p role="status" className="px-3 pb-1 text-[11px] text-amber-800" data-testid="member-meridian-mic-blocked">
          {t("meridianDevelopmentPanel.micBlocked", { defaultValue: "Microphone blocked — allow it in your browser settings." })}
        </p>
      ) : null}
      {dictation.supported ? (
        <p className={cn("px-3 pb-2 text-[11px]", sk.text400)}>
          {t("meridianDevelopmentPanel.micNote", { defaultValue: "Voice typing uses your browser's speech service." })}
        </p>
      ) : null}
    </div>
    </>
  )

  // Enlarged: render at the document root. Inline, the fixed panel sat inside the
  // page's own stacking contexts, so the left rail and the page header painted
  // OVER it and hid its toolbar (seen on stable, 2026-12-14). Same component, so
  // the transcript and unsent text are kept.
  return expanded ? createPortal(content, document.body) : content
}
