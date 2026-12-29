import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { ConversationSession } from './conversation/ConversationSession'
import { notifyTerminalsChanged } from './notifyTerminalsChanged'
import { oneReplaceAtATime } from './oneReplaceAtATime'
import { replaceSession } from './replaceSession'
import { TerminalError } from './TerminalError'
import { terminalRegistry } from './terminalRegistry'
import type { TerminalInfo } from './types'
import {
  isThinkingLevel,
  THINKING_LEVELS,
} from '../agents/thinking/thinkingLevels'

/**
 * How long one session's agent thinks, from now on. A conversation takes it
 * as it runs, a turn in progress too; an agent's own terminal takes it only
 * as it starts, so it starts again in its place (`resumes` says whether it
 * goes on with the same conversation). One that ended keeps it for its restart.
 */
export async function setSessionThinking(
  id: string,
  level: unknown,
  caller: TerminalCaller,
): Promise<TerminalInfo> {
  requireShellRunner(caller, 'Changing how much an agent thinks')
  return oneReplaceAtATime(id, async () => {
    const session = terminalRegistry.get(id)
    if (!session) throw new TerminalError('No such terminal', 404)
    if (session.agent === 'shell') {
      throw new TerminalError('A shell has no thinking level')
    }
    if (!isThinkingLevel(session.agent, level)) {
      throw new TerminalError(
        `level is one of ${THINKING_LEVELS[session.agent].join(', ')}`,
      )
    }
    if (session.thinking === level) return session.info()
    session.setThinking(level)
    if (session instanceof ConversationSession || !session.info().running) {
      notifyTerminalsChanged()
      return session.info()
    }
    return replaceSession(session, session.mode)
  })
}
