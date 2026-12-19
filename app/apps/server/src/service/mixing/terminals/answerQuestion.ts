import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { ConversationSession } from './conversation/ConversationSession'
import { TerminalError } from './TerminalError'
import { terminalRegistry } from './terminalRegistry'

/**
 * An agent's ask_user question answered outside its chat (the Guide me
 * panel): who may type in a session may answer it. Refused (409) when it
 * isn't waiting any more (answered meanwhile, or the session ended).
 */
export function answerQuestion(
  id: string,
  answer: { requestId: string; answers: Record<string, string> },
  caller: TerminalCaller,
): void {
  requireShellRunner(caller, "Answering an agent's question")
  const session = terminalRegistry.get(id)
  if (!(session instanceof ConversationSession)) {
    throw new TerminalError('This session is not a conversation', 404)
  }
  if (!session.answerFromApp(answer)) {
    throw new TerminalError('This question is no longer waiting', 409)
  }
}
