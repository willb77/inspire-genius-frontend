import { Fragment, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import {
  ArrowRight,
  ClipboardCheck,
  Loader2,
  Lock,
  Mic,
  MicOff,
  MessageSquareText,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ROUTES } from "@/constants/routes"
import { useAdvanceJourney } from "@/hooks/direction-setting/useJourney"
import { useRehearsal } from "@/hooks/direction-setting/useRehearsal"
import { useSpeechDictation } from "@/hooks/interview/useSpeechDictation"
import { MERIDIAN_VOICE, useTTS } from "@/hooks/useTTS"
import { ttsLanguage } from "@/lib/voiceLanguage"
import type {
  RehearsalFeedback,
  RehearsalSession,
  RehearsalTurn,
} from "@/types/direction-setting"

/**
 * Stage 12 — "Can I practise?"
 *
 * The last stage, and the only optional one. Somebody may well arrive here
 * unemployed, rehearsing for a job they need, so the register throughout is
 * practice rather than assessment — and that is a contract, not a tone.
 *
 * ## Three things this page must never grow
 *
 * 1. **A number that reads as a quality.** No score, no star rating, no "4 of 6
 *    answered well", no progress-as-performance bar. A question counter is fine
 *    and expected. The backend deliberately composes no digit into any feedback
 *    sentence; a surface that adds one has rebuilt the evaluation tool this
 *    stage was carefully built not to be.
 * 2. **A rewritten self-advocacy line.** `feedback.youAlreadyHave` is one of the
 *    person's own lines, generated upstream to never name a PRISM dimension or
 *    quote a score. It is rendered verbatim, with no label in front of it —
 *    labelling it "Strength" turns the one plain sentence here back into a
 *    rubric.
 * 3. **A validation error on an empty answer.** "Nothing came out" is a real
 *    thing that happens, most often on the questions that matter, and it has its
 *    own kind response server-side. The submit button is never disabled for it.
 *
 * ## The wiring, and why it looks nothing like stages 6, 9 and 10
 *
 * Answering is **synchronous**: `POST .../answers` returns the feedback. Nothing
 * on this page waits on a job for the thing the person came for. `useRehearsal`
 * does poll one job — Nova re-saying that same feedback more warmly — but it is
 * a progressive enhancement that swaps the text in if it arrives and costs
 * nothing if it never does. No phase, no spinner and no button here depends on
 * it.
 *
 * The three presentational components below stay exported and prop-driven, as
 * they were built: they are the seams a voice input or a coach-side read-only
 * view would attach to.
 */

/** One rehearsal question, with the reason it's worth practising. */
export function QuestionPrompt({
  question,
  why,
  index,
  total,
}: {
  question: string
  why?: string | null
  index?: number
  total?: number
}) {
  const { t } = useTranslation("directionPages")
  return (
    <div>
      {typeof index === "number" && typeof total === "number" && (
        <p className="mb-1 text-xs text-muted-foreground">
          {t("rehearse.questionXofY", {
            defaultValue: "Question {{index}} of {{total}}",
            index,
            total,
          })}
        </p>
      )}
      <p className="flex items-start gap-2 font-medium">
        <MessageSquareText
          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
          aria-hidden
        />
        <span>{question}</span>
      </p>
      {why && <p className="mt-1.5 text-sm text-muted-foreground">{why}</p>}
    </div>
  )
}

/**
 * The microphone, as the answer box sees it. Owned by the page (which holds
 * `useSpeechDictation`), so the page also knows when it is listening.
 */
export type AnswerVoice = {
  /** False where the browser has no Web Speech API: the button is disabled, with a reason. */
  supported: boolean
  listening: boolean
  /** Set only by the dictation hook's FATAL-error report (permission denied, no mic). */
  blocked: boolean
  onToggle: () => void
}

/**
 * The answer box.
 *
 * The submit button is **never disabled for an empty answer** — it changes what
 * it says instead. Blocking submit would turn the most common honest outcome
 * ("nothing came out") into a form error, which is the one register this stage
 * cannot afford.
 */
export function AnswerInput({
  value,
  onChange,
  onSubmit,
  disabled = false,
  isSubmitting = false,
  placeholder,
  voice,
  autoFocus = false,
}: {
  value?: string
  onChange?: (next: string) => void
  onSubmit?: () => void
  disabled?: boolean
  isSubmitting?: boolean
  placeholder?: string
  /** Omit it and there is no microphone button at all. */
  voice?: AnswerVoice
  /** Focus the box on mount — used when the person asks for another go. */
  autoFocus?: boolean
}) {
  const { t } = useTranslation("directionPages")
  const blank = !value?.trim()
  const listening = !!voice?.listening
  return (
    <div className="space-y-2">
      <Textarea
        value={value ?? ""}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled}
        autoFocus={autoFocus}
        rows={5}
        aria-label={t("rehearse.yourAnswer", "Your answer")}
        placeholder={
          listening
            ? t("rehearse.listening", "Listening…")
            : placeholder ??
              t("rehearse.answerPlaceholder", "Say it the way you'd actually say it — no need to polish.")
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          onClick={onSubmit}
          disabled={disabled || isSubmitting}
        >
          {isSubmitting && (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
          )}
          {blank
            ? t("rehearse.nothingCameToMind", "Nothing came to mind")
            : t("rehearse.tryThisAnswer", "Try this answer")}
        </Button>
        {/* Voice is the obvious second input for a rehearsal — a spoken answer
            is the thing being practised. Review-then-send, as on the home tile
            (R6-3): what is heard lands in the box above and is never sent on its
            own; the person reads it, edits it, and presses the button. */}
        {voice &&
          (voice.supported ? (
            <Button
              type="button"
              variant={listening ? "default" : "outline"}
              size="sm"
              onClick={voice.onToggle}
              disabled={disabled}
              aria-pressed={listening}
              data-testid="rehearse-mic"
            >
              {listening ? (
                <MicOff className="mr-1.5 h-4 w-4" aria-hidden />
              ) : (
                <Mic className="mr-1.5 h-4 w-4" aria-hidden />
              )}
              {listening
                ? t("rehearse.micStop", "Stop listening")
                : t("rehearse.answerOutLoud", "Answer out loud")}
            </Button>
          ) : (
            <span
              title={t("rehearse.micUnsupported", "Voice input isn't supported in this browser — please type your answer.")}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled
                aria-describedby="rehearse-mic-unsupported"
                data-testid="rehearse-mic"
              >
                <MicOff className="mr-1.5 h-4 w-4" aria-hidden />
                {t("rehearse.answerOutLoud", "Answer out loud")}
              </Button>
            </span>
          ))}
      </div>
      {voice && (
        <span className="sr-only" role="status" aria-live="polite">
          {listening ? t("rehearse.listening", "Listening…") : ""}
        </span>
      )}
      {voice?.blocked && (
        <p role="status" className="text-xs text-amber-800" data-testid="rehearse-mic-blocked">
          {t("rehearse.micBlocked", "Microphone blocked — allow it in your browser settings.")}
        </p>
      )}
      {voice &&
        (voice.supported ? (
          <p className="text-xs text-muted-foreground" data-testid="rehearse-mic-note">
            {t("rehearse.micNote", "Voice typing uses your browser's speech service.")}
          </p>
        ) : (
          <p
            id="rehearse-mic-unsupported"
            className="text-xs text-muted-foreground"
            data-testid="rehearse-mic-unsupported"
          >
            {t("rehearse.micUnsupported", "Voice input isn't supported in this browser — please type your answer.")}
          </p>
        ))}
      {blank && !disabled && (
        <p className="text-xs text-muted-foreground">
          {t("rehearse.youCanSendThisBlank", "You can send this blank. Drawing one is an answer too, and it gets a reply rather than a complaint.")}
        </p>
      )}
    </div>
  )
}

/**
 * Feedback on one answer. Never a mark out of ten — what's there, one thing to
 * try, and one of the person's own lines to walk in with.
 *
 * When Nova's warmer wording landed (`phrasing: "specialist"`) it replaces the
 * two derived sentences, since it says the same finding. The self-advocacy line
 * is still rendered underneath unless that prose already quotes it — verbatim
 * either way.
 *
 * `covers` ("A strong answer here covers") renders only when the server sent a
 * non-empty list; older turns have none and look exactly as they did. The
 * "Try that one again" button renders only when the page passes `onRetry`,
 * which it does only when the session says `canRetry: true`.
 */
export function FeedbackPanel({
  feedback,
  onRetry,
  retryDisabled = false,
}: {
  feedback?: RehearsalFeedback | null
  onRetry?: () => void
  retryDisabled?: boolean
}) {
  const { t } = useTranslation("directionPages")
  if (!feedback) return null

  const warm = feedback.phrasing === "specialist" && !!feedback.statement.trim()
  const advocacy = feedback.youAlreadyHave?.trim() || null
  const advocacyInProse = !!(
    warm &&
    advocacy &&
    feedback.statement.includes(advocacy)
  )
  const covers = (feedback.covers ?? []).map((c) => c?.trim()).filter((c): c is string => !!c)

  return (
    <Card className="border-primary/30 bg-primary/[0.03]">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden />
          {t("rehearse.onThatAnswer", "On that answer")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {warm ? (
          <p className="text-muted-foreground">{feedback.statement}</p>
        ) : (
          <>
            <p className="text-muted-foreground">{feedback.noticed}</p>
            <div>
              <p className="font-medium">{t("rehearse.oneThingToTryNext", "One thing to try next time")}</p>
              <p className="mt-1 text-muted-foreground">{feedback.tryThis}</p>
            </div>
          </>
        )}

        {/* Their own words, unlabelled and unedited. */}
        {advocacy && !advocacyInProse && (
          <p className="border-l-2 border-primary/40 pl-3 text-muted-foreground italic">
            {advocacy}
          </p>
        )}

        {covers.length > 0 && (
          <div data-testid="rehearse-covers">
            <h3 className="text-sm font-medium">
              {t("rehearse.strongAnswerCovers", "A strong answer here covers")}
            </h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
              {covers.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {feedback.note && (
          <p className="text-xs text-muted-foreground/80">{feedback.note}</p>
        )}

        {onRetry && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={retryDisabled}
          >
            <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden />
            {t("rehearse.tryThatOneAgain", "Try that one again")}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * What read-aloud says for one piece of feedback: the same substance
 * `FeedbackPanel` shows, decided by the same rules, so the voice cannot say
 * something the screen does not. Not the small-print `note`, and no headings.
 */
function feedbackSpeech(feedback: RehearsalFeedback): string[] {
  const warm = feedback.phrasing === "specialist" && !!feedback.statement.trim()
  const advocacy = feedback.youAlreadyHave?.trim() || null
  const advocacyInProse = !!(warm && advocacy && feedback.statement.includes(advocacy))
  const parts = warm ? [feedback.statement] : [feedback.noticed, feedback.tryThis]
  if (advocacy && !advocacyInProse) parts.push(advocacy)
  return parts.map((p) => p?.trim()).filter((p): p is string => !!p)
}

/** The localStorage key for the read-aloud switch. Its own, not `meridian_voice`. */
const READ_ALOUD_KEY = "rehearse_read_aloud"

/** One question in the transcript, with every go at it in the order given. */
type TranscriptGroup = {
  index: number
  question: RehearsalTurn["question"]
  attempts: RehearsalTurn[]
}

/**
 * Turns grouped by question, in the order each question was first answered. A
 * retry is another turn on the same `index`; a turn with no `attempt` is
 * attempt 1, so a transcript recorded before retries groups to one row each.
 */
function groupTurns(turns: RehearsalTurn[]): TranscriptGroup[] {
  const groups: TranscriptGroup[] = []
  const byIndex = new Map<number, TranscriptGroup>()
  for (const turn of turns) {
    let group = byIndex.get(turn.index)
    if (!group) {
      group = { index: turn.index, question: turn.question, attempts: [] }
      byIndex.set(turn.index, group)
      groups.push(group)
    }
    group.attempts.push(turn)
  }
  return groups
}

/** What has been answered so far, for someone who wants to look back over it. */
function Transcript({ turns }: { turns: RehearsalTurn[] }) {
  const { t } = useTranslation("directionPages")
  if (!turns.length) return null
  return (
    <section aria-labelledby="rehearse-transcript">
      <h2 id="rehearse-transcript" className="mb-2 text-sm font-medium">
        {t("rehearse.whatYouSaid", "What you said")}
      </h2>
      <ul className="space-y-3">
        {groupTurns(turns).map((group) => (
          <li key={group.index} data-testid="rehearse-transcript-question">
            <Card>
              <CardContent className="space-y-2 p-4">
                <p className="text-sm font-medium">{group.question.prompt}</p>
                {group.attempts.map((turn) => (
                  <Fragment key={`${turn.index}:${turn.attempt ?? 1}`}>
                    {/* Labelled only when there was more than one go, so a
                        single answer reads exactly as it always has. */}
                    {group.attempts.length > 1 && (
                      <p className="pt-1 text-xs font-medium text-muted-foreground">
                        {t("rehearse.attemptN", {
                          defaultValue: "Attempt {{n}}",
                          n: turn.attempt ?? 1,
                        })}
                      </p>
                    )}
                    {turn.answer ? (
                      <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                        {turn.answer}
                      </p>
                    ) : (
                      <p className="text-sm italic text-muted-foreground">
                        {t("rehearse.youLeftThisOneBlank", "You left this one blank.")}
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {turn.feedback?.tryThis}
                    </p>
                  </Fragment>
                ))}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The privacy controls, stated rather than buried.
 *
 * All three promises the backend actually keeps, in the order somebody worries
 * about them: nobody sees this, it goes away on its own, and you can make it go
 * away now. Sharing renders **off unless the server says otherwise** — opting
 * out is never the action required.
 */
function PrivacyPanel({
  session,
  isSavingSharing,
  isDeleting,
  onSharingChange,
  onDelete,
}: {
  session: RehearsalSession
  isSavingSharing: boolean
  isDeleting: boolean
  onSharingChange: (shared: boolean) => void
  onDelete: () => void
}) {
  const { t } = useTranslation("directionPages")
  const shared = session.sharedWithCoach === true
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Lock className="h-4 w-4 text-muted-foreground" aria-hidden />
          {t("rehearse.thisTranscriptIsYours", "This transcript is yours")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <label htmlFor="rehearse-sharing" className="font-medium">
              {t("rehearse.shareThisWithACoach", "Share this with a coach")}
            </label>
            <p className="mt-0.5 text-muted-foreground">
              {shared
                ? t("rehearse.sharingOn", "On. A coach you work with can read these answers. Turn it off whenever you like.")
                : t("rehearse.sharingOff", "Off. Nobody else can see these answers — not a coach, not your employer.")}
            </p>
          </div>
          <Switch
            id="rehearse-sharing"
            checked={shared}
            disabled={isSavingSharing}
            onCheckedChange={onSharingChange}
            aria-label={t("rehearse.shareThisWithACoach", "Share this with a coach")}
          />
        </div>

        <p className="text-muted-foreground">
          {t("rehearse.retention", {
            defaultValue:
              "Kept for {{days}} days after you last use it, then deleted on its own. Coming back to it starts that clock again.",
            days: session.retentionDays,
          })}
        </p>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="ghost" size="sm" disabled={isDeleting}>
              <Trash2 className="mr-1.5 h-4 w-4" aria-hidden />
              {t("rehearse.deleteThisRehearsal", "Delete this rehearsal")}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("rehearse.deleteThisRehearsal2", "Delete this rehearsal?")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("rehearse.theQuestionsYourAnswersAnd", "The questions, your answers and the feedback on them are removed — not hidden, not archived. Your journey still shows you did this step. There is no undo, which is the point.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("rehearse.keepIt", "Keep it")}</AlertDialogCancel>
              <AlertDialogAction onClick={onDelete}>{t("rehearse.deleteIt", "Delete it")}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}

export default function RehearsePage() {
  const { t } = useTranslation("directionPages")
  const navigate = useNavigate()
  const advance = useAdvanceJourney()
  const {
    phase,
    session,
    currentQuestion,
    lastTurn,
    lastFeedback,
    note,
    justDeleted,
    isStarting,
    isAnswering,
    isFinishing,
    isDeleting,
    isSavingSharing,
    start,
    answer,
    finish,
    setSharing,
    remove,
    actionError,
  } = useRehearsal()

  const [draft, setDraft] = useState("")

  /* Answering out loud (rehearse-voice, R6-3's wiring). A finished phrase is
     appended to the draft and NEVER sent on its own: the person reviews it and
     presses the button, exactly as for a typed answer. `micBlocked` is set only
     by the hook's fatal-error report. The hook lives here, not in AnswerInput,
     so the page knows `dictation.listening` — read-aloud must stay quiet while
     the person is speaking. */
  const [micBlocked, setMicBlocked] = useState(false)
  const dictation = useSpeechDictation({
    lang: ttsLanguage(),
    onFinal: (chunk) => setDraft((prev) => (prev ? `${prev} ${chunk}` : chunk)),
    onError: () => setMicBlocked(true),
  })
  const stopDictation = dictation.stop

  /* Read-aloud (rehearse-voice PR 2, R6-2's shape). Off unless the stored value
     is exactly "true", so an absent key is OFF. Meridian's voice. */
  const [readAloud, setReadAloud] = useState(() => {
    try { return localStorage.getItem(READ_ALOUD_KEY) === "true" } catch { return false }
  })
  const { speak, stop: stopSpeaking } = useTTS({ voice: MERIDIAN_VOICE })
  /** The key of the last item spoken (or consumed silently while the mic was open). */
  const spokenRef = useRef<string | null>(null)
  /* Nothing is spoken until the person has DONE something on this page — a
     session already open at load is not read out unprompted (browsers block
     audio without a gesture, so it would be silent or erratic anyway). It is
     read when they press the toggle, or the next item after they act. */
  const actedRef = useRef(false)
  const acted = () => {
    actedRef.current = true
  }

  const toggleReadAloud = (next: boolean) => {
    acted()
    setReadAloud(next)
    try { localStorage.setItem(READ_ALOUD_KEY, String(next)) } catch { /* storage unavailable */ }
    if (!next) stopSpeaking()
  }

  const toggleMic = () => {
    setMicBlocked(false)
    // Starting the mic silences the voice: nobody can answer over it.
    if (!dictation.listening) stopSpeaking()
    dictation.toggle()
  }

  /* "Try that one again". Offered ONLY when the server says `canRetry: true`
     — an allowlist, so an engine that predates retries (absent flag) never
     shows it. The question is the last one answered, read off the last turn;
     the server picks the same one, since the request carries no question id.
     Leaving retry mode puts back whatever was being typed for the current
     question, held in `stashRef` meanwhile. */
  const [retryRequested, setRetryRequested] = useState(false)
  const stashRef = useRef("")
  const retryTurn = session?.canRetry === true ? lastTurn : null
  const retrying = retryRequested && !!retryTurn

  /* Clear the box once the server has recorded the answer — never before. A
     draft cleared optimistically is a draft lost when the write fails. A retry
     records a turn without moving the cursor, so the turn count is watched as
     well; that is also what ends retry mode once the retry has landed. */
  const cursor = session?.questionIndex ?? -1
  const rehearsalId = session?.rehearsalId ?? null
  const turnCount = session?.turns.length ?? 0
  useEffect(() => {
    setDraft(stashRef.current)
    stashRef.current = ""
    setRetryRequested(false)
  }, [cursor, rehearsalId, turnCount])

  /* The server withdrew the offer (a refused retry re-reads the session): leave
     retry mode and put the current question's draft back. */
  useEffect(() => {
    if (retryRequested && !retryTurn) {
      setDraft(stashRef.current)
      stashRef.current = ""
      setRetryRequested(false)
    }
  }, [retryRequested, retryTurn])

  /* No answer box, no microphone: stopping, finishing or deleting while the mic
     is open must not leave it listening behind a page that has nowhere to put
     the words. */
  const answering = (phase === "active" && !!currentQuestion) || retrying
  useEffect(() => {
    if (!answering) stopDictation()
  }, [answering, stopDictation])

  const submitAnswer = () => {
    // The mic stops on send: words heard after this would land in the box for
    // the NEXT question.
    stopDictation()
    acted()
    if (retrying) answer(draft, { retry: true })
    else answer(draft)
  }

  const startRetry = () => {
    // Words already heard belong to the current question, not this one.
    stopDictation()
    acted()
    stashRef.current = draft
    setDraft("")
    setRetryRequested(true)
  }

  const cancelRetry = () => {
    stopDictation()
    setDraft(stashRef.current)
    stashRef.current = ""
    setRetryRequested(false)
  }

  const startRehearsal = (fresh?: boolean) => {
    acted()
    if (fresh) start(true)
    else start()
  }

  /* One item per turn, ONE utterance: the feedback on the answer just given,
     then the next question — they arrive in the same render, and a second
     speak() would cut the first off. Question only at the start; feedback only
     after the last answer. The key is the rehearsal and how many answers it
     holds, NOT the text, so Nova's later rewrite of the same feedback is shown
     but never re-spoken, and "Stop here" (no new answer) repeats nothing. A
     retry adds a turn, so its feedback is spoken once too, followed by the
     question that is on screen once it lands — the current one, not the one
     just retried. */
  const questionText = phase === "active" ? currentQuestion?.prompt ?? null : null
  const showsTurn = (phase === "active" || phase === "complete") && !!rehearsalId
  const itemKey = showsTurn ? `${rehearsalId}:${turnCount}` : null
  const itemText = showsTurn
    ? [...(lastFeedback ? feedbackSpeech(lastFeedback) : []), ...(questionText ? [questionText] : [])].join("\n\n")
    : ""
  const listening = dictation.listening
  useEffect(() => {
    if (!readAloud || !actedRef.current || !itemKey || !itemText) return
    if (spokenRef.current === itemKey) return
    spokenRef.current = itemKey
    // While the person is speaking, the item is consumed silently — not queued
    // to blurt out when the mic stops.
    if (listening) return
    void speak(itemText)
  }, [readAloud, itemKey, itemText, listening, speak])

  // Stop on unmount only; `stop` may change identity between renders.
  const stopSpeakingRef = useRef(stopSpeaking)
  stopSpeakingRef.current = stopSpeaking
  useEffect(() => () => stopSpeakingRef.current(), [])

  const readAloudToggle = (
    <div className="flex items-center gap-2">
      <Switch
        id="rehearse-read-aloud"
        checked={readAloud}
        onCheckedChange={toggleReadAloud}
      />
      <label htmlFor="rehearse-read-aloud" className="flex items-center gap-1.5 text-sm">
        <Volume2 className="h-4 w-4 text-muted-foreground" aria-hidden />
        {t("rehearse.readAloud", "Read questions and feedback aloud")}
      </label>
    </div>
  )

  const skip = () =>
    advance.mutate(
      // Marked "skipped", not "complete" — the journey should show this step as
      // passed over, not as something they did.
      { stageId: "12", state: "skipped" },
      { onSuccess: () => navigate(ROUTES.DIRECTION_SETTING.JOURNEY) }
    )

  const toPrep = () => navigate(ROUTES.DIRECTION_SETTING.INTERVIEW)

  const voice: AnswerVoice = {
    supported: dictation.supported,
    listening: dictation.listening,
    blocked: micBlocked,
    onToggle: toggleMic,
  }

  /** The previous question again, clearly marked as another go at it. */
  const retryBox = retrying && retryTurn && session && (
    <div className="space-y-4" data-testid="rehearse-retry">
      <p className="text-xs font-medium text-primary">
        {t("rehearse.anotherGo", "Another go at this one")}
      </p>
      <QuestionPrompt
        index={retryTurn.index + 1}
        total={session.questionCount}
        question={retryTurn.question.prompt}
        why={retryTurn.question.note}
      />
      <AnswerInput
        key="retry"
        autoFocus
        value={draft}
        onChange={setDraft}
        onSubmit={submitAnswer}
        isSubmitting={isAnswering}
        voice={voice}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={cancelRetry}
        disabled={isAnswering}
      >
        {phase === "active"
          ? t("rehearse.backToCurrentQuestion", "Back to the current question")
          : t("rehearse.neverMind", "Never mind")}
      </Button>
    </div>
  )

  const onRetry = retryTurn && !retrying ? startRetry : undefined

  return (
    <div className="space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">{t("rehearse.practisingOutLoud", "Practising out loud")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("rehearse.knowingWhatYouWantTo", "Knowing what you want to say and being able to say it under mild pressure are two different skills. This step is for the second one — answering a few likely questions and getting a read on how the answer lands, in private, with nobody keeping score.")}
        </p>
        <p className="mt-3 max-w-2xl rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{t("rehearse.thisStepIsOptional", "This step is optional.")}</span>{" "}
          {t("rehearse.plentyOfPeopleGoStraight", "Plenty of people go straight from the prep sheet to the interview and do just fine. Skipping it doesn't leave a hole in anything.")}
        </p>
      </header>

      {actionError && (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      )}

      {phase === "loading" && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("rehearse.lookingForAnythingYouVe", "Looking for anything you've already practised…")}
        </div>
      )}

      {phase === "failed" && (
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">
              {t("rehearse.weCouldnTLoadYour", "We couldn't load your rehearsal just now. Refresh to try again — nothing you've answered has been lost.")}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Deleted, or aged out. Nothing to recover and nothing to apologise for. */}
      {phase === "gone" && (
        <Card>
          <CardContent className="space-y-3 p-6">
            <p className="text-sm font-medium">
              {t("rehearse.thatRehearsalIsnTThere", "That rehearsal isn't there any more.")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("rehearse.itWasEitherDeletedOr", "It was either deleted or it aged out. There's nothing to recover — and starting a new one takes a minute.")}
            </p>
            <Button type="button" onClick={() => startRehearsal(true)} disabled={isStarting}>
              {isStarting && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
              )}
              {t("rehearse.startANewOne", "Start a new one")}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* No interview guide yet. Not an error, and not something they did wrong. */}
      {phase === "unavailable" && (
        <Card>
          <CardContent className="space-y-3 p-6">
            <p className="text-sm font-medium">{t("rehearse.nothingToRehearseAgainstYet", "Nothing to rehearse against yet.")}</p>
            <p className="text-sm text-muted-foreground">
              {note ??
                t("rehearse.noGuideOnFile", "There is no interview guide on file yet, so there is nothing to rehearse against. Stage 11 builds one out of your own gaps against the role you are targeting.")}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" onClick={toPrep}>
                <ClipboardCheck className="mr-1.5 h-4 w-4" aria-hidden />
                {t("rehearse.buildMyPrepSheet", "Build my prep sheet")}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={advance.isPending}
                onClick={skip}
              >
                {t("rehearse.skipThisStep", "Skip this step")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {phase === "idle" && (
        <Card>
          <CardContent className="space-y-3 p-6">
            {justDeleted && (
              <p className="text-sm font-medium">
                {t("rehearse.deletedYourAnswersAndThe", "Deleted. Your answers and the feedback on them are gone.")}
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              {t("rehearse.youLlGetAHandful", "You'll get a handful of questions drawn from your own prep sheet, one at a time. Answer each one the way you'd actually say it, and you'll get a note back — what's there, and one thing to try next time. Nothing is scored, and you can stop after any question.")}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" onClick={() => startRehearsal()} disabled={isStarting}>
                {isStarting && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
                )}
                {t("rehearse.startRehearsing", "Start rehearsing")}
              </Button>
              <Button type="button" variant="outline" onClick={toPrep}>
                <ClipboardCheck className="mr-1.5 h-4 w-4" aria-hidden />
                {t("rehearse.backToInterviewPrep", "Back to interview prep")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={advance.isPending}
                onClick={skip}
              >
                {t("rehearse.skipThisStep", "Skip this step")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {phase === "active" && session && (
        <>
          {readAloudToggle}
          <Card>
            <CardContent className="space-y-4 p-4">
              {session.roleTitle && (
                <p className="text-xs text-muted-foreground">
                  {t("rehearse.practisingFor", {
                    defaultValue: "Practising for {{role}}",
                    role: session.roleTitle,
                  })}
                </p>
              )}

              {retryBox || (
                <>
                  {currentQuestion ? (
                    <QuestionPrompt
                      index={currentQuestion.index + 1}
                      total={session.questionCount}
                      question={currentQuestion.prompt}
                      why={currentQuestion.note}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {t("rehearse.thatSEveryQuestionIn", "That's every question in this set.")}
                    </p>
                  )}

                  {currentQuestion && (
                    <AnswerInput
                      key="current"
                      value={draft}
                      onChange={setDraft}
                      onSubmit={submitAnswer}
                      isSubmitting={isAnswering}
                      voice={voice}
                    />
                  )}
                </>
              )}

              <p className="text-xs text-muted-foreground">{session.note}</p>
            </CardContent>
          </Card>

          <FeedbackPanel
            feedback={lastFeedback}
            onRetry={onRetry}
            retryDisabled={isAnswering}
          />

          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={finish}
              disabled={isFinishing}
            >
              {t("rehearse.stopHereKeepWhatI", "Stop here — keep what I've done")}
            </Button>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("rehearse.stoppingCountsAsDoneThis", "Stopping counts as done. This step can't be failed, and the ones you answered still count.")}
            </p>
          </div>

          <PrivacyPanel
            session={session}
            isSavingSharing={isSavingSharing}
            isDeleting={isDeleting}
            onSharingChange={setSharing}
            onDelete={remove}
          />
        </>
      )}

      {phase === "complete" && session && (
        <>
          {readAloudToggle}
          <Card>
            <CardContent className="space-y-3 p-6">
              <p className="text-sm font-medium">{t("rehearse.thatSThePracticeDone", "That's the practice done.")}</p>
              <p className="text-sm text-muted-foreground">
                {session.roleTitle
                  ? t("rehearse.answeredOfForRole", {
                      defaultValue: "You answered {{answered}} of the {{total}} questions for {{role}}.",
                      answered: session.answered,
                      total: session.questionCount,
                      role: session.roleTitle,
                    })
                  : t("rehearse.answeredOf", {
                      defaultValue: "You answered {{answered}} of the {{total}} questions.",
                      answered: session.answered,
                      total: session.questionCount,
                    })}
              </p>
              <p className="text-sm text-muted-foreground">{session.note}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  onClick={() => startRehearsal(true)}
                  disabled={isStarting}
                >
                  {isStarting ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden />
                  )}
                  {t("rehearse.goAgain", "Go again")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(ROUTES.DIRECTION_SETTING.JOURNEY)}
                >
                  {t("rehearse.backToTheJourney", "Back to the journey")}
                  <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                </Button>
              </div>
            </CardContent>
          </Card>

          {retryBox && (
            <Card>
              <CardContent className="p-4">{retryBox}</CardContent>
            </Card>
          )}

          <FeedbackPanel
            feedback={lastFeedback}
            onRetry={onRetry}
            retryDisabled={isAnswering}
          />

          <Transcript turns={session.turns} />

          <PrivacyPanel
            session={session}
            isSavingSharing={isSavingSharing}
            isDeleting={isDeleting}
            onSharingChange={setSharing}
            onDelete={remove}
          />
        </>
      )}
    </div>
  )
}
