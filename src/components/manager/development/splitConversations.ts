import type { DossierChatMessage } from "@/services/manager/development/growthService"

/**
 * The saved client chat is ONE flat list per manager + client: the server keeps
 * no conversation id. The History list therefore recovers "conversations" from
 * the timestamps alone.
 *
 * A new conversation starts wherever two consecutive messages are more than this
 * far apart.
 *
 * KNOWN LIMIT (by decision, until the server stores a conversation id): a New Chat
 * started within this window of the previous message has no gap to split on, so it
 * merges into the previous conversation in History. The screen after New Chat is
 * still empty and the live session is still fresh; only the saved list groups them.
 */
export const CONVERSATION_GAP_MS = 30 * 60 * 1000

export type SavedConversation = {
  /** Index of the conversation's first message in the flat list (stable key). */
  id: string
  /** Index of its first message in the flat list. */
  startIndex: number
  messages: DossierChatMessage[]
  /** First thing the manager asked (the row title); "" if there is no user turn. */
  title: string
  /** When the last message was saved; undefined if the server sent no times. */
  endedAt?: Date
}

function toTime(iso: string | undefined): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? null : t
}

/**
 * Split the flat saved list (oldest first) into conversations, newest first.
 * A message without a usable time never starts a new conversation (no evidence
 * of a gap), so a list with no times at all is one conversation.
 */
export function splitConversations(messages: DossierChatMessage[]): SavedConversation[] {
  const groups: { start: number; msgs: DossierChatMessage[] }[] = []
  let prevTime: number | null = null
  messages.forEach((m, i) => {
    const time = toTime(m.createdAt)
    const startsNew =
      groups.length === 0 ||
      (time !== null && prevTime !== null && time - prevTime > CONVERSATION_GAP_MS)
    if (startsNew) groups.push({ start: i, msgs: [m] })
    else groups[groups.length - 1].msgs.push(m)
    if (time !== null) prevTime = time
  })
  return groups
    .map((g) => {
      const firstUser = g.msgs.find((m) => m.role === "user")
      const last = g.msgs[g.msgs.length - 1]
      const lastTime = toTime(last.createdAt)
      return {
        id: `c-${g.start}`,
        startIndex: g.start,
        messages: g.msgs,
        title: firstUser ? firstUser.content.trim() : "",
        endedAt: lastTime === null ? undefined : new Date(lastTime),
      }
    })
    .reverse()
}
