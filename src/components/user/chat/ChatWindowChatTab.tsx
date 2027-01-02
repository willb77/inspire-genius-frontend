import { type RefObject, useState } from "react";
import { motion } from "framer-motion";
import { Copy, CirclePlay, Download, FileText, ChevronDown, ChevronUp, Users, Volume2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TurnExportFormat } from "@/lib/exportTranscript/exportTurn";
import { cn } from "@/lib/utils";
import { formatFullTimestamp } from "@/lib/dateFormatters";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { agentApi } from "@/lib/agentApi";
import { useCanSeeAgentNames } from "@/hooks/agents/useCanSeeAgentNames";
import AssistantMarkdown from "@/components/user/chat/AssistantMarkdown";
import MessageAttachments from "@/components/user/chat/MessageAttachments";
import PrismMapFigure from "@/components/prism/PrismMapFigure";
import MessageFeedback from "@/components/user/chat/MessageFeedback";
import ObservabilityPanel from "@/components/observability/ObservabilityPanel";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { ChatMessage, RAGSource } from "@/types/chat";

async function openSourceDocument(documentId: string, filename: string, t: TFunction) {
  // P3 — open source document via the existing per-user download
  // endpoint. We fetch the presigned URL with our auth headers (the
  // axios interceptor injects access-token) and then window.open() it.
  // A plain <a href> would not carry the JWT, and a global presigned
  // URL in the chat metadata would expose document access to anyone
  // who can read the chat payload.
  try {
    const resp = await agentApi.get<{ status: boolean; url: string }>(
      `/v1/documents/${documentId}/download`,
    );
    if (resp.data?.url) {
      window.open(resp.data.url, "_blank", "noopener,noreferrer");
    } else {
      toast.error(t("conversation.source.openError.noUrl", { defaultValue: "Couldn't open \"{{filename}}\" — backend returned no URL.", filename }));
    }
  } catch (err) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status === 404) {
      toast.error(t("conversation.source.openError.notFound", { defaultValue: "Couldn't open \"{{filename}}\" — document not found or access denied.", filename }));
    } else {
      toast.error(t("conversation.source.openError.generic", { defaultValue: "Couldn't open \"{{filename}}\" — please try again.", filename }));
    }
  }
}

function SourceAttribution({ sources }: { sources: RAGSource[] }) {
  const { t } = useTranslation("chat");
  const [expanded, setExpanded] = useState(false);
  // Dedup on (document_id, filename) so two tenants who happen to have
  // files with the same name don't collapse into one row. document_id
  // is server-side (UUID); when absent we fall back to filename alone.
  const unique = Object.values(
    sources.reduce<Record<string, RAGSource>>((acc, s) => {
      const key = `${s.document_id ?? ""}::${s.filename}`;
      if (!acc[key] || acc[key].similarity < s.similarity) {
        acc[key] = s;
      }
      return acc;
    }, {}),
  ).sort((a, b) => b.similarity - a.similarity);

  if (unique.length === 0) return null;

  return (
    <div className="mt-1">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <FileText className="h-3 w-3" />
        <span>{t("conversation.source.label", { defaultValue: "Sources ({{count}})", count: unique.length })}</span>
        {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </button>
      {expanded && (
        <div className="mt-1 flex flex-wrap gap-1">
          {unique.map((s) => {
            const sharedKey = `${s.document_id ?? ""}::${s.filename}`;
            const sharedClass =
              "inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";
            const contents = (
              <>
                <FileText className="h-3 w-3" />
                {s.filename}
                <span className="text-[10px] opacity-70">
                  ({Math.round(s.similarity * 100)}%)
                </span>
              </>
            );
            // When the backend knows the document_id, render as a
            // clickable button that opens the per-user presigned URL.
            // Otherwise (legacy / global-only sources) show as a chip.
            if (s.document_id) {
              return (
                <button
                  key={sharedKey}
                  type="button"
                  onClick={() => openSourceDocument(s.document_id as string, s.filename, t)}
                  className={`${sharedClass} hover:bg-accent hover:text-foreground cursor-pointer`}
                  title={t("conversation.source.openTitle", { defaultValue: "Open {{filename}}", filename: s.filename })}
                >
                  {contents}
                </button>
              );
            }
            return (
              <span key={sharedKey} className={sharedClass}>
                {contents}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CollaborationBadge({ agents }: { agents: string[] }) {
  const { t } = useTranslation("chat");
  const [expanded, setExpanded] = useState(false);
  // Specialist names are super-admin only; everyone else hears Meridian alone.
  const showAgentNames = useCanSeeAgentNames();
  if (agents.length < 2 || !showAgentNames) return null;

  const summary = agents.join(", ");
  return (
    <div className="mt-1">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <Users className="h-3 w-3" />
        <span>{t("conversation.collaboration.label", { defaultValue: "Collaborative response ({{count}} agents)", count: agents.length })}</span>
        {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </button>
      {expanded && (
        <div className="mt-1 text-xs text-muted-foreground">
          <span className="opacity-80">{t("conversation.collaboration.synthesizedFrom", { defaultValue: "Synthesized from {{summary}}", summary })}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Per-turn export link — "Export ▾" with Word and PDF.
 *
 * Sits in the same action row as Copy and Replay, so every answer can be kept
 * on its own without exporting (and then trimming) the whole conversation.
 */
function TurnExport({
  onExport,
}: {
  onExport: (format: TurnExportFormat) => void;
}) {
  const { t } = useTranslation("chat");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t("conversation.exportTurn.aria", { defaultValue: "Export this response" })}
          title={t("conversation.exportTurn.aria", { defaultValue: "Export this response" })}
          data-testid="turn-export-trigger"
          className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground/70 hover:text-foreground"
        >
          <Download className="size-4 text-black" />
          <span>{t("conversation.exportTurn.label", { defaultValue: "Export" })}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-36">
        <DropdownMenuItem onSelect={() => onExport("word")} data-testid="turn-export-word">
          {t("conversation.exportTurn.word", { defaultValue: "Word (.doc)" })}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onExport("pdf")} data-testid="turn-export-pdf">
          {t("conversation.exportTurn.pdf", { defaultValue: "PDF" })}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const getDocKindBadgeClass = (kind?: string) => {
  if (kind === "pdf") return "bg-red-50 text-red-600";
  if (kind === "csv") return "bg-green-50 text-green-600";
  if (kind === "ppt") return "bg-orange-50 text-orange-600";
  return "bg-blue-50 text-blue-600";
};

type ChatWindowChatTabProps = {
  convIsLoading?: boolean;
  convIsFetchingNext?: boolean;
  renderMessages: ChatMessage[];
  bottomRef: RefObject<HTMLDivElement | null>;
  onCopy: (text: string) => void;
  audioPlayerBuffer?: AudioBuffer | null;
  lastMessageId?: string;
  onShowAudioPlayer: () => void;
  genericMessages: string;
  coachId?: string;
  conversationId?: string;
  onReplayMessage?: (text: string) => void;
  /** Export a single turn as Word or PDF. Omitted → no per-turn export link. */
  onExportMessage?: (message: ChatMessage, format: TurnExportFormat) => void;
  /**
   * When true, assistant ("response") bubbles fill the width of the conversation
   * tile instead of being capped at 70%. Used by the V2 stacked Meridian layout,
   * whose scroll body carries a 5px inset so the bubble sits ~5px from the tile
   * edges on all sides. Off by default so the classic layout is unchanged.
   */
  responseBubbleFullWidth?: boolean;
};

export default function ChatWindowChatTab({
  convIsLoading,
  convIsFetchingNext,
  renderMessages,
  bottomRef,
  onCopy,
  audioPlayerBuffer,
  lastMessageId,
  onShowAudioPlayer,
  genericMessages,
  coachId,
  conversationId,
  onReplayMessage,
  onExportMessage,
  responseBubbleFullWidth,
}: ChatWindowChatTabProps) {
  const { t } = useTranslation("chat");
  // Meridian is the only voice a user meets: "via <specialist>" is super-admin only.
  const showAgentNames = useCanSeeAgentNames();
  const renderMessage = (m: ChatMessage) => {
    if (m.kind === "text") {
      const right = m.sender === "user";
      return (
        <div key={m.id} className="space-y-1">
          <div
            className={cn(
              // A user turn stays a compact right-aligned bubble; an assistant
              // "response" fills the tile when responseBubbleFullWidth is set
              // (V2 Meridian layout), otherwise keeps the classic 70% cap.
              right
                ? "max-w-[70%] min-w-40 w-fit ml-auto"
                : responseBubbleFullWidth
                  ? "w-full"
                  : "max-w-[70%] min-w-40 w-fit"
            )}
          >
            <div
              className={cn(
                "rounded-2xl p-3 text-sm text-foreground/90 shadow-sm",
                "bg-gray-100"
              )}
            >
              {m.sender === "assistant" ? (
                <AssistantMarkdown
                  text={m.text}
                  className="text-left overflow-x-auto"
                />
              ) : (
                m.text
              )}
            </div>
            <div
              className={cn(
                "max-w-full min-w-40 w-full flex items-center justify-between mt-2 px-2",
                right ? "ml-auto" : undefined
              )}
            >
              <div className="flex items-center gap-4">
                <button
                  aria-label={t("common.copyMessage", { defaultValue: "Copy message" })}
                  type="button"
                  className="cursor-pointer text-muted-foreground/60 hover:text-foreground"
                  onClick={() => onCopy(m.text)}
                >
                  <Copy className="size-4 text-black" />
                </button>
                {m.sender === "assistant" && onReplayMessage && m.text && (
                  <button
                    aria-label={t("conversation.replayVoice", { defaultValue: "Replay voice" })}
                    title={t("conversation.replayVoice", { defaultValue: "Replay voice" })}
                    type="button"
                    className="cursor-pointer text-muted-foreground/60 hover:text-foreground"
                    onClick={() => onReplayMessage(m.text)}
                  >
                    <Volume2 className="size-4 text-black" />
                  </button>
                )}
                {audioPlayerBuffer &&
                  m.sender === "assistant" &&
                  m.id === lastMessageId && (
                    <CirclePlay
                      className="size-4.5 text-blue-800 cursor-pointer"
                      onClick={onShowAudioPlayer}
                    />
                  )}
                {onExportMessage && m.text && (
                  <TurnExport onExport={(format) => onExportMessage(m, format)} />
                )}
              </div>
              <div className="flex flex-col items-end">
                <div className="text-[11px] text-muted-foreground">{formatFullTimestamp(m.ts)}</div>
                {m.sender === "assistant" && (
                  <div className="text-[10px] text-muted-foreground/70 font-mono">{t("conversation.messageId", { defaultValue: "ID: {{id}}", id: m.id })}</div>
                )}
              </div>
            </div>
            {showAgentNames && m.kind === "text" && m.sender === "assistant" && m.agent && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("conversation.viaAgent", { defaultValue: "via {{agent}}", agent: m.agent })}
              </p>
            )}
            {m.kind === "text" && m.sender === "assistant" && m.prismMap && (
              <PrismMapFigure map={m.prismMap} />
            )}
            {m.kind === "text" &&
              m.sender === "assistant" &&
              m.attachments &&
              m.attachments.length > 0 && (
                <MessageAttachments attachments={m.attachments} />
              )}
            {m.kind === "text" && m.sender === "assistant" && m.ragSources && m.ragSources.length > 0 && (
              <SourceAttribution sources={m.ragSources} />
            )}
            {m.kind === "text" &&
              m.sender === "assistant" &&
              m.synthesized === true &&
              m.contributingAgents &&
              m.contributingAgents.length >= 2 && (
                <CollaborationBadge agents={m.contributingAgents} />
              )}
            {m.sender === "assistant" && coachId && conversationId && (
              <MessageFeedback
                messageId={m.id}
                conversationId={conversationId}
                coachId={coachId}
              />
            )}
            {m.sender === "assistant" && (
              <ErrorBoundary
                fallback={() => (
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    {t("conversation.observabilityUnavailable", { defaultValue: "Observability unavailable for this message." })}
                  </div>
                )}
              >
                <ObservabilityPanel messageId={m.id} />
              </ErrorBoundary>
            )}
          </div>
        </div>
      );
    }

    if (m.kind === "processing") {
      return (
        <div key={m.id} className="space-y-1">
          <div
            className={cn(
              "max-w-[70%] rounded-2xl p-3 text-sm shadow-sm bg-gray-100"
            )}
          >
            <div className="flex items-center gap-1 h-5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <motion.span
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-blue-800"
                  initial={{ opacity: 0.4, y: 0 }}
                  animate={{
                    opacity: [0.4, 1, 0.4],
                    y: [0, -3, 0],
                  }}
                  transition={{
                    duration: 1,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: i * 0.15,
                  }}
                />
              ))}
            </div>
          </div>
          <div
            className={cn(
              "max-w-[70%] flex items-center justify-between mt-2 px-2"
            )}
          >
            <div
              className={cn(
                "text-xs text-muted-foreground",
                m.text ? "text-purple-700" : ""
              )}
            >
              {m.text ? m.text : `${genericMessages}`}
            </div>
            <div className="text-xs text-muted-foreground">{m.time}</div>
          </div>
        </div>
      );
    }

    const right = m.sender === "user";
    const kindClass = getDocKindBadgeClass(m.docKind);
    return (
      <div key={m.id} className="space-y-1">
        <div
          className={cn(
            "max-w-[70%] border rounded-2xl p-3 text-sm shadow-sm bg-white",
            right ? "ml-auto" : undefined
          )}
        >
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "px-2 py-0.5 rounded-md text-xs font-medium",
                kindClass
              )}
            >
              {m.docKind.toUpperCase()}
            </span>
            <span className="truncate">{m.docName}</span>
          </div>
        </div>
        <div
          className={cn(
            "max-w-[70%] flex items-center justify-between mt-2 px-2",
            right ? "ml-auto" : undefined
          )}
        >
          <button
            aria-label={t("common.copyMessage", { defaultValue: "Copy message" })}
            type="button"
            className="cursor-pointer text-muted-foreground/60 hover:text-foreground"
            onClick={() => onCopy(`${m.docName}`)}
          >
            <Copy className="size-4 text-black" />
          </button>
          <div className="text-xs text-muted-foreground">{m.time}</div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {convIsLoading && (
        <div className="space-y-4 px-4 mt-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "flex",
                i % 2 === 0 ? "justify-start" : "justify-end"
              )}
            >
              <div
                className={cn(
                  "max-w-[70%] rounded-2xl p-3",
                  "bg-gray-100"
                )}
              >
                <Skeleton className="h-4 w-48 mb-2" />
                <Skeleton className="h-4 w-32" />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="px-4 space-y-4 mt-4">
        {renderMessages.map((m) => renderMessage(m))}
        <div ref={bottomRef} />
      </div>

      {convIsFetchingNext && (
        <div className="space-y-4 px-4 mt-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={`more-${i}`}
              className={cn(
                "flex",
                i % 2 === 0 ? "justify-start" : "justify-end"
              )}
            >
              <div
                className={cn(
                  "max-w-[70%] rounded-2xl p-3",
                  "bg-gray-100"
                )}
              >
                <Skeleton className="h-4 w-40 mb-2" />
                <Skeleton className="h-4 w-24" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
