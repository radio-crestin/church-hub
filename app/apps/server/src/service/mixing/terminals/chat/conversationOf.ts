import { ConversationSession } from '../conversation/ConversationSession'
import { terminalRegistry } from '../terminalRegistry'

/** The conversation running as `sessionId`; undefined for a terminal, or one gone. */
export function conversationOf(
  sessionId: string | null | undefined,
): ConversationSession | undefined {
  const session = sessionId ? terminalRegistry.get(sessionId) : undefined
  return session instanceof ConversationSession ? session : undefined
}
